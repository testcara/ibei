export function calculateJaccardSimilarity(str1: string, str2: string): number {
  const words1 = str1.toLowerCase().split(/\s+/).filter(w => w.length > 0);
  const words2 = str2.toLowerCase().split(/\s+/).filter(w => w.length > 0);
  
  if (words1.length === 0 && words2.length === 0) return 1;
  if (words1.length === 0 || words2.length === 0) return 0;
  
  const set1 = new Set(words1);
  const set2 = new Set(words2);
  
  const intersection = [...set1].filter(word => set2.has(word));
  const union = [...new Set([...words1, ...words2])];
  
  return intersection.length / union.length;
}

export function calculateLevenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  
  const dp: number[][] = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
  
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  
  return dp[m][n];
}

export function calculateSimilarity(str1: string, str2: string): number {
  const cleanStr1 = str1.replace(/[^\w\s]/g, '');
  const cleanStr2 = str2.replace(/[^\w\s]/g, '');
  
  const jaccard = calculateJaccardSimilarity(cleanStr1, cleanStr2);
  
  const maxLen = Math.max(cleanStr1.length, cleanStr2.length);
  const levenshtein = maxLen > 0 ? 1 - (calculateLevenshteinDistance(cleanStr1, cleanStr2) / maxLen) : 0;
  
  return Math.round((jaccard * 0.6 + levenshtein * 0.4) * 100);
}