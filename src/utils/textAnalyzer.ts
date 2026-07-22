// 中文文本分析：基于 bigram 的相似度计算 + 逐句差异对比

export interface DiffItem {
  type: 'delete' | 'add' | 'modify';
  original: string;
  recitation: string;
  location: string;
}

export interface Problem {
  type: 'missing' | 'error' | 'order' | 'incomplete';
  location: string;
  description: string;
}

export interface Scores {
  total: number;
  coverage: number;     // 内容覆盖度
  accuracy: number;     // 表达准确度
  completeness: number; // 完整度
}

export type Grade = 'excellent' | 'good' | 'pass' | 'improve';

export interface Analysis {
  differences: DiffItem[];
  problems: Problem[];
  suggestions: string[];
}

export interface CharDiff {
  char: string;
  status: 'matched' | 'missing' | 'wrong' | 'punctuation';
  cleanIndex: number;
}

export interface EvaluationResult {
  scores: Scores;
  grade: Grade;
  analysis: Analysis;
  characterMap: CharDiff[];
}

// --------------- 工具函数 ---------------

// 将连续英文/数字单词替换为单个占位符，评分时把英文视为整体
function normalizeEnglish(text: string): string {
  return text.replace(/[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*/g, '\0');
}

/** 生成字符 bigrams */
function bigrams(text: string): Set<string> {
  const normalized = normalizeEnglish(text);
  const set = new Set<string>();
  for (let i = 0; i < normalized.length - 1; i++) {
    set.add(normalized[i] + normalized[i + 1]);
  }
  return set;
}

/** 清理文本：去标点、去空格 */
function cleanText(text: string): string {
  return text
    .replace(/[\s\n\r，。！？；：、""''（）《》【】\[\]{}…—\-]/g, '')
    .trim();
}

/** 按句子分割（中英文标点） */
function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[。！？；\n])/g)
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

// --------------- 相似度计算 ---------------

/** bigram Jaccard 相似度 */
function calculateSimilarity(original: string, recitation: string): number {
  const cleanOrig = cleanText(original);
  const cleanRec = cleanText(recitation);

  if (cleanOrig.length === 0) return 0;

  const origBigrams = bigrams(cleanOrig);
  const recBigrams = bigrams(cleanRec);

  if (origBigrams.size === 0 && recBigrams.size === 0) return 100;
  if (origBigrams.size === 0) return 0;

  let intersection = 0;
  for (const bg of recBigrams) {
    if (origBigrams.has(bg)) intersection++;
  }

  const union = origBigrams.size + recBigrams.size - intersection;
  return Math.round((intersection / union) * 100);
}

/** Levenshtein 距离比率 */
function similarityRatio(original: string, recitation: string): number {
  const cleanOrig = normalizeEnglish(cleanText(original));
  const cleanRec = normalizeEnglish(cleanText(recitation));

  if (cleanOrig.length === 0) return cleanRec.length === 0 ? 100 : 0;

  const m = cleanOrig.length;
  const n = cleanRec.length;

  if (m === 0) return n === 0 ? 100 : 0;

  let prev = new Array(n + 1);
  let curr = new Array(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      if (cleanOrig[i - 1] === cleanRec[j - 1]) {
        curr[j] = prev[j - 1];
      } else {
        curr[j] = 1 + Math.min(prev[j], curr[j - 1], prev[j - 1]);
      }
    }
    [prev, curr] = [curr, prev];
  }

  return Math.round((1 - prev[n] / Math.max(m, n)) * 100);
}

// --------------- 逐句差异对比 ---------------

/** 句子级对比：返回 DiffItem[] */
function findDifferences(original: string, recitation: string): DiffItem[] {
  const origSentences = splitSentences(original);
  const recSentences = splitSentences(recitation);
  const diffs: DiffItem[] = [];

  if (origSentences.length === 0 && recSentences.length === 0) return diffs;

  // 只有背诵、没有原文：全是新增
  if (origSentences.length === 0) {
    recSentences.forEach((s, i) => {
      diffs.push({ type: 'add', original: '', recitation: s, location: `背诵第${i + 1}句` });
    });
    return diffs;
  }

  // 只有原文、没有背诵：全是遗漏
  if (recSentences.length === 0) {
    origSentences.forEach((s, i) => {
      diffs.push({ type: 'delete', original: s, recitation: '', location: `原文第${i + 1}句` });
    });
    return diffs;
  }

  // 贪心匹配：原文每个句子找背诵中最相似的句子
  const usedRec = new Set<number>();
  const matches: Map<number, { recIndex: number; score: number }> = new Map();

  for (let oi = 0; oi < origSentences.length; oi++) {
    let bestScore = 0;
    let bestRec = -1;

    for (let ri = 0; ri < recSentences.length; ri++) {
      if (usedRec.has(ri)) continue;
      const score = calculateSimilarity(origSentences[oi], recSentences[ri]);
      if (score > bestScore) {
        bestScore = score;
        bestRec = ri;
      }
    }

    if (bestRec >= 0 && bestScore >= 30) {
      matches.set(oi, { recIndex: bestRec, score: bestScore });
      usedRec.add(bestRec);
    }
  }

  // 生成 diff
  for (let oi = 0; oi < origSentences.length; oi++) {
    const match = matches.get(oi);
    if (!match) {
      diffs.push({
        type: 'delete',
        original: origSentences[oi],
        recitation: '',
        location: `原文第${oi + 1}句`,
      });
    } else if (match.score < 70) {
      diffs.push({
        type: 'modify',
        original: origSentences[oi],
        recitation: recSentences[match.recIndex],
        location: `原文第${oi + 1}句 → 背诵`,
      });
    }
  }

  // 背诵中新增的句子
  for (let ri = 0; ri < recSentences.length; ri++) {
    if (!usedRec.has(ri)) {
      diffs.push({
        type: 'add',
        original: '',
        recitation: recSentences[ri],
        location: `背诵第${ri + 1}句`,
      });
    }
  }

  return diffs;
}

// --------------- 问题分析 ---------------

function analyzeCoverage(differences: DiffItem[]): Problem[] {
  const problems: Problem[] = [];
  const deleted = differences.filter(d => d.type === 'delete');

  for (const item of deleted) {
    problems.push({
      type: 'missing',
      location: item.location,
      description: `遗漏内容：${item.original.length > 25 ? item.original.substring(0, 25) + '...' : item.original}`,
    });
  }

  return problems;
}

function analyzeAccuracy(differences: DiffItem[]): Problem[] {
  const problems: Problem[] = [];
  const modified = differences.filter(d => d.type === 'modify');

  for (const item of modified) {
    problems.push({
      type: 'error',
      location: item.location,
      description: `表达有偏差：原文"${item.original.length > 20 ? item.original.substring(0, 20) + '...' : item.original}"，你说的是"${item.recitation.length > 20 ? item.recitation.substring(0, 20) + '...' : item.recitation}"`,
    });
  }

  return problems;
}

function analyzeOrder(differences: DiffItem[]): Problem[] {
  const problems: Problem[] = [];
  const deletedCount = differences.filter(d => d.type === 'delete').length;
  const addedCount = differences.filter(d => d.type === 'add').length;

  if (deletedCount > 0 && addedCount > 0) {
    problems.push({
      type: 'order',
      location: '整体结构',
      description: `内容结构不完整：遗漏 ${deletedCount} 处，新增 ${addedCount} 处（可能是顺序调整导致）`,
    });
  }

  return problems;
}

function analyzeCompleteness(differences: DiffItem[], originalLen: number, recitationLen: number): Problem[] {
  const problems: Problem[] = [];

  if (originalLen === 0) return problems;

  const ratio = recitationLen / originalLen;

  if (ratio < 0.5) {
    problems.push({
      type: 'incomplete',
      location: '整体',
      description: `内容严重不完整：你的背诵长度仅为原文的 ${Math.round(ratio * 100)}%（${recitationLen} 字 vs ${originalLen} 字），缺失超过一半内容`,
    });
  } else if (ratio < 0.8) {
    problems.push({
      type: 'incomplete',
      location: '整体',
      description: `内容不够完整：你的背诵长度为原文的 ${Math.round(ratio * 100)}%（${recitationLen} 字 vs ${originalLen} 字），存在明显遗漏`,
    });
  }

  return problems;
}

// --------------- 生成建议 ---------------

function generateSuggestions(
  differences: DiffItem[],
  problems: Problem[],
  scores: Scores
): string[] {
  const suggestions: string[] = [];

  const deleted = differences.filter(d => d.type === 'delete');
  const modified = differences.filter(d => d.type === 'modify');
  const added = differences.filter(d => d.type === 'add');

  if (deleted.length > 0) {
    suggestions.push(`有 ${deleted.length} 处内容遗漏，建议重点背诵这些段落`);
    const sampleDeleted = deleted.slice(0, 2);
    for (const d of sampleDeleted) {
      suggestions.push(
        `遗漏：${d.original.length > 30 ? d.original.substring(0, 30) + '...' : d.original}`
      );
    }
    if (deleted.length > 2) {
      suggestions.push(`...还有 ${deleted.length - 2} 处遗漏，点击"再练一遍"重点攻克遗漏部分`);
    }
  }

  if (modified.length > 0) {
    suggestions.push(`有 ${modified.length} 处表达与原文有偏差，注意措辞准确性`);
  }

  if (added.length > 0 && deleted.length === 0) {
    suggestions.push(`背诵中有 ${added.length} 处新增内容，尝试保持与原文一致`);
  }

  if (scores.coverage >= 90 && scores.accuracy >= 85) {
    suggestions.push('整体表现优秀，建议再巩固一次确保完全掌握');
  } else if (scores.coverage >= 75) {
    suggestions.push('核心内容已覆盖，针对遗漏部分再练习几遍即可达标');
  }

  return suggestions;
}

// --------------- 等级判定 ---------------

function calculateGrade(total: number): Grade {
  if (total >= 90) return 'excellent';
  if (total >= 75) return 'good';
  if (total >= 60) return 'pass';
  return 'improve';
}

// --------------- 主函数：完整评估 ---------------

function isPunctuationOrSpace(char: string): boolean {
  return cleanText(char) === '';
}

// 逐字比对：计算原文中每个字符的背诵状态（matched / missing / wrong / punctuation）
export function characterDiff(original: string, recitation: string): CharDiff[] {
  const cleanOrig = cleanText(original);
  const cleanRec = cleanText(recitation);

  const normOrig = normalizeEnglish(cleanOrig);
  const normRec = normalizeEnglish(cleanRec);

  const m = normOrig.length;
  const n = normRec.length;

  // Levenshtein 矩阵
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (normOrig[i - 1] === normRec[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }

  // 回溯得到每个 normOrig 字符的状态
  const alignNorm: ('match' | 'delete' | 'substitute')[] = new Array(m).fill('delete');
  let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && normOrig[i - 1] === normRec[j - 1]) {
      alignNorm[i - 1] = 'match';
      i--; j--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      // recitation 插入（多背了），不对应任何 cleanOrig 字符
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      // 优先标记为遗漏（delete），更符合背诵场景
      alignNorm[i - 1] = 'delete';
      i--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      alignNorm[i - 1] = 'substitute';
      i--; j--;
    } else {
      if (i > 0) { alignNorm[i - 1] = 'delete'; i--; }
      else if (j > 0) j--;
    }
  }

  // 将 normOrig 的匹配状态映射到 cleanOrig 的每个字符
  // 英文单词作为整体，共享同一个状态
  const cleanCharStatus: ('matched' | 'missing' | 'wrong')[] = [];
  let normIdx = 0;
  let ci = 0;
  while (ci < cleanOrig.length) {
    const ch = cleanOrig[ci];
    if (/[a-zA-Z0-9]/.test(ch)) {
      // 英文单词开头：找到整个单词
      let wordEnd = ci;
      while (wordEnd < cleanOrig.length && /[a-zA-Z0-9]/.test(cleanOrig[wordEnd])) {
        wordEnd++;
      }
      const status = alignNorm[normIdx] === 'match' ? 'matched' :
                     alignNorm[normIdx] === 'substitute' ? 'wrong' : 'missing';
      for (let k = ci; k < wordEnd; k++) {
        cleanCharStatus.push(status);
      }
      ci = wordEnd;
      normIdx++;
    } else {
      const status = alignNorm[normIdx] === 'match' ? 'matched' :
                     alignNorm[normIdx] === 'substitute' ? 'wrong' : 'missing';
      cleanCharStatus.push(status);
      ci++;
      normIdx++;
    }
  }

  // 映射回原始文本（含标点/空格）
  const result: CharDiff[] = [];
  let cleanIdx = 0;
  for (const char of original) {
    if (isPunctuationOrSpace(char)) {
      result.push({ char, status: 'punctuation', cleanIndex: -1 });
    } else {
      if (cleanIdx < cleanCharStatus.length) {
        const status = cleanCharStatus[cleanIdx];
        result.push({ char, status, cleanIndex: cleanIdx });
        cleanIdx++;
      } else {
        result.push({ char, status: 'missing', cleanIndex: -1 });
      }
    }
  }

  return result;
}

export function evaluateRecitation(original: string, recitation: string): EvaluationResult {
  if (!original.trim() || !recitation.trim()) {
    return {
      scores: { total: 0, coverage: 0, accuracy: 0, completeness: 0 },
      grade: 'improve',
      analysis: {
        differences: [],
        problems: [{ type: 'incomplete', location: '整体', description: '原文或背诵内容为空，无法评估' }],
        suggestions: ['请输入原文和背诵内容后重新评估'],
      },
      characterMap: [],
    };
  }

  const differences = findDifferences(original, recitation);

  // 1. 内容覆盖度 (50%)：bigram Jaccard
  const bigramScore = calculateSimilarity(original, recitation);

  // 2. 表达准确度 (30%)：Levenshtein 比率
  const editScore = similarityRatio(original, recitation);

  // 3. 完整度 (20%)：长度比例
  const cleanOrig = cleanText(original);
  const cleanRec = cleanText(recitation);
  const lengthRatio = Math.min(cleanRec.length / Math.max(cleanOrig.length, 1), 1);
  const completenessScore = Math.round(lengthRatio * 100);

  // 句子层面覆盖率
  const origSentences = splitSentences(original);
  const matchedSentences = origSentences.length - differences.filter(d => d.type === 'delete').length;
  const sentenceCoverage = origSentences.length > 0 ? matchedSentences / origSentences.length : 0;
  const coverageScore = Math.round(
    (bigramScore * 0.6 + sentenceCoverage * 100 * 0.4)
  );

  const accuracyScore = Math.round(
    editScore * 0.7 + (sentenceCoverage * 100) * 0.3
  );

  // 综合总分（加权）
  const total = Math.round(
    coverageScore * 0.50 +
    accuracyScore * 0.30 +
    completenessScore * 0.20
  );

  const grade = calculateGrade(total);

  // 收集问题
  const problems: Problem[] = [
    ...analyzeCoverage(differences),
    ...analyzeAccuracy(differences),
    ...analyzeOrder(differences),
    ...analyzeCompleteness(differences, cleanOrig.length, cleanRec.length),
  ];

  const suggestions = generateSuggestions(differences, problems, {
    total,
    coverage: coverageScore,
    accuracy: accuracyScore,
    completeness: completenessScore,
  });

  return {
    scores: {
      total,
      coverage: coverageScore,
      accuracy: accuracyScore,
      completeness: completenessScore,
    },
    grade,
    analysis: {
      differences,
      problems,
      suggestions,
    },
    characterMap: characterDiff(original, recitation),
  };
}
