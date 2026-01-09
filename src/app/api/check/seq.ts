/**
 * 最小の類似度計算（SequenceMatcherの代替）
 * レーベンシュタイン距離を使う簡易 ratio
 */
export class SequenceMatcher {
  static ratio(a: string, b: string): number {
    if (a === b) return 1.0;
    if (!a.length || !b.length) return 0.0;

    const dist = this.levenshtein(a, b);
    const maxLen = Math.max(a.length, b.length);
    return Math.max(0, 1 - dist / maxLen);
  }

  static levenshtein(a: string, b: string): number {
    const m = a.length;
    const n = b.length;

    const dp: number[] = new Array(n + 1);
    for (let j = 0; j <= n; j++) dp[j] = j;

    for (let i = 1; i <= m; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= n; j++) {
        const tmp = dp[j];
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[j] = Math.min(
          dp[j] + 1,
          dp[j - 1] + 1,
          prev + cost
        );
        prev = tmp;
      }
    }
    return dp[n];
  }
}
