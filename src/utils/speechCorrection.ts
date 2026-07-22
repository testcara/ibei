import { toSimplified } from 'chinese-simple2traditional';
import * as pinyin from 'tiny-pinyin';

/**
 * 语音识别结果智能纠错工具
 * 
 * 核心思路：基于原文对语音识别结果进行多维度校正
 * 1. 英文术语模糊匹配（编辑距离 + LCS + Bigram）
 * 2. 粘连词拆分（PendingOne → Pending One）
 * 3. 中文同音/近音字纠错（基于拼音相似度）
 * 4. 音译映射（常见语音识别错误 → 正确术语）
 */

// ============ 相似度计算函数 ============

function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(matrix[i-1][j-1]+1, matrix[i][j-1]+1, matrix[i-1][j]+1);
      }
    }
  }
  return matrix[b.length][a.length];
}

function editSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a.toLowerCase(), b.toLowerCase()) / maxLen;
}

export function lcsLength(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array(m+1).fill(null).map(() => Array(n+1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i-1].toLowerCase() === b[j-1].toLowerCase()) dp[i][j] = dp[i-1][j-1]+1;
      else dp[i][j] = Math.max(dp[i-1][j], dp[i][j-1]);
    }
  }
  return dp[m][n];
}

function lcsSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  return maxLen === 0 ? 1 : lcsLength(a, b) / maxLen;
}

function bigramSimilarity(a: string, b: string): number {
  const getBigrams = (s: string): Set<string> => {
    const bg = new Set<string>();
    const lower = s.toLowerCase();
    for (let i = 0; i < lower.length - 1; i++) bg.add(lower.substring(i, i+2));
    return bg;
  };
  const bg1 = getBigrams(a), bg2 = getBigrams(b);
  if (!bg1.size && !bg2.size) return 1;
  if (!bg1.size || !bg2.size) return 0;
  let inter = 0;
  for (const g of bg1) if (bg2.has(g)) inter++;
  return inter / Math.max(bg1.size, bg2.size);
}

/** 综合相似度 */
function combinedSimilarity(recognized: string, dictionary: string): number {
  const editSim = editSimilarity(recognized, dictionary);
  const lcsSim = lcsSimilarity(recognized, dictionary);
  const biSim = bigramSimilarity(recognized, dictionary);
  return Math.max(editSim, lcsSim * 1.15, biSim * 1.25);
}

// ============ 文本提取工具 ============

export function extractEnglishWords(text: string): string[] {
  const words = new Set<string>();
  const regex = /[a-zA-Z][a-zA-Z0-9._-]*[a-zA-Z0-9]|[a-zA-Z]/g;
  let m;
  while ((m = regex.exec(text))) words.add(m[0]);
  return Array.from(words).filter(w => w.length >= 3).sort((a,b) => b.length - a.length);
}

// ============ 粘连词拆分 ============

function trySplitWord(word: string, dictionary: string[]): { parts: string[]; confidence: number } | null {
  if (word.length <= 6) return null;
  let best: { parts: string[]; confidence: number } | null = null;

  for (let i = Math.max(3, word.length - 10); i <= word.length - 2; i++) {
    const part1 = word.substring(0, i), part2 = word.substring(i);
    const match1 = findBestMatch(part1, dictionary);
    const match2 = findBestMatch(part2, dictionary);

    if (match1 && match2) {
      const avgConf = (match1.score + match2.score) / 2;
      const exactBonus = (match1.word === part1 ? 0.2 : 0) + (match2.word === part2 ? 0.2 : 0);
      const totalConf = avgConf + exactBonus;
      
      if (totalConf > 0.55 && (!best || totalConf > best.confidence)) {
        best = { parts: [match1.word, match2.word], confidence: totalConf };
      }
    }
  }
  return best;
}

// ============ 最佳匹配查找 ============

function findBestMatch(word: string, dictionary: string[]): { word: string; score: number } | null {
  let best: { word: string; score: number } | null = null;

  for (const dictWord of dictionary) {
    if (word.toLowerCase() === dictWord.toLowerCase()) return { word: dictWord, score: 1.0 };
    
    const score = combinedSimilarity(word, dictWord);
    const lengthRatio = Math.min(word.length, dictWord.length) / Math.max(word.length, dictWord.length);
    
    if (lengthRatio >= 0.35 && score >= 0.42 && (!best || score > best.score)) {
      best = { word: dictWord, score };
    }
  }
  return best;
}

// ============ 拼音工具 ============

/** 获取字符串的拼音（不带声调，无分隔符） */
function getPinyin(text: string): string {
  try {
    return pinyin.convertToPinyin(text, '', false);
  } catch {
    return text;
  }
}

/** 计算两个字符串的拼音相似度 */
function pinyinSimilarity(a: string, b: string): number {
  const pyA = getPinyin(a);
  const pyB = getPinyin(b);
  if (pyA === pyB) return 1;
  if (!pyA || !pyB) return 0;
  const maxLen = Math.max(pyA.length, pyB.length);
  if (maxLen === 0) return 1;
  const dist = levenshteinDistance(pyA, pyB);
  return 1 - dist / maxLen;
}

// ============ 音译映射表 ============

/**
 * 常见英文术语的中文音译错误映射
 * 键：语音识别常见错误形式
 * 值：正确术语
 */
const PHONETIC_MAP: Record<string, string> = {
  // Pod 相关
  '泡的': 'Pod',
  '泡': 'Pod',
  '泡德': 'Pod',
  '泡得': 'Pod',
  '坡的': 'Pod',
  '坡德': 'Pod',
  '坡得': 'Pod',
  '派的': 'Pod',
  '派德': 'Pod',
  '派得': 'Pod',
  '抛的': 'Pod',
  '抛德': 'Pod',
  '抛得': 'Pod',
  
  // Pending 相关
  '喷顶': 'Pending',
  '喷': 'Pending',
  '喷丁': 'Pending',
  '喷定': 'Pending',
  '喷顶结段': 'Pending阶段',
  '喷顶阶段': 'Pending阶段',
  
  // YAML 相关
  '压梦': 'YAML',
  '压': 'YAML',
  '亚梦': 'YAML',
  '亚姆': 'YAML',
  '雅梦': 'YAML',
  '雅姆': 'YAML',
  
  // Kubelet 相关
  '帮订': 'Kubelet',
  '帮': 'Kubelet',
  '帮定': 'Kubelet',
  '帮丁': 'Kubelet',
  '库贝': 'Kube',
  '库贝莱': 'Kubelet',
  '库贝莱特': 'Kubelet',
  
  // etcd 相关
  'etct': 'etcd',
  'etct来的': 'etcd',
  'etct来': 'etcd',
  'etct的': 'etcd',
  
  // API Server 相关
  '压梦后': 'YAML后',
  '压梦候': 'YAML后',
  '色外': 'Server',
  '色歪': 'Server',
  '色位': 'Server',
  
  // 通用技术术语
  'API': 'API',
  'PVC': 'PVC',
  'Init': 'Init',
  'Node': 'Node',
  'node': 'Node',
  'IP': 'IP',
  
  // 状态相关
  '飞': 'Failed',
  '飞尔': 'Failed',
  '飞耳': 'Failed',
  '浪': 'Running',
  '浪宁': 'Running',
  '浪宁英': 'Running',
  '色克西': 'Succeeded',
  '色克西德': 'Succeeded',
  '色克西得': 'Succeeded',
  
  // 信号相关
  '西克': 'SIG',
  '西克塞': 'SIG',
  '西克塞尔': 'SIGKILL',
  '西克塞提': 'SIGTERM',
  '西克塞特': 'SIGTERM',
};

/**
 * 基于音译映射表的纠错
 */
function correctByPhoneticMap(transcript: string, originalText: string): { text: string; logs: Array<{from: string; to: string; score: number}> } {
  const logs: Array<{from: string; to: string; score: number}> = [];
  let result = transcript;
  
  // 提取原文中的英文术语，只纠正在原文中存在的术语
  const engWords = extractEnglishWords(originalText);
  const lowerEngWords = engWords.map(w => w.toLowerCase());
  
  // 按长度降序排序，避免短词干扰长词
  const sortedEntries = Object.entries(PHONETIC_MAP)
    .filter(([_, correct]) => lowerEngWords.includes(correct.toLowerCase()))
    .sort((a, b) => b[0].length - a[0].length);
  
  for (const [error, correct] of sortedEntries) {
    const regex = new RegExp(error.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const before = result;
    result = result.replace(regex, correct);
    if (result !== before) {
      logs.push({ from: error, to: correct, score: 1.0 });
    }
  }
  
  return { text: result, logs };
}

// ============ 中文同音/近音字纠错 ============

/**
 * 基于拼音相似度的中文纠错
 * 将语音识别结果中的中文片段与原文片段进行拼音匹配
 */
function correctChineseByPinyin(transcript: string, originalText: string): { text: string; logs: Array<{from: string; to: string; score: number}> } {
  const logs: Array<{from: string; to: string; score: number}> = [];
  let result = transcript;

  // 提取原文中的中文词组（2-8个字）
  const originalWords: string[] = [];
  const wordRegex = /[\u4e00-\u9fa5]{2,8}/g;
  let m;
  while ((m = wordRegex.exec(originalText))) {
    originalWords.push(m[0]);
  }
  // 去重
  const uniqueOriginalWords = [...new Set(originalWords)];

  // 提取识别结果中的中文词组
  const transcriptWords: string[] = [];
  while ((m = wordRegex.exec(transcript))) {
    transcriptWords.push(m[0]);
  }

  // 对每个识别结果中的词组，在原文中找拼音最相似的词组
  const replacements = new Map<string, { to: string; score: number }>();

  for (const tw of transcriptWords) {
    // 如果已经在原文中精确存在，跳过
    if (uniqueOriginalWords.includes(tw)) continue;

    let bestMatch: { word: string; score: number } | null = null;

    for (const ow of uniqueOriginalWords) {
      // 长度差异不能太大
      if (Math.abs(tw.length - ow.length) > 2) continue;

      const sim = pinyinSimilarity(tw, ow);
      if (sim > 0.75 && (!bestMatch || sim > bestMatch.score)) {
        bestMatch = { word: ow, score: sim };
      }
    }

    if (bestMatch && bestMatch.score > 0.8) {
      // 避免替换已经被替换过的词
      const existing = replacements.get(tw);
      if (!existing || bestMatch.score > existing.score) {
        replacements.set(tw, { to: bestMatch.word, score: bestMatch.score });
      }
    }
  }

  // 执行替换（按长度降序，避免短词干扰长词）
  const sortedReplacements = Array.from(replacements.entries())
    .sort((a, b) => b[0].length - a[0].length);

  for (const [from, { to, score }] of sortedReplacements) {
    // 使用正则替换，避免重复替换
    const regex = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const before = result;
    result = result.replace(regex, to);
    if (result !== before) {
      logs.push({ from, to, score });
    }
  }

  return { text: result, logs };
}

// ============ 对比分析工具 ============

export interface AnalysisResult {
  englishWords: Array<{
    original: string;
    recognized?: string;
    found: boolean;
    matchType: 'exact' | 'fuzzy' | 'missing' | 'wrong';
    similarity?: number;
  }>;
  
  chineseSegments: Array<{
    original: string;
    recognizedPart?: string;
    coverage: number;
    status: 'good' | 'partial' | 'missing' | 'garbled';
  }>;
  
  stats: {
    totalEnglishWords: number;
    correctEnglish: number;
    wrongEnglish: number;
    missingEnglish: number;
    englishAccuracy: number;
    
    totalChineseChars: number;
    recognizedChineseChars: number;
    chineseCoverage: number;
    
    overallScore: number;
  };
}

export function analyzeRecognitionResult(originalText: string, transcript: string): AnalysisResult {
  const englishWords = extractEnglishWords(originalText);
  const result: AnalysisResult = {
    englishWords: [],
    chineseSegments: [],
    stats: {
      totalEnglishWords: 0,
      correctEnglish: 0,
      wrongEnglish: 0,
      missingEnglish: 0,
      englishAccuracy: 0,
      totalChineseChars: 0,
      recognizedChineseChars: 0,
      chineseCoverage: 0,
      overallScore: 0,
    },
  };

  for (const word of englishWords) {
    const lowerWord = word.toLowerCase();
    const lowerTranscript = transcript.toLowerCase();
    
    if (lowerTranscript.includes(lowerWord)) {
      result.englishWords.push({
        original: word,
        found: true,
        matchType: 'exact',
        similarity: 1,
      });
    } else {
      const wordRegex = /[a-zA-Z][a-zA-Z0-9]*/g;
      let m;
      let bestMatch = '';
      let bestSim = 0;
      
      while ((m = wordRegex.exec(transcript)) !== null) {
        const sim = combinedSimilarity(m[0], word);
        if (sim > bestSim) {
          bestSim = sim;
          bestMatch = m[0];
        }
      }
      
      if (bestMatch && bestSim >= 0.45) {
        result.englishWords.push({
          original: word,
          recognized: bestMatch,
          found: true,
          matchType: 'fuzzy',
          similarity: bestSim,
        });
      } else {
        result.englishWords.push({
          original: word,
          found: false,
          matchType: 'missing',
        });
      }
    }
  }

  const originalSentences = originalText.split(/[，。；！？、\n：:]/).filter(s => s.trim());
  
  for (const sentence of originalSentences) {
    const trimmed = sentence.trim();
    if (trimmed.length < 3) continue;
    
    const chineseChars = trimmed.replace(/[a-zA-Z0-9\s\(\)\[\]{}\/\\\-_.,;:!?"']/g, '');
    
    if (chineseChars.length === 0) continue;
    
    const segmentsInTranscript = transcript.split(/[\s,.;!?]/).filter(s => s.length >= 2);
    let maxCoverage = 0;
    let bestSegment = '';
    
    for (const seg of segmentsInTranscript) {
      const lcsLen = lcsLength(chineseChars, seg);
      const coverage = lcsLen / Math.max(chineseChars.length, seg.length);
      
      if (coverage > maxCoverage) {
        maxCoverage = coverage;
        bestSegment = seg;
      }
    }

    let status: 'good' | 'partial' | 'missing' | 'garbled';
    if (maxCoverage > 0.8) status = 'good';
    else if (maxCoverage > 0.4) status = 'partial';
    else if (maxCoverage > 0.15) status = 'garbled';
    else status = 'missing';

    result.chineseSegments.push({
      original: trimmed.substring(0, 30) + (trimmed.length > 30 ? '...' : ''),
      recognizedPart: bestSegment || undefined,
      coverage: maxCoverage,
      status,
    });
  }

  const exactCount = result.englishWords.filter(w => w.matchType === 'exact').length;
  const fuzzyCount = result.englishWords.filter(w => w.matchType === 'fuzzy').length;
  const missingCount = result.englishWords.filter(w => w.matchType === 'missing').length;

  result.stats.totalEnglishWords = englishWords.length;
  result.stats.correctEnglish = exactCount + fuzzyCount;
  result.stats.wrongEnglish = fuzzyCount;
  result.stats.missingEnglish = missingCount;
  result.stats.englishAccuracy = englishWords.length > 0 
    ? (exactCount * 1 + fuzzyCount * 0.5) / englishWords.length 
    : 0;

  const allChineseOriginal = originalText.replace(/[a-zA-Z0-9\s\(\)\[\]{}\/\\\-_.,;:!?"']/g, '');
  const allChineseTranscript = transcript.replace(/[a-zA-Z0-9\s\(\)\[\]{}\/\\\-_.,;:!?"']/g, '');
  
  result.stats.totalChineseChars = allChineseOriginal.length;
  result.stats.recognizedChineseChars = lcsLength(allChineseOriginal, allChineseTranscript);
  result.stats.chineseCoverage = allChineseOriginal.length > 0 
    ? result.stats.recognizedChineseChars / allChineseOriginal.length 
    : 0;

  const englishScore = result.stats.englishAccuracy * 100;
  const chineseScore = result.stats.chineseCoverage * 100;
  result.stats.overallScore = Math.round(englishScore * 0.4 + chineseScore * 0.6);

  return result;
}

export function formatAnalysisResult(analysis: AnalysisResult): string {
  const lines: string[] = [];
  
  lines.push('═══ 语音识别分析报告 ═══\n');
  
  lines.push('【总体评分】');
  lines.push(`  综合得分: ${analysis.stats.overallScore}/100`);
  lines.push(`  英文准确率: ${(analysis.stats.englishAccuracy * 100).toFixed(1)}%`);
  lines.push(`  中文覆盖率: ${(analysis.stats.chineseCoverage * 100).toFixed(1)}%\n`);
  
  lines.push('【英文词汇】');
  for (const w of analysis.englishWords) {
    const icon = w.matchType === 'exact' ? '✅' : w.matchType === 'fuzzy' ? '⚠️' : '❌';
    const detail = w.matchType === 'fuzzy' ? ` → "${w.recognized}" (${(w.similarity! * 100).toFixed(0)}%)` : '';
    lines.push(`  ${icon} ${w.original}${detail}`);
  }
  lines.push('');
  
  lines.push('【中文片段】');
  for (const seg of analysis.chineseSegments.slice(0, 8)) {
    const icon = seg.status === 'good' ? '✅' : seg.status === 'partial' ? '⚠️' : seg.status === 'garbled' ? '💫' : '❌';
    lines.push(`  ${icon} [${(seg.coverage * 100).toFixed(0)}%] ${seg.original}`);
    if (seg.recognizedPart && seg.status !== 'good') {
      lines.push(`     识别为: "${seg.recognizedPart.substring(0, 25)}..."`);
    }
  }
  
  lines.push('\n═══════════════════════');
  return lines.join('\n');
}

/**
 * 对 transcript 中常见的音译/错误英文术语进行替换。
 * 针对 Whisper 中文识别英文术语的常见错误做修正。
 */
export function phoneticCorrectEnglish(transcript: string, original: string): string {
  if (!original || !transcript) return transcript;

  const engWords = extractEnglishWords(original);
  if (engWords.length === 0) return transcript;

  let result = transcript;

  const has = (w: string) => engWords.some(e => e.toLowerCase() === w.toLowerCase());

  const phoneticPatterns: Array<[RegExp, string, string]> = [
    [/色克西[德得]/gi, 'Succeeded', 'Succeeded'],
    [/西[克塞]德/gi, 'Succeeded', 'Succeeded'],
    [/西[克塞]尔/gi, 'SIGKILL', 'SIGKILL'],
    [/西[克塞][特提]/gi, 'SIGTERM', 'SIGTERM'],
    [/西[克塞]/gi, 'SIG', 'SIG'],
    [/皮[文威维][西塞]/gi, 'PVC', 'PVC'],
    [/伊[替提][西塞]/gi, 'ETCD', 'ETCD'],
    [/埃提[西塞]帝/gi, 'ETCD', 'ETCD'],
    [/酷[贝伯]利[特提]/gi, 'Kubelet', 'Kubelet'],
    [/酷[贝伯]利/gi, 'Kube', 'Kube'],
    [/派[德得]/gi, 'Pod', 'Pod'],
    [/坡[德得]/gi, 'Pod', 'Pod'],
    [/泡[德得]/gi, 'Pod', 'Pod'],
    [/派[奥欧]德/gi, 'Pod', 'Pod'],
    [/泡[奥欧]德/gi, 'Pod', 'Pod'],
    [/飞[尔耳]/gi, 'Failed', 'Failed'],
    [/飞[尔耳]德/gi, 'Failed', 'Failed'],
    [/浪[宁宁]/gi, 'Running', 'Running'],
    [/浪[宁宁]英/gi, 'Running', 'Running'],
    [/阿皮[西塞][弗佛]/gi, 'APIServer', 'APIServer'],
    [/阿皮/gi, 'API', 'API'],
  ];

  for (const [pattern, replacement, checkWord] of phoneticPatterns) {
    if (has(checkWord)) {
      result = result.replace(pattern, replacement);
    }
  }

  return result;
}

export interface CorrectionLog {
  type: 'english' | 'split' | 'chinese' | 'pinyin' | 'phonetic';
  from: string;
  to: string;
  confidence: number;
}

/**
 * 智能纠错语音识别结果（主入口）
 * 
 * 纠错流程：
 * 1. 音译映射纠错（泡的 → Pod，喷顶 → Pending 等）
 * 2. 英文单词模糊匹配
 * 3. 粘连词拆分
 * 4. 中文拼音相似度纠错
 */
export function smartCorrectTranscript(
  transcript: string, 
  originalText: string, 
  threshold: number = 0.42
): { text: string; logs: CorrectionLog[] } {
  if (!transcript || !originalText) return { text: transcript, logs: [] };
  
  // 繁体转简体（Whisper 多语言模型可能返回繁体）
  transcript = toSimplified(transcript);
  
  const logs: CorrectionLog[] = [];
  
  const englishDict = extractEnglishWords(originalText);
  
  console.log(`[语音纠错] 开始处理...`);
  console.log(`[语音纠错] 英文词典(${englishDict.length}):`, englishDict.join(', '));
  
  let result = transcript;

  // ========== 第0轮：音译映射纠错 ==========
  const phoneticResult = correctByPhoneticMap(result, originalText);
  if (phoneticResult.logs.length > 0) {
    result = phoneticResult.text;
    for (const log of phoneticResult.logs) {
      logs.push({
        type: 'phonetic',
        from: log.from,
        to: log.to,
        confidence: log.score
      });
      console.log(`[语音纠错-phonetic] "${log.from}" → "${log.to}" (${log.score.toFixed(3)})`);
    }
  }

  const corrections: Array<{ from: string; to: string; score: number; type: CorrectionLog['type'] }> = [];

  // ========== 第一轮：英文单词纠错 ==========
  const wordRegex = /[a-zA-Z][a-zA-Z0-9]*/g;
  const matches: Array<{ word: string; index: number }> = [];
  let match;
  while ((match = wordRegex.exec(result))) {
    if (match[0].length >= 3) matches.push({ word: match[0], index: match.index });
  }

  for (const { word: matchedWord } of matches) {
    if (englishDict.some(d => d.toLowerCase() === matchedWord.toLowerCase())) continue;
    
    const bestMatch = findBestMatch(matchedWord, englishDict);
    
    if (bestMatch && bestMatch.score >= threshold) {
      corrections.push({
        from: matchedWord,
        to: bestMatch.word,
        score: bestMatch.score,
        type: 'english'
      });
      continue;
    }

    if (matchedWord.length >= 7) {
      const splitResult = trySplitWord(matchedWord, englishDict);
      if (splitResult && splitResult.confidence > 0.55) {
        corrections.push({
          from: matchedWord,
          to: splitResult.parts.join(' '),
          score: splitResult.confidence,
          type: 'split'
        });
      }
    }
  }

  // ========== 第二轮：中文拼音纠错 ==========
  const pinyinResult = correctChineseByPinyin(result, originalText);
  if (pinyinResult.logs.length > 0) {
    result = pinyinResult.text;
    for (const log of pinyinResult.logs) {
      logs.push({
        type: 'pinyin',
        from: log.from,
        to: log.to,
        confidence: log.score
      });
      console.log(`[语音纠错-pinyin] "${log.from}" → "${log.to}" (${log.score.toFixed(3)})`);
    }
  }

  // ========== 执行英文替换 ============
  const uniqueCorrections = new Map<string, { to: string; score: number; type: CorrectionLog['type'] }>();
  for (const c of corrections) {
    const existing = uniqueCorrections.get(c.from);
    if (!existing || c.score > existing.score) {
      uniqueCorrections.set(c.from, { to: c.to, score: c.score, type: c.type });
    }
  }

  const sortedCorrections = Array.from(uniqueCorrections.entries())
    .sort((a, b) => b[1].score - a[1].score);

  const replacedPositions = new Set<number>();
  for (const [from, { to, score, type }] of sortedCorrections) {
    let idx = result.indexOf(from);
    while (idx !== -1 && replacedPositions.has(idx)) {
      idx = result.indexOf(from, idx + 1);
    }
    if (idx !== -1) {
      replacedPositions.add(idx);
      result = result.substring(0, idx) + to + result.substring(idx + from.length);
      logs.push({ type, from, to, confidence: score });
      console.log(`[语音纠错-${type}] "${from}" → "${to}" (${score.toFixed(3)})`);
    }
  }

  console.log(`[语音纠错] 完成，共 ${logs.length} 处修正`);
  return { text: result, logs };
}
