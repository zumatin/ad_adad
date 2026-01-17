"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** ★別（新形式） */
type StarCounts = { s1: number; s2: number; s3: number; s4: number; s5: number; unknown: number };

/** 旧形式にも対応するため optional を多めにする */
export type Point = {
  date: string; // "YYYY-MM-DD"
  count: number;
  shortCount?: number;
  lowStarCount?: number;
  stars?: StarCounts; // 無ければ旧形式
};

type Bucket = {
  key: string;
  label: string;
  startISO: string;
  endISO: string;
  count: number;
  stars?: StarCounts; // optional
};

function fmtShort(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${Number(m[2])}/${Number(m[3])}`;
}

function toDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, dd] = iso.split("-").map((x) => Number(x));
    return new Date(y, m - 1, dd);
  }
  return d;
}

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function daysBetween(aISO: string, bISO: string) {
  const a = toDate(aISO);
  const b = toDate(bISO);
  const ms = b.getTime() - a.getTime();
  return Math.max(0, Math.round(ms / (1000 * 60 * 60 * 24)));
}

function pickBucketSize(totalDays: number) {
  if (totalDays <= 140) return { kind: "day" as const, size: 1 };
  if (totalDays <= 700) return { kind: "week" as const, size: 7 };
  return { kind: "month" as const, size: 30 };
}

function emptyStars(): StarCounts {
  return { s1: 0, s2: 0, s3: 0, s4: 0, s5: 0, unknown: 0 };
}

function addStars(a: StarCounts, b?: StarCounts) {
  const x = b || emptyStars();
  a.s1 += x.s1;
  a.s2 += x.s2;
  a.s3 += x.s3;
  a.s4 += x.s4;
  a.s5 += x.s5;
  a.unknown += x.unknown;
}

function hasStars(p: Point) {
  const s = p.stars;
  if (!s) return false;
  return (s.s1 + s.s2 + s.s3 + s.s4 + s.s5 + s.unknown) > 0;
}

function buildBuckets(daily: Point[]) {
  if (!daily.length) return { buckets: [] as Bucket[], kind: "day" as const, hasAnyStars: false };

  const sorted = [...daily].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0].date;
  const last = sorted[sorted.length - 1].date;
  const totalDays = daysBetween(first, last) + 1;
  const { kind, size } = pickBucketSize(totalDays);

  const start = toDate(first);
  const end = toDate(last);

  const map = new Map<string, Bucket>();
  let hasAnyStars = false;

  for (const p of sorted) {
    if (hasStars(p)) hasAnyStars = true;

    const dt = toDate(p.date);
    const offset = Math.floor((dt.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const b0 = Math.floor(offset / size) * size;
    const bucketStart = addDays(start, b0);
    const bucketEnd = addDays(bucketStart, size - 1);
    const key = ymd(bucketStart);

    const cur =
      map.get(key) ||
      {
        key,
        label: kind === "day" ? fmtShort(key) : kind === "week" ? `${fmtShort(key)}〜` : key.slice(0, 7),
        startISO: ymd(bucketStart),
        endISO: ymd(bucketEnd > end ? end : bucketEnd),
        count: 0,
        stars: undefined as StarCounts | undefined,
      };

    cur.count += p.count;

    // ★集計（新形式だけ）
    if (p.stars) {
      if (!cur.stars) cur.stars = emptyStars();
      addStars(cur.stars, p.stars);
    }

    map.set(key, cur);
  }

  const buckets = Array.from(map.values()).sort((a, b) => a.startISO.localeCompare(b.startISO));
  return { buckets, kind, hasAnyStars };
}

function pickPeakBuckets(buckets: Bucket[], topN: number) {
  if (buckets.length <= topN) return buckets;
  const ranked = [...buckets].map((b, idx) => ({ b, idx })).sort((x, y) => y.b.count - x.b.count);

  const pickedIdx = new Set<number>();
  for (const x of ranked.slice(0, topN)) {
    pickedIdx.add(x.idx);
    if (x.idx - 1 >= 0) pickedIdx.add(x.idx - 1);
    if (x.idx + 1 < buckets.length) pickedIdx.add(x.idx + 1);
  }
  return buckets.filter((_, i) => pickedIdx.has(i));
}

function clampMinPx(h: number, hasValue: boolean) {
  if (!hasValue) return 0;
  return Math.max(1, Math.round(h));
}

export default function TimeBurstChart({
  title,
  subtitle,
  data,
  defaultView = "peaks",
  topN = 18,
}: {
  title: string;
  subtitle?: string;
  data: Point[];
  defaultView?: "last28" | "peaks";
  topN?: number;
}) {
  const [hover, setHover] = useState<{ x: number; y: number; b: Bucket } | null>(null);
  const [view, setView] = useState<"last28" | "peaks">(defaultView);

  const derived = useMemo(() => {
    const dailySorted = [...(data || [])].sort((a, b) => a.date.localeCompare(b.date));
    const last28 = dailySorted.slice(Math.max(0, dailySorted.length - 28));

    const all = buildBuckets(dailySorted);
    const peaks = pickPeakBuckets(all.buckets, topN);

    const last28Buckets = buildBuckets(last28).buckets;
    const maxAll = Math.max(1, ...peaks.map((b) => b.count));
    const max28 = Math.max(1, ...last28Buckets.map((b) => b.count));

    const rangeLabel =
      dailySorted.length >= 2
        ? `${dailySorted[0].date} 〜 ${dailySorted[dailySorted.length - 1].date}`
        : dailySorted[0]?.date || "";

    return {
      peaks,
      last28Buckets,
      maxAll,
      max28,
      kind: all.kind,
      rangeLabel,
      hasAnyStars: all.hasAnyStars, // 旧形式なら false
    };
  }, [data, topN]);

  if (!data || data.length === 0) return null;

  const buckets = view === "last28" ? derived.last28Buckets : derived.peaks;
  const max = view === "last28" ? derived.max28 : derived.maxAll;

  const BAR_AREA_PX = 112;

  // ★の色（好きに変えてOK）
  const SEG = [
    { key: "s1", label: "★1", className: "bg-rose-500/80" },
    { key: "s2", label: "★2", className: "bg-orange-500/80" },
    { key: "s3", label: "★3", className: "bg-amber-400/85" },
    { key: "s4", label: "★4", className: "bg-lime-500/70" },
    { key: "s5", label: "★5", className: "bg-emerald-500/75" },
    { key: "unknown", label: "不明", className: "bg-slate-400/70" },
  ] as const;

  return (
    <div className="rounded-2xl border bg-card/70 backdrop-blur p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-semibold">{title}</div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge variant="secondary">全期間: {derived.rangeLabel || "-"}</Badge>
            {view === "peaks" && (
              <Badge variant="secondary">
                集計: {derived.kind === "day" ? "日" : derived.kind === "week" ? "週" : "月"} / 上位{topN}ピーク中心
              </Badge>
            )}
            {view === "last28" && <Badge variant="secondary">直近28日</Badge>}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* ★情報が無い場合（旧形式）でもUIが破綻しないように */}
          <div className="hidden sm:flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mr-2">
            {derived.hasAnyStars ? (
              SEG.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${s.className}`} />
                  {s.label}
                </span>
              ))
            ) : (
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-primary/90" />
                件数
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant={view === "peaks" ? "default" : "outline"} onClick={() => setView("peaks")}>
              全期間ピーク
            </Button>
            <Button type="button" size="sm" variant={view === "last28" ? "default" : "outline"} onClick={() => setView("last28")}>
              直近28日
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-4 relative">
        <div className="rounded-xl bg-muted/40 p-3">
          <div className="flex items-end gap-1" style={{ height: BAR_AREA_PX }}>
            {buckets.map((b, i) => {
              const barPx = (b.count / max) * BAR_AREA_PX;
              const target = Math.max(1, Math.round(barPx));

              // ★情報がある → スタック
              const stars = b.stars;
              if (stars) {
                const parts: Record<string, number> = {
                  s1: stars.s1,
                  s2: stars.s2,
                  s3: stars.s3,
                  s4: stars.s4,
                  s5: stars.s5,
                  unknown: stars.unknown,
                };

                const heights: Record<string, number> = {};
                for (const k of Object.keys(parts)) {
                  const v = parts[k];
                  const h = b.count ? (v / b.count) * barPx : 0;
                  heights[k] = clampMinPx(h, v > 0);
                }

                const sumH = Object.values(heights).reduce((a, c) => a + c, 0);
                const delta = target - sumH;
                heights.unknown = Math.max(0, (heights.unknown || 0) + delta);

                return (
                  <div
                    key={`${b.key}-${i}`}
                    className="flex-1 min-w-[6px] relative h-full"
                    onMouseEnter={(e) => {
                      const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                      setHover({ x: rect.left + rect.width / 2, y: rect.top, b });
                    }}
                    onMouseLeave={() => setHover(null)}
                  >
                    <div className="absolute bottom-0 left-0 right-0 flex flex-col-reverse rounded-full overflow-hidden shadow-[0_8px_20px_rgba(0,0,0,0.06)]">
                      {SEG.map((s) => {
                        const h = heights[s.key] ?? 0;
                        if (!h) return null;
                        return <div key={s.key} className={s.className} style={{ height: h }} />;
                      })}
                    </div>
                  </div>
                );
              }

              // ★情報がない（旧形式）→ 単色バー（とにかく見える）
              const monoH = target;

              return (
                <div
                  key={`${b.key}-${i}`}
                  className="flex-1 min-w-[6px] relative h-full"
                  onMouseEnter={(e) => {
                    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                    setHover({ x: rect.left + rect.width / 2, y: rect.top, b });
                  }}
                  onMouseLeave={() => setHover(null)}
                >
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-full bg-primary/90 shadow-[0_8px_20px_rgba(0,0,0,0.06)]"
                    style={{ height: monoH }}
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
            {buckets.map((b, i) => (
              <div key={b.key} className="flex-1 text-center">
                {buckets.length <= 14 || i % Math.ceil(buckets.length / 10) === 0
                  ? derived.kind === "month"
                    ? b.label
                    : fmtShort(b.startISO)
                  : ""}
              </div>
            ))}
          </div>
        </div>

        {hover && (
          <div
            className="fixed z-50 rounded-xl border bg-background/95 backdrop-blur px-3 py-2 text-xs shadow-lg"
            style={{ left: hover.x + 10, top: hover.y - 10 }}
          >
            <div className="font-medium">
              {hover.b.startISO}
              {hover.b.endISO && hover.b.endISO !== hover.b.startISO ? ` 〜 ${hover.b.endISO}` : ""}
            </div>
            <div className="mt-1 text-muted-foreground">
              総件数：<span className="text-foreground font-semibold">{hover.b.count}</span>
            </div>

            {hover.b.stars ? (
              <div className="mt-1 grid grid-cols-3 gap-x-3 gap-y-1 text-muted-foreground">
                <div>★5: <span className="text-foreground font-semibold">{hover.b.stars.s5}</span></div>
                <div>★4: <span className="text-foreground font-semibold">{hover.b.stars.s4}</span></div>
                <div>★3: <span className="text-foreground font-semibold">{hover.b.stars.s3}</span></div>
                <div>★2: <span className="text-foreground font-semibold">{hover.b.stars.s2}</span></div>
                <div>★1: <span className="text-foreground font-semibold">{hover.b.stars.s1}</span></div>
                <div>不明: <span className="text-foreground font-semibold">{hover.b.stars.unknown}</span></div>
              </div>
            ) : (
              <div className="mt-1 text-muted-foreground">（★内訳は未取得：旧データ形式）</div>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 text-xs text-muted-foreground">
        ※ ★情報がある場合は積み上げ表示。無い場合は件数のみ表示（後方互換）。
      </div>
    </div>
  );
}
