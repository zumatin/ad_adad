// src/lib/timeSignals.ts
export type Review = { text: string; stars: number | null; dateISO?: string };

export type TimeSeriesPoint = {
  date: string; // YYYY-MM-DD
  count: number;
  shortCount: number;
};

export type TimeSignals = {
  enabled: boolean;                 // 拡張から dateISO が来た時だけ true
  totalWithDate: number;
  window7: number;
  window30: number;
  ratio7: number;                   // window7 / totalWithDate
  ratio30: number;                  // window30 / totalWithDate
  spikeScore: number;               // 0-100（急増度）
  shortConcentrationScore: number;  // 0-100（短文集中度）
  topBurstDay?: { date: string; count: number; shortCount: number };
  daily: TimeSeriesPoint[];         // 直近〜過去の折れ線/棒用
};

function clamp01(x: number) {
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function isISODate(s?: string) {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function computeTimeSignals(reviews: Review[]): TimeSignals {
  const dated = reviews.filter((r) => isISODate(r.dateISO));
  if (dated.length < 8) {
    return {
      enabled: false,
      totalWithDate: dated.length,
      window7: 0,
      window30: 0,
      ratio7: 0,
      ratio30: 0,
      spikeScore: 0,
      shortConcentrationScore: 0,
      daily: [],
    };
  }

  // 日別集計
  const map = new Map<string, { count: number; shortCount: number }>();
  for (const r of dated) {
    const date = r.dateISO!;
    const text = (r.text || "").trim();
    const isShort = text.length <= 28; // 短文閾値（好みで調整）
    const cur = map.get(date) || { count: 0, shortCount: 0 };
    cur.count += 1;
    if (isShort) cur.shortCount += 1;
    map.set(date, cur);
  }

  // daily をソート
  const daily = Array.from(map.entries())
    .map(([date, v]) => ({ date, count: v.count, shortCount: v.shortCount }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // 直近窓
  const now = new Date();
  const d7 = new Date(now); d7.setDate(d7.getDate() - 7);
  const d30 = new Date(now); d30.setDate(d30.getDate() - 30);

  const window7 = dated.filter((r) => new Date(r.dateISO!).getTime() >= d7.getTime()).length;
  const window30 = dated.filter((r) => new Date(r.dateISO!).getTime() >= d30.getTime()).length;

  const totalWithDate = dated.length;
  const ratio7 = totalWithDate ? window7 / totalWithDate : 0;
  const ratio30 = totalWithDate ? window30 / totalWithDate : 0;

  // 急増（スパイク）：
  // - 直近7日平均が過去平均との差でどれくらい突出しているか
  // - 過去=それ以前の全期間（簡易）
  const ms7 = 1000 * 60 * 60 * 24 * 7;
  const recentStart = new Date(now.getTime() - ms7);

  const recentDays = new Map<string, number>();
  for (let i = 0; i < 7; i++) {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - i);
    recentDays.set(ymd(dt), 0);
  }
  for (const p of daily) {
    if (recentDays.has(p.date)) recentDays.set(p.date, p.count);
  }
  const recentAvg = Array.from(recentDays.values()).reduce((a, b) => a + b, 0) / 7;

  const pastPoints = daily.filter((p) => new Date(p.date).getTime() < recentStart.getTime());
  const pastAvg = pastPoints.length ? pastPoints.reduce((a, b) => a + b.count, 0) / Math.max(1, pastPoints.length) : 0.0001;

  // 突出率
  const spikeRatio = recentAvg / Math.max(0.25, pastAvg);

  // 0..100 へ（2倍で50、4倍で80、6倍で100 みたいなカーブ）
  const spikeScore = Math.round(100 * clamp01((spikeRatio - 1) / 5));

  // 「同じ日付に短文集中」
  // - 各日の短文率 shortCount/count の最大値 × その日の件数の重み
  let top = { date: "", count: 0, shortCount: 0, score: 0 };
  for (const p of daily) {
    const shortRate = p.count ? p.shortCount / p.count : 0;
    const weight = clamp01(p.count / 10); // 10件以上なら重み1
    const s = shortRate * weight;
    if (s > top.score) top = { date: p.date, count: p.count, shortCount: p.shortCount, score: s };
  }
  const shortConcentrationScore = Math.round(100 * clamp01(top.score * 1.25)); // 少し強め

  // topBurstDay
  const topBurstDay = top.date ? { date: top.date, count: top.count, shortCount: top.shortCount } : undefined;

  return {
    enabled: true,
    totalWithDate,
    window7,
    window30,
    ratio7,
    ratio30,
    spikeScore,
    shortConcentrationScore,
    topBurstDay,
    daily,
  };
}
