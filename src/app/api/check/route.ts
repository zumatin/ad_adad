﻿import { NextRequest, NextResponse } from "next/server";
import { SequenceMatcher } from "./seq";

type Review = { text: string; stars: number | null };

const EMOTION_WORDS = [
  "最悪",
  "ひどい",
  "二度と",
  "クソ",
  "最高",
  "神",
  "詐欺",
  "ぼったくり",
  "ありえない",
  "やばい",
  "ヤバい",
];

function verdictFromScore(s: number) {
  return s >= 80 ? "比較的安定" : s >= 60 ? "やや注意" : "慎重に判断";
}

/**
 * 1行から星と本文を抜き出す
 * - 拡張の形式: 【5つ星】 本文
 * - ほかの形式: 5つ星 / ★★★★☆ などもある程度拾う
 */
function parseStarsAndRest(line: string): { stars: number | null; rest: string } {
  const raw = (line ?? "").trim();
  if (!raw) return { stars: null, rest: "" };

  // 1) 【5つ星】 本文
  const mBox = raw.match(/^【\s*([1-5])\s*つ星\s*】\s*(.*)$/);
  if (mBox) return { stars: Number(mBox[1]), rest: (mBox[2] ?? "").trim() };

  // 2) 5つ星 本文（先頭付近）
  const mTs = raw.match(/^([1-5])\s*つ星[:：]?\s*(.*)$/);
  if (mTs) return { stars: Number(mTs[1]), rest: (mTs[2] ?? "").trim() };

  // 3) ★★★★☆ 本文（★の数を数える / 先頭付近）
  const head = raw.slice(0, 12);
  const stars = (head.match(/★/g) || []).length;
  if (stars >= 1 && stars <= 5) {
    // 先頭の★群を取り除く
    const rest = raw.replace(/^[★☆\s]+/, "").trim();
    return { stars, rest };
  }

  return { stars: null, rest: raw };
}

/**
 * 口コミの分割
 * - joinedText は「レビュー1\n\nレビュー2\n\n...」なので
 * - 空行区切りで block 化するのが最も堅牢
 */
function splitReviews(raw: string): Review[] {
  const text = (raw ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  // 空行区切り（\n\n）を基本に block 化
  const blocks = text.split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);

  const out: Review[] = [];
  for (const b of blocks) {
    // block の1行目に星が入っている想定（拡張の形式）
    const lines = b.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!lines.length) continue;

    // 先頭行から星＋本文を取り出し、残り行も本文に結合
    const first = parseStarsAndRest(lines[0]);
    const restLines = lines.slice(1).join("\n").trim();

    const body = [first.rest, restLines].filter(Boolean).join("\n").trim();
    if (body.length < 2) continue;

    out.push({ stars: first.stars, text: body });
  }

  // もし block で取れなかった時の保険：全文を1レビューとして返す
  if (out.length === 0 && text.length > 0) {
    return [{ stars: null, text }];
  }

  return out;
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

function analyze(raw: string) {
  const reviews = splitReviews(raw);
  const N = reviews.length;
  const texts = reviews.map((r) => r.text);

  const short = texts.filter((t) => t.length < 15).length;
  const veryShort = texts.filter((t) => t.length < 8).length;
  const emo = texts.filter((t) => EMOTION_WORDS.some((w) => t.includes(w))).length;

  // 類似ペア（重いので上限）
  let simPairs = 0;
  const LIMIT = Math.min(N, 80);
  for (let i = 0; i < LIMIT; i++) {
    for (let j = i + 1; j < LIMIT; j++) {
      const a = texts[i].slice(0, 1200);
      const b = texts[j].slice(0, 1200);
      const ratio = SequenceMatcher.ratio(a, b); // ✅ static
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

  // ------------------------------
  // 炎上/ステマ/キャンペーン兆候（テキスト傾向ベースの参考指標）
  // ※時系列データが無いので「増え方」ではなく「偏り/同質性/感情語」から推定
  // ------------------------------
  const knownStars = Math.max(0, N - (stars_breakdown.unknown ?? 0));
  const extreme = (stars_breakdown["5"] ?? 0) + (stars_breakdown["1"] ?? 0);
  const polarity = knownStars ? extreme / knownStars : 0; // 0..1
  const emoRate = N ? emo / N : 0;
  const shortRate = N ? short / N : 0;

  const basePairs = LIMIT >= 2 ? (LIMIT * (LIMIT - 1)) / 2 : 0;
  const simDensity = basePairs ? simPairs / basePairs : 0; // 0..1（サンプル内）

  // score: 0(兆候弱い)〜100(兆候強い)
  let campaignScore = 0;
  if (N >= 8) {
    // 極端評価（1★/5★）が多い
    campaignScore += Math.min(45, Math.max(0, (polarity - 0.45) * 100));
    // 感情語が多い
    campaignScore += Math.min(25, Math.max(0, (emoRate - 0.08) * 250));
    // 短文が多い（キャンペーン投稿に寄りやすい）
    campaignScore += Math.min(20, Math.max(0, (shortRate - 0.25) * 120));
    // 似た文章が多い（テンプレ投稿に寄りやすい）
    campaignScore += Math.min(25, Math.max(0, (simDensity - 0.02) * 600));
  } else if (N > 0) {
    // 件数が少ない時は過剰反応しない
    campaignScore += Math.min(25, polarity * 25);
    campaignScore += Math.min(15, emoRate * 75);
    campaignScore += Math.min(10, shortRate * 30);
    campaignScore += Math.min(15, simDensity * 80);
  }
  campaignScore = Math.max(0, Math.min(100, Math.round(campaignScore)));

  const campaignLevel = campaignScore >= 70 ? "強め" : campaignScore >= 45 ? "中" : "弱め";

  const campaignReasons: string[] = [];
  if (knownStars >= 6 && polarity >= 0.65) {
    campaignReasons.push(`極端評価(1★/5★)が多い：${Math.round(polarity * 100)}%（星情報あり ${knownStars}件）`);
  }
  if (emoRate >= 0.15) {
    campaignReasons.push(`感情語が多い：${Math.round(emoRate * 100)}%`);
  }
  if (shortRate >= 0.35) {
    campaignReasons.push(`短文が多い：${Math.round(shortRate * 100)}%`);
  }
  if (simPairs >= 2) {
    campaignReasons.push(`類似文が複数：${simPairs}ペア`);
  }
  if (campaignReasons.length === 0) {
    campaignReasons.push("目立つ偏り/テンプレ傾向は強くありません（入力範囲内）");
  }

  const campaign = {
    score: campaignScore,
    level: campaignLevel,
    reasons: campaignReasons.slice(0, 4),
    details: {
      "口コミ件数": N,
      "星情報あり": knownStars,
      "極端評価率(1★+5★/星情報あり)": `${Math.round(polarity * 100)}%`,
      "短文率(<15字)": `${Math.round(shortRate * 100)}%`,
      "感情語率": `${Math.round(emoRate * 100)}%`,
      "類似ペア(>0.9)": simPairs,
    },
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
    },
    stars_breakdown,
    samples: pickSamplesForUI(reviews),
    campaign,
  };
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const text = typeof body?.text === "string" ? body.text : "";

  if (!text.trim()) {
    return NextResponse.json({ error: "text is empty" }, { status: 400 });
  }

  const result = analyze(text);
  return NextResponse.json(result);
}
