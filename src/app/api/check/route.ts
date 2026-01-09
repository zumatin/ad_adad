import { NextRequest, NextResponse } from "next/server";
import { SequenceMatcher } from "./seq";

const EMOTION_WORDS = ["最悪","ひどい","二度と","クソ","最高","神","詐欺","ぼったくり","ありえない","やばい","ヤバい"];

// 例: 【5つ星】(2か月前) 〜 のような先頭から星を拾う
function parseStars(line: string): number | null {
  // 日本語: 5つ星 / 5 つ星 / ★★★★★
  const m1 = line.match(/【\s*([1-5])\s*つ星\s*】/);
  if (m1) return Number(m1[1]);

  const m2 = line.match(/([1-5])\s*つ星/);
  if (m2 && line.indexOf("つ星") < 10) return Number(m2[1]);

  const stars = (line.match(/★/g) || []).length;
  if (stars >= 1 && stars <= 5 && line.indexOf("★") < 10) return stars;

  // 英語: 5 stars
  const m3 = line.match(/([1-5])\s*stars?/i);
  if (m3 && line.toLowerCase().indexOf("star") < 12) return Number(m3[1]);

  return null;
}

function normalize(s: string) {
  return s.trim().replace(/\s+/g, " ");
}

type Review = { text: string; stars: number | null };

function splitReviews(raw: string): Review[] {
  raw = raw.trim();
  if (!raw) return [];

  let parts = raw
    .split(/\n\s*\n/)
    .map(normalize)
    .filter(Boolean);

  if (parts.length <= 2) {
    const lines = raw.split("\n").map(normalize).filter(Boolean);
    if (lines.length >= 3) parts = lines;
  }

  const seen = new Set<string>();
  const uniq: Review[] = [];
  for (const p of parts) {
    if (!seen.has(p)) {
      seen.add(p);
      const stars = parseStars(p);
      uniq.push({ text: p, stars });
    }
  }
  return uniq;
}

function ratio(a: number, b: number) {
  return b === 0 ? 0 : a / b;
}

function verdictFromScore(s: number) {
  return s >= 80 ? "比較的安定" : s >= 60 ? "やや注意" : "慎重に判断";
}

function pickSamples(reviews: Review[]) {
  const byStar = new Map<number, Review[]>();
  for (const r of reviews) {
    if (r.stars == null) continue;
    const arr = byStar.get(r.stars) ?? [];
    arr.push(r);
    byStar.set(r.stars, arr);
  }

  const take = (starsList: number[], k: number) => {
    for (const st of starsList) {
      const arr = byStar.get(st);
      if (arr && arr.length) {
        return arr.slice(0, k);
      }
    }
    return [];
  };

  const high = take([5, 4], 2);
  const low = take([1, 2], 2);

  return { high, low };
}

function score(raw: string) {
  const reviews = splitReviews(raw);
  const N = reviews.length;
  const texts = reviews.map(r => r.text);

  if (N === 0) {
    return {
      score: 0,
      verdict: "入力なし",
      metrics: { "口コミ件数": 0 },
      stars_breakdown: { 1:0,2:0,3:0,4:0,5:0,unknown:0 },
      samples: { high: [], low: [] }
    };
  }

  let s = 100;

  const lengths = texts.map((r) => r.length);
  const shortCnt = lengths.filter((l) => l < 15).length;
  const veryShortCnt = lengths.filter((l) => l < 8).length;

  const shortRate = ratio(shortCnt, N);
  const veryShortRate = ratio(veryShortCnt, N);

  const emoCnt = texts.filter((r) => EMOTION_WORDS.some((w) => r.includes(w))).length;
  const emoRate = ratio(emoCnt, N);

  const sample = texts.slice(0, Math.min(N, 10));
  let pairs = 0;
  let simHigh = 0;
  for (let i = 0; i < sample.length; i++) {
    for (let j = i + 1; j < sample.length; j++) {
      pairs++;
      const sim = SequenceMatcher.ratio(sample[i], sample[j]);
      if (sim >= 0.85) simHigh++;
    }
  }
  const similarRate = pairs === 0 ? 0 : simHigh / pairs;

  if (veryShortRate >= 0.30) s -= 18;
  else if (veryShortRate >= 0.20) s -= 12;

  if (shortRate >= 0.45) s -= 15;
  else if (shortRate >= 0.30) s -= 10;

  if (emoRate >= 0.35) s -= 15;
  else if (emoRate >= 0.20) s -= 8;

  s = Math.max(0, Math.min(100, s));

  const verdict = verdictFromScore(s);

  // 星内訳
  const breakdown: Record<string, number> = { 1:0,2:0,3:0,4:0,5:0,unknown:0 };
  for (const r of reviews) {
    if (r.stars == null) breakdown.unknown++;
    else breakdown[String(r.stars)]++;
  }

  const samples = pickSamples(reviews);

  return {
    score: s,
    verdict,
    metrics: {
      "口コミ件数": N,
      "短文率(<15字)": `${Math.round(shortRate * 100)}%`,
      "極短率(<8字)": `${Math.round(veryShortRate * 100)}%`,
      "感情語率": `${Math.round(emoRate * 100)}%`,
      "類似口コミ率(>=0.85)": `${Math.round(similarRate * 100)}%`
    },
    stars_breakdown: breakdown,
    samples
  };
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const text = typeof body?.text === "string" ? body.text : "";
  const result = score(text);
  return NextResponse.json(result);
}
