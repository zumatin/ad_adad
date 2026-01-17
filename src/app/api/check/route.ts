﻿import { NextRequest, NextResponse } from "next/server";
import { SequenceMatcher } from "./seq";

type Review = { text: string; stars: number | null; dateISO?: string; dateText?: string };

const EMOTION_WORDS = ["最悪", "ひどい", "二度と", "クソ", "最高", "神", "詐欺", "ぼったくり", "ありえない", "やばい", "ヤバい"];

function verdictFromScore(s: number) {
  return s >= 80 ? "比較的安定" : s >= 60 ? "やや注意" : "慎重に判断";
}

function isISODate(s?: string) {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/**
 * 1行から星と本文を抜き出す
 * - 拡張の形式: 【5つ星】 本文
 * - ほかの形式: 5つ星 / ★★★★☆ などもある程度拾う
 */
function parseStarsAndRest(line: string): { stars: number | null; rest: string } {
  const raw = (line ?? "").trim();
  if (!raw) return { stars: null, rest: "" };

  const mBox = raw.match(/^【\s*([1-5])\s*つ星\s*】\s*(.*)$/);
  if (mBox) return { stars: Number(mBox[1]), rest: (mBox[2] ?? "").trim() };

  const mTs = raw.match(/^([1-5])\s*つ星[:：]?\s*(.*)$/);
  if (mTs) return { stars: Number(mTs[1]), rest: (mTs[2] ?? "").trim() };

  const head = raw.slice(0, 12);
  const stars = (head.match(/★/g) || []).length;
  if (stars >= 1 && stars <= 5) {
    const rest = raw.replace(/^[★☆\s]+/, "").trim();
    return { stars, rest };
  }

  return { stars: null, rest: raw };
}

/**
 * 口コミの分割（text入力用）
 */
function splitReviews(raw: string): Review[] {
  const text = (raw ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const blocks = text.split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);

  const out: Review[] = [];
  for (const b of blocks) {
    const lines = b.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!lines.length) continue;

    const first = parseStarsAndRest(lines[0]);
    const restLines = lines.slice(1).join("\n").trim();

    const body = [first.rest, restLines].filter(Boolean).join("\n").trim();
    if (body.length < 2) continue;

    out.push({ stars: first.stars, text: body });
  }

  if (out.length === 0 && text.length > 0) {
    return [{ stars: null, text }];
  }

  return out;
}

function normalizeIncomingReviews(anyReviews: any): Review[] {
  if (!Array.isArray(anyReviews)) return [];
  const out: Review[] = [];
  for (const r of anyReviews) {
    const text = typeof r?.text === "string" ? r.text.trim() : "";
    if (!text) continue;

    const stars = typeof r?.stars === "number" ? r.stars : null;
    const dateISO = typeof r?.dateISO === "string" ? r.dateISO.trim() : "";
    const dateText = typeof r?.dateText === "string" ? r.dateText.trim() : "";
    out.push({ text, stars, dateISO, dateText });
  }
  return out.slice(0, 400);
}

function pickSamplesForUI(reviews: Review[]) {
  const by: Record<string, Review[]> = { "5": [], "4": [], "3": [], "2": [], "1": [], unknown: [] };

  for (const r of reviews) {
    if (r.stars == null) by.unknown.push(r);
    else by[String(r.stars)].push(r);
  }

  return {
    "5": by["5"].slice(0, 2),
    "4": by["4"].slice(0, 1),
    "3": by["3"].slice(0, 1),
    "2": by["2"].slice(0, 1),
    "1": by["1"].slice(0, 2),
    unknown: by.unknown.slice(0, 2),
  };
}

/* =========================
   時系列：急増 / 短文集中 + ★別スタック用
   ========================= */

type StarCounts = { s1: number; s2: number; s3: number; s4: number; s5: number; unknown: number };
type TimePoint = { date: string; count: number; shortCount: number; lowStarCount: number; stars: StarCounts };

type TimeSignals = {
  enabled: boolean;
  totalWithDate: number;
  window7: number;
  window30: number;
  ratio7: number;
  ratio30: number;
  spikeScore: number; // 0-100
  shortConcentrationScore: number; // 0-100
  lowStarConcentrationScore: number; // 0-100
  topBurstDay?: { date: string; count: number; shortCount: number; lowStarCount: number };
  daily: TimePoint[];
};

function clamp01(x: number) {
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function emptyStars(): StarCounts {
  return { s1: 0, s2: 0, s3: 0, s4: 0, s5: 0, unknown: 0 };
}

function computeTimeSignals(reviews: Review[]): TimeSignals {
  const dated = reviews.filter((r) => isISODate(r.dateISO));

  // dateISO付きが少ないと時系列がノイズになるので無効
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
      lowStarConcentrationScore: 0,
      daily: [],
    };
  }

  const map = new Map<
    string,
    { count: number; shortCount: number; lowStarCount: number; stars: StarCounts }
  >();

  for (const r of dated) {
    const date = r.dateISO!;
    const text = (r.text || "").trim();
    const isShort = text.length <= 28;

    const cur = map.get(date) || { count: 0, shortCount: 0, lowStarCount: 0, stars: emptyStars() };
    cur.count += 1;
    if (isShort) cur.shortCount += 1;

    // 低評価(★1-2)
    if (typeof r.stars === "number" && r.stars <= 2) cur.lowStarCount += 1;

    // ★別カウント（スタック表示用）
    if (typeof r.stars === "number") {
      if (r.stars === 5) cur.stars.s5 += 1;
      else if (r.stars === 4) cur.stars.s4 += 1;
      else if (r.stars === 3) cur.stars.s3 += 1;
      else if (r.stars === 2) cur.stars.s2 += 1;
      else if (r.stars === 1) cur.stars.s1 += 1;
      else cur.stars.unknown += 1;
    } else {
      cur.stars.unknown += 1;
    }

    map.set(date, cur);
  }

  const daily: TimePoint[] = Array.from(map.entries())
    .map(([date, v]) => ({
      date,
      count: v.count,
      shortCount: v.shortCount,
      lowStarCount: v.lowStarCount,
      stars: v.stars,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const now = new Date();
  const d7 = new Date(now);
  d7.setDate(d7.getDate() - 7);
  const d30 = new Date(now);
  d30.setDate(d30.getDate() - 30);

  const window7 = dated.filter((r) => new Date(r.dateISO!).getTime() >= d7.getTime()).length;
  const window30 = dated.filter((r) => new Date(r.dateISO!).getTime() >= d30.getTime()).length;

  const totalWithDate = dated.length;
  const ratio7 = totalWithDate ? window7 / totalWithDate : 0;
  const ratio30 = totalWithDate ? window30 / totalWithDate : 0;

  // 急増：直近7日平均 / 過去平均との差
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

  const spikeRatio = recentAvg / Math.max(0.25, pastAvg);
  const spikeScore = Math.round(100 * clamp01((spikeRatio - 1) / 5)); // 6倍で100

  // 短文集中：短文率×件数重みの最大
  let topShort = { date: "", count: 0, shortCount: 0, lowStarCount: 0, score: 0 };
  for (const p of daily) {
    const shortRate = p.count ? p.shortCount / p.count : 0;
    const weight = clamp01(p.count / 10);
    const s = shortRate * weight;
    if (s > topShort.score) topShort = { date: p.date, count: p.count, shortCount: p.shortCount, lowStarCount: p.lowStarCount, score: s };
  }
  const shortConcentrationScore = Math.round(100 * clamp01(topShort.score * 1.25));

  // 低評価集中：低評価率×件数重みの最大
  let topLow = { date: "", count: 0, shortCount: 0, lowStarCount: 0, score: 0 };
  for (const p of daily) {
    const lowRate = p.count ? p.lowStarCount / p.count : 0;
    const weight = clamp01(p.count / 10);
    const s = lowRate * weight;
    if (s > topLow.score) topLow = { date: p.date, count: p.count, shortCount: p.shortCount, lowStarCount: p.lowStarCount, score: s };
  }
  const lowStarConcentrationScore = Math.round(100 * clamp01(topLow.score * 1.25));

  const pick = topLow.score >= topShort.score ? topLow : topShort;
  const topBurstDay = pick.date ? { date: pick.date, count: pick.count, shortCount: pick.shortCount, lowStarCount: pick.lowStarCount } : undefined;

  return {
    enabled: true,
    totalWithDate,
    window7,
    window30,
    ratio7,
    ratio30,
    spikeScore,
    shortConcentrationScore,
    lowStarConcentrationScore,
    topBurstDay,
    daily,
  };
}

/* =========================
   解析本体（既存 + 時系列）
   ========================= */
function analyze(textRaw: string, incomingReviews?: Review[]) {
  const reviews = (incomingReviews && incomingReviews.length ? incomingReviews : splitReviews(textRaw)) as Review[];
  const N = reviews.length;
  const texts = reviews.map((r) => r.text);

  const short = texts.filter((t) => t.length < 15).length;
  const veryShort = texts.filter((t) => t.length < 8).length;
  const emo = texts.filter((t) => EMOTION_WORDS.some((w) => t.includes(w))).length;

  let simPairs = 0;
  const LIMIT = Math.min(N, 80);
  for (let i = 0; i < LIMIT; i++) {
    for (let j = i + 1; j < LIMIT; j++) {
      const a = texts[i].slice(0, 1200);
      const b = texts[j].slice(0, 1200);
      const ratio = SequenceMatcher.ratio(a, b);
      if (ratio > 0.9) simPairs++;
    }
  }

  let score = 100;
  if (N) {
    score -= Math.round((short / N) * 30);
    score -= Math.round((veryShort / N) * 25);
    score -= Math.round((emo / N) * 20);
  }
  score -= Math.min(25, simPairs * 2);
  score = Math.max(0, Math.min(100, score));

  const stars_breakdown = {
    "5": reviews.filter((r) => r.stars === 5).length,
    "4": reviews.filter((r) => r.stars === 4).length,
    "3": reviews.filter((r) => r.stars === 3).length,
    "2": reviews.filter((r) => r.stars === 2).length,
    "1": reviews.filter((r) => r.stars === 1).length,
    unknown: reviews.filter((r) => r.stars == null).length,
  };

  const knownStars = Math.max(0, N - (stars_breakdown.unknown ?? 0));
  const extreme = (stars_breakdown["5"] ?? 0) + (stars_breakdown["1"] ?? 0);
  const polarity = knownStars ? extreme / knownStars : 0;
  const emoRate = N ? emo / N : 0;
  const shortRate = N ? short / N : 0;

  const basePairs = LIMIT >= 2 ? (LIMIT * (LIMIT - 1)) / 2 : 0;
  const simDensity = basePairs ? simPairs / basePairs : 0;

  let campaignScore = 0;
  if (N >= 8) {
    campaignScore += Math.min(45, Math.max(0, (polarity - 0.45) * 100));
    campaignScore += Math.min(25, Math.max(0, (emoRate - 0.08) * 250));
    campaignScore += Math.min(20, Math.max(0, (shortRate - 0.25) * 120));
    campaignScore += Math.min(25, Math.max(0, (simDensity - 0.02) * 600));
  } else if (N > 0) {
    campaignScore += Math.min(25, polarity * 25);
    campaignScore += Math.min(15, emoRate * 75);
    campaignScore += Math.min(10, shortRate * 30);
    campaignScore += Math.min(15, simDensity * 80);
  }

  const time = computeTimeSignals(reviews);
  if (time.enabled) {
    campaignScore += Math.min(20, Math.max(0, (time.spikeScore - 30) * 0.35));
    campaignScore += Math.min(15, Math.max(0, (time.shortConcentrationScore - 25) * 0.3));
    campaignScore += Math.min(20, Math.max(0, (time.lowStarConcentrationScore - 20) * 0.35));
  }

  campaignScore = Math.max(0, Math.min(100, Math.round(campaignScore)));
  const campaignLevel = campaignScore >= 70 ? "強め" : campaignScore >= 45 ? "中" : "弱め";

  const campaignReasons: string[] = [];
  if (knownStars >= 6 && polarity >= 0.65) campaignReasons.push(`極端評価(1★/5★)が多い：${Math.round(polarity * 100)}%（星情報あり ${knownStars}件）`);
  if (emoRate >= 0.15) campaignReasons.push(`感情語が多い：${Math.round(emoRate * 100)}%`);
  if (shortRate >= 0.35) campaignReasons.push(`短文が多い：${Math.round(shortRate * 100)}%`);
  if (simPairs >= 2) campaignReasons.push(`類似文が複数：${simPairs}ペア`);

  if (time.enabled) {
    campaignReasons.push(`直近7日比率：${Math.round(time.ratio7 * 100)}%（投稿日あり ${time.totalWithDate}件）`);
    if (time.spikeScore >= 50) campaignReasons.push(`投稿が急増：${time.spikeScore}/100（直近7日が突出）`);
    if (time.lowStarConcentrationScore >= 45 && time.topBurstDay) {
      campaignReasons.push(`低評価が集中：${time.topBurstDay.date}（低評価 ${time.topBurstDay.lowStarCount}/${time.topBurstDay.count}）`);
    }
  }
  if (campaignReasons.length === 0) campaignReasons.push("目立つ偏り/テンプレ傾向は強くありません（入力範囲内）");

  const campaign = {
    score: campaignScore,
    level: campaignLevel,
    reasons: campaignReasons.slice(0, 6),
    details: {
      "口コミ件数": N,
      "星情報あり": knownStars,
      "極端評価率(1★+5★/星情報あり)": `${Math.round(polarity * 100)}%`,
      "短文率(<15字)": `${Math.round(shortRate * 100)}%`,
      "感情語率": `${Math.round(emoRate * 100)}%`,
      "類似ペア(>0.9)": simPairs,
      ...(time.enabled
        ? {
            "時系列_投稿日あり": time.totalWithDate,
            "時系列_直近7日": time.window7,
            "時系列_直近30日": time.window30,
            "時系列_急増スコア": `${time.spikeScore}/100`,
            "時系列_短文集中スコア": `${time.shortConcentrationScore}/100`,
            "時系列_低評価集中スコア": `${time.lowStarConcentrationScore}/100`,
          }
        : {}),
    },
    time,
  };

  return {
    score,
    verdict: verdictFromScore(score),
    metrics: {
      "口コミ件数": N,
      "短文率(<15字)": `${Math.round((short / Math.max(N, 1)) * 100)}%`,
      "極短率(<8字)": `${Math.round((veryShort / Math.max(N, 1)) * 100)}%`,
      "感情語率": `${Math.round((emo / Math.max(N, 1)) * 100)}%`,
      "類似ペア(>0.9)": simPairs,
      "時系列enabled": time.enabled,
    },
    stars_breakdown,
    samples: pickSamplesForUI(reviews),
    campaign,
  };
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const text = typeof body?.text === "string" ? body.text : "";
  const incomingReviews = normalizeIncomingReviews(body?.reviews);

  if (!text.trim() && incomingReviews.length === 0) {
    return NextResponse.json({ error: "text is empty" }, { status: 400 });
  }

  const result = analyze(text, incomingReviews.length ? incomingReviews : undefined);
  return NextResponse.json(result);
}
