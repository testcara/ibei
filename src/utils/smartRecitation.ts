/**
 * 智能背诵辅助工具
 * 
 * 功能列表：
 * 1. 智能标点 - 根据语音停顿自动添加标点
 * 2. 节奏分析 - 分析语速、停顿合理性
 * 3. 自适应纠错 - 结合上下文的智能纠正
 */

// ============ 类型定义 ============

export interface PauseEvent {
  timestamp: number;      // 停顿开始时间（相对）
  duration: number;       // 停顿时长（毫秒）
  position: number;       // 在文本中的位置
}

export interface RecitationMetrics {
  totalDuration: number;          // 总时长（秒）
  speechTime: number;             // 纯说话时间（秒）
  pauseTime: number;              // 总停顿时间（秒）
  averageSpeed: number;           // 平均语速（字/分钟）
  pauseCount: number;             // 停顿次数
  longPauseCount: number;         // 长停顿次数（>2秒）
  hesitationCount: number;        // 犹豫次数（0.5-2秒的停顿）
  rhythmScore: number;            // 节奏评分 (0-100)
}

// ============ 常量配置 ============

const PAUSE_THRESHOLDS = {
  SHORT_PAUSE: 300,       // 短停顿 < 300ms → 无标点
  COMMA_PAUSE: 500,       // 逗号停顿 300-800ms
  SENTENCE_PAUSE: 1200,   // 句号停顿 800-2000ms
  PARAGRAPH_PAUSE: 2500,  // 段落停顿 > 2000ms
} as const;

// ============ 智能标点模块 ============

export class PunctuationInserter {
  private lastTextEnd: number = 0;
  private pendingPauses: PauseEvent[] = [];
  
  /**
   * 记录一个语音停顿事件
   */
  recordPause(position: number, duration: number): void {
    this.pendingPauses.push({
      timestamp: Date.now(),
      duration,
      position,
    });
    
    // 只保留最近的10个停顿
    if (this.pendingPauses.length > 10) {
      this.pendingPauses.shift();
    }
  }
  
  /**
   * 根据停顿历史决定在当前位置插入什么标点
   */
  suggestPunctuation(textLength: number): string {
    if (this.pendingPauses.length === 0) return '';
    
    const lastPause = this.pendingPauses[this.pendingPauses.length - 1];
    
    if (lastPause.duration >= PAUSE_THRESHOLDS.PARAGRAPH_PAUSE) {
      return '\n\n';  // 段落分隔
    } else if (lastPause.duration >= PAUSE_THRESHOLDS.SENTENCE_PAUSE) {
      return '。';   // 句号
    } else if (lastPause.duration >= PAUSE_THRESHOLDS.COMMA_PAUSE) {
      return '，';   // 逗号
    }
    
    return '';  // 短停顿不加标点
  }
  
  /**
   * 对完整的识别文本应用智能标点（支持中英文）
   */
  applySmartPunctuation(transcript: string, originalText?: string): string {
    let result = transcript.trim();
    
    if (!result || result.length < 3) return result;
    
    // 1. 如果原文有标点，尝试对齐到原文标点位置
    if (originalText && this.hasPunctuation(originalText)) {
      result = this.alignWithOriginalPunctuation(result, originalText);
      return result;
    }
    
    // 2. 基于停顿记录在合适位置插入标点
    result = this.insertPausesBasedPunctuation(result);
    
    // 3. 后处理
    result = this.postProcessPunctuation(result);
    
    return result;
  }

  /**
   * 基于停顿记录在文本中插入标点
   * 核心改进：不再用空格分割，而是根据停顿位置映射到文本字符位置
   */
  private insertPausesBasedPunctuation(text: string): string {
    if (this.pendingPauses.length === 0) return text;

    // 按停顿时长排序（长的优先处理）
    const sortedPauses = [...this.pendingPauses]
      .filter(p => p.duration > PAUSE_THRESHOLDS.SHORT_PAUSE)
      .sort((a, b) => b.duration - a.duration);

    if (sortedPauses.length === 0) return text;

    // 将停顿位置映射到当前文本长度比例
    const textLen = text.length;
    const insertionPoints: Array<{ charIndex: number; punct: string }> = [];

    for (const pause of sortedPauses) {
      // 停顿位置是记录时刻的文本长度，需要按比例映射到最终文本
      let targetPos: number;
      
      if (pause.position > 0 && pause.position <= textLen) {
        // 直接使用记录的位置（如果合理的话）
        targetPos = Math.min(pause.position, textLen - 1);
      } else {
        // 按停顿顺序估算位置：均匀分布在文本中
        const idxInSorted = sortedPauses.indexOf(pause);
        targetPos = Math.round((idxInSorted + 1) / (sortedPauses.length + 1) * textLen);
      }

      // 找到合适的字符边界（中文/英文单词后）
      const insertPos = this.findInsertionPosition(text, targetPos, insertionPoints);
      
      if (insertPos !== -1) {
        const punct = this.getPunctuationForPause(pause.duration);
        if (punct) {
          insertionPoints.push({ charIndex: insertPos, punct });
        }
      }
    }

    // 按位置从后往前插入（避免位置偏移）
    insertionPoints.sort((a, b) => b.charIndex - a.charIndex);
    
    let result = text;
    for (const { charIndex, punct } of insertionPoints) {
      if (charIndex >= 0 && charIndex < result.length) {
        result = result.substring(0, charIndex + 1) + punct + result.substring(charIndex + 1);
      }
    }

    console.log(`[智能标点] 插入 ${insertionPoints.length} 个标点`);
    return result;
  }

  /**
   * 找到合适的标点插入位置（字符边界处）
   */
  private findInsertionPosition(
    text: string, 
    approximatePos: number,
    existingInsertions: Array<{ charIndex: number; punct: string }>
  ): number {
    const maxPos = Math.min(approximatePos, text.length - 1);
    
    // 在近似位置前后搜索最佳插入点（±3个字符范围）
    let bestPos = -1;
    let bestScore = -Infinity;

    for (let offset = 0; offset <= 5; offset++) {
      for (const dir of [1, -1]) {
        const pos = maxPos + (offset * dir);
        
        if (pos < 0 || pos >= text.length) continue;
        if (existingInsertions.some(e => Math.abs(e.charIndex - pos) < 2)) continue;

        const char = text[pos];
        const nextChar = pos + 1 < text.length ? text[pos + 1] : '';
        
        // 计算这个位置的适合度评分
        let score = 0;
        
        // 中文后面是好位置
        if (/[\u4e00-\u9fa5]/.test(char)) {
          score += 10;
          // 另一个中文或空格/结尾更好
          if (/[\u4e00-\u9fa5\s]$/.test(nextChar) || !nextChar) score += 5;
        }
        // 英文字母/数字后面也可以
        else if (/[a-zA-Z0-9]/.test(char)) {
          score += 5;
          if (/[\s\u4e00-\u9fa5]/.test(nextChar) || !nextChar) score += 3;
        }
        // 已有标点的位置跳过
        if (/[，。；！？、,.!?]/.test(char) || /[，。；！？、,.!?]/.test(nextChar)) {
          score -= 20;
        }
        
        // 越接近目标位置越好
        score -= Math.abs(pos - maxPos) * 0.5;

        if (score > bestScore) {
          bestScore = score;
          bestPos = pos;
        }
      }
    }

    return bestPos;
  }
  
  private hasPunctuation(text: string): boolean {
    return /[，。；！？、]/.test(text);
  }
  
  private alignWithOriginalPunctuation(transcript: string, original: string): string {
    // 将原文的标点模式应用到识别文本上
    const origPunctPositions: Array<{ index: number; char: string }> = [];
    const punctRegex = /[，。；！？、\n]/g;
    let m;
    while ((m = punctRegex.exec(original))) {
      origPunctPositions.push({ index: m.index, char: m[0] });
    }
    
    if (origPunctPositions.length === 0) return transcript;
    
    // 按比例映射标点位置
    const ratio = transcript.length / original.length;
    let result = '';
    let addedIndices = new Set<number>();
    
    for (const { index: origIndex, char } of origPunctPositions) {
      const targetPos = Math.round(origIndex * ratio);
      if (targetPos > 0 && targetPos < transcript.length && !addedIndices.has(targetPos)) {
        result = transcript.substring(0, targetPos) + char + transcript.substring(targetPos);
        addedIndices.add(targetPos);
        // 调整后续位置
        transcript = result;
      }
    }
    
    return result || transcript;
  }
  
  private getPunctuationForPause(duration: number): string {
    if (duration >= PAUSE_THRESHOLDS.PARAGRAPH_PAUSE) return '\n';
    if (duration >= PAUSE_THRESHOLDS.SENTENCE_PAUSE) return '。';
    if (duration >= PAUSE_THRESHOLDS.COMMA_PAUSE) return '，';
    return '';
  }
  
  private postProcessPunctuation(text: string): string {
    // 移除重复标点
    text = text.replace(/([，。；！？])\1+/g, '$1');
    // 确保句首大写（英文）
    text = text.replace(/(^|[。！？])\s*([a-z])/g, (_, p1, p2) => p1 + p2.toUpperCase());
    return text;
  }
  
  reset(): void {
    this.pendingPauses = [];
    this.lastTextEnd = 0;
  }
}

// ============ 节奏分析模块（简化版 - 基于引擎事件 + 音频检测） ============

export class RhythmAnalyzer {
  private startTime: number = 0;
  private lastResultTime: number = 0;
  private isFirstResult: boolean = true;
  private audioPauses: number[] = [];      // 来自音频检测的停顿
  private eventGaps: number[] = [];        // 来自事件间隔的停顿
  
  startSession(): void {
    this.startTime = Date.now();
    this.lastResultTime = Date.now();
    this.isFirstResult = true;
    this.audioPauses = [];
    this.eventGaps = [];
  }
  
  /**
   * 每次收到语音识别结果时调用（用于检测引擎事件间的停顿）
   */
  onResult(): void {
    const now = Date.now();
    
    if (!this.isFirstResult) {
      const gap = now - this.lastResultTime;
      // 两次结果间隔 > 800ms 视为一次停顿（用户思考/换气）
      if (gap > 800) {
        this.eventGaps.push(gap);
        console.log(`[事件停顿] ${Math.round(gap)}ms`);
      }
    }
    
    this.lastResultTime = now;
    this.isFirstResult = false;
  }
  
  /**
   * 记录音频检测到的停顿（保留原有音频分析功能）
   */
  recordAudioPause(duration: number): void {
    if (duration > 300) {
      this.audioPauses.push(duration);
    }
  }
  
  /**
   * 获取节奏指标
   * @param finalTextLength 最终识别文本的字符数
   */
  getMetrics(finalTextLength: number = 0): RecitationMetrics {
    const now = Date.now();
    const totalDuration = (now - this.startTime) / 1000; // 总秒数
    
    // 合并两种来源的停顿，去重（避免重复计算）
    const allPauses = this.mergePauses();
    const pauseCount = allPauses.length;
    
    // 停顿总时间（毫秒转秒）
    const totalPauseMs = allPauses.reduce((a, b) => a + b, 0);
    const pauseTime = totalPauseMs / 1000;
    
    // 纯说话时间 = 总时间 - 停顿时间（至少保留0.1秒避免除零）
    const speechTime = Math.max(0.1, totalDuration - pauseTime);
    
    // 平均语速 = 字符数 / 说话时间(分钟)
    // 如果没有文本长度，用事件次数估算
    const effectiveLength = finalTextLength > 0 ? finalTextLength : this.estimateTextLength();
    const averageSpeed = (effectiveLength / speechTime) * 60;
    
    // 停顿分类统计
    const longPauseCount = allPauses.filter(p => p > 2000).length;
    const hesitationCount = allPauses.filter(p => p >= 500 && p <= 2000).length;
    
    // 节奏评分
    const rhythmScore = this.calculateRhythmScore(averageSpeed, longPauseCount, hesitationCount, pauseCount);
    
    return {
      totalDuration,
      speechTime,
      pauseTime,
      averageSpeed: Math.round(averageSpeed),
      pauseCount,
      longPauseCount,
      hesitationCount,
      rhythmScore,
    };
  }
  
  getRhythmFeedback(): string {
    const metrics = this.getMetrics();
    const tips: string[] = [];
    
    // 语速建议
    if (metrics.averageSpeed === 0) {
      if (metrics.totalDuration < 3) {
        tips.push('⏱️ 时间太短，暂无法评估');
      } else {
        tips.push('📊 等待数据中...');
      }
    } else if (metrics.averageSpeed > 260) {
      tips.push(`💨 ${metrics.averageSpeed}字/分 偏快，放慢一点更清晰`);
    } else if (metrics.averageSpeed >= 180 && metrics.averageSpeed <= 260) {
      tips.push(`🚀 ${metrics.averageSpeed}字/分 流畅有力`);
    } else if (metrics.averageSpeed >= 120 && metrics.averageSpeed < 180) {
      tips.push(`✨ ${metrics.averageSpeed}字/分 语速适中，很棒！`);
    } else if (metrics.averageSpeed >= 80 && metrics.averageSpeed < 120) {
      tips.push(`🌊 ${metrics.averageSpeed}字/分 稳健节奏`);
    } else {
      tips.push(`🐢 ${metrics.averageSpeed}字/分 可以再流畅些`);
    }
    
    // 停顿分析
    const totalPauses = metrics.pauseCount;
    if (totalPauses > 15) {
      tips.push(`⏸️ ${totalPauses}次停顿，尝试连贯表达`);
    } else if (totalPauses >= 8 && totalPauses <= 14) {
      tips.push(`${totalPauses}次停顿，节奏分明`);
    } else if (totalPauses >= 4 && totalPauses <= 7) {
      tips.push(`✓ ${totalPauses}次自然停顿`);
    }
    
    // 长停顿警告
    if (metrics.longPauseCount > 0) {
      tips.push(`⚠️ ${metrics.longPauseCount}处卡顿需注意`);
    }
    
    // 综合评价
    if (metrics.rhythmScore >= 85) {
      tips.unshift('🎯 完美节奏！');
    } else if (metrics.rhythmScore >= 70) {
      tips.unshift('👍 节奏不错');
    } else if (metrics.rhythmScore >= 55) {
      tips.unshift('💪 继续加油');
    }

    return tips.join(' | ');
  }
  
  /**
   * 合并两种来源的停顿，简单去重
   */
  private mergePauses(): number[] {
    // 简单合并：优先使用音频检测的停顿（更精确），补充事件间隔停顿
    const combined = [...this.audioPauses];
    
    // 对于每个事件停顿，如果没有相近的音频停顿则添加
    for (const eventGap of this.eventGaps) {
      const hasNearbyAudio = combined.some(
        ap => Math.abs(ap - eventGap) < 500
      );
      if (!hasNearbyAudio) {
        combined.push(eventGap);
      }
    }
    
    return combined;
  }
  
  /**
   * 估算文本长度（当没有最终文本时）
   */
  private estimateTextLength(): number {
    // 基于事件次数和平均每次事件的文本量估算
    // 假设平均每次结果约 5-10 个字符
    return (this.eventGaps.length + 1) * 8;
  }
  
  /**
   * 计算节奏评分 (0-100) - 优化版
   * 
   * 评分维度：
   * - 语速 (40分)：理想 120-200 字/分钟
   * - 流畅度 (30分)：长停顿和犹豫次数
   * - 停顿合理性 (20分)：适当的停顿表明有节奏感
   * - 基础分 (10分)：只要完成就有基础分
   */
  private calculateRhythmScore(
    speed: number, 
    longPauses: number, 
    hesitations: number,
    totalPauses: number
  ): number {
    let speedScore = 0;      // 语速分 (40)
    let fluencyScore = 10;   // 流畅度分 (30)
    let pauseScore = 5;      // 停顿合理性分 (20)
    
    // ============ 语速评分 (40分满分) ============
    if (speed === 0) {
      // 没有有效数据，可能是背诵时间太短
      speedScore = 15; // 给个基础分
    } else if (speed >= 120 && speed <= 180) {
      // 理想语速范围
      speedScore = 40;
    } else if (speed >= 100 && speed <= 220) {
      // 可接受范围
      speedScore = 32;
    } else if (speed >= 80 && speed <= 250) {
      // 一般范围
      speedScore = 24;
    } else if (speed > 260) {
      // 语速过快，但至少在背
      speedScore = 18;
    } else {
      // 语速过慢
      speedScore = 12;
    }
    
    // ============ 流畅度评分 (30分满分) ============
    fluencyScore -= Math.min(longPauses * 6, 18); // 长停顿每次最多扣6分，最多扣18
    fluencyScore -= Math.min(hesitations * 2, 12); // 犹豫每次扣2分，最多扣12
    fluencyScore = Math.max(0, fluencyScore);
    
    // ============ 停顿合理性 (20分满分) ============
    // 完全没有停顿可能是在念（或者时间很短）
    if (totalPauses >= 1 && totalPauses <= 3) {
      pauseScore = 16; // 少量停顿，节奏清晰
    } else if (totalPauses >= 4 && totalPauses <= 8) {
      pauseScore = 20; // 停顿数量理想
    } else if (totalPauses >= 9 && totalPauses <= 15) {
      pauseScore = 14; // 停顿稍多但可接受
    } else if (totalPauses > 15) {
      pauseScore = 8; // 停顿过多
    }
    // totalPauses === 0 时保持 5 分
    
    // ============ 总分计算 ============
    const baseScore = 10; // 基础参与分
    const totalScore = baseScore + speedScore + fluencyScore + pauseScore;
    
    return Math.max(0, Math.min(100, Math.round(totalScore)));
  }
}

// ============ 自适应纠错增强器 ============

export class AdaptiveCorrector {
  private contextWindow: string[] = [];  // 最近识别的内容作为上下文
  private errorPatterns: Map<string, string> = new Map();  // 学习到的错误模式
  
  /**
   * 使用上下文信息进行更智能的纠错
   */
  correctWithContext(
    transcript: string,
    originalText: string,
    contextSize: number = 3
  ): { corrected: string; contextUsed: boolean } {
    // 1. 基础纠错（调用已有的 smartCorrectTranscript）
    // 这里简化，实际应该导入并使用
    
    // 2. 上下文一致性检查
    let corrected = transcript;
    let contextUsed = false;
    
    // 检查是否与上下文矛盾
    if (this.contextWindow.length >= contextSize) {
      const recentContext = this.contextWindow.slice(-contextSize).join(' ');
      
      // 如果当前结果与上下文明显不连贯，可能是误识
      if (this.checkDiscontinuity(recentContext, corrected)) {
        console.log('[自适应纠错] 检测到不连贯，使用上下文修正...');
        corrected = this.fixDiscontinuity(recentContext, corrected, originalText);
        contextUsed = true;
      }
    }
    
    // 更新上下文窗口
    this.contextWindow.push(corrected);
    if (this.contextWindow.length > 10) {
      this.contextWindow.shift();
    }
    
    return { corrected, contextUsed };
  }
  
  private checkDiscontinuity(context: string, newText: string): boolean {
    // 简单检查：如果新文本的开头与上下文结尾完全无关
    const contextEnd = context.slice(-10).trim();
    const newTextStart = newText.slice(0, 10).trim();
    
    // 如果两者没有共同字符且长度都足够，认为不连贯
    if (contextEnd.length >= 3 && newTextStart.length >= 3) {
      const commonChars = [...contextEnd].filter(c => newTextStart.includes(c)).length;
      return commonChars === 0;
    }
    return false;
  }
  
  private fixDiscontinuity(context: string, wrongText: string, original: string): string {
    // 从原文中找到应该出现在这里的内容
    const contextKeywords = this.extractKeywords(context);
    
    for (const keyword of contextKeywords) {
      const idxInOriginal = original.indexOf(keyword);
      if (idxInOriginal !== -1) {
        // 找到关键词后的内容
        const afterKeyword = original.substring(idxInOriginal + keyword.length).substring(0, 30);
        if (afterKeyword && afterKeyword.length > 5) {
          return afterKeyword; // 返回原文中应该出现的内容
        }
      }
    }
    
    return wrongText;  // 无法修正则返回原值
  }
  
  private extractKeywords(text: string): string[] {
    // 简单提取关键词：英文单词和中文短语
    const words: string[] = [];
    const englishRegex = /[A-Z][a-zA-Z]+/g;
    let m;
    while ((m = englishRegex.exec(text))) words.push(m[0]);
    return words;
  }
  
  /**
   * 学习错误模式（用户手动修正时调用）
   */
  learnCorrection(wrong: string, correct: string): void {
    this.errorPatterns.set(wrong.toLowerCase(), correct);
    console.log(`[学习错误模式] "${wrong}" → "${correct}"`);
  }
  
  /**
   * 应用已学习的错误模式
   */
  applyLearnedPatterns(text: string): string {
    let result = text;
    for (const [wrong, correct] of this.errorPatterns) {
      if (result.toLowerCase().includes(wrong)) {
        const idx = result.toLowerCase().indexOf(wrong);
        result = result.substring(0, idx) + correct + result.substring(idx + wrong.length);
        console.log(`[应用已学模式] 自动修正`);
      }
    }
    return result;
  }
}

// ============ 导出便捷实例 ============

export const punctuationInserter = new PunctuationInserter();
export const rhythmAnalyzer = new RhythmAnalyzer();
export const adaptiveCorrector = new AdaptiveCorrector();
