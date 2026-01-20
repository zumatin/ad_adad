"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type StarCounts = { 1: number; 2: number; 3: number; 4: number; 5: number; unknown: number };

/**
 * ✅ 内部で扱う正規化済みPoint（stars/lowStarCountが無い入力も受けられるように optional）
 */
export type Point = {
  date: string; // day: YYYY-MM-DD / week: YYYY-MM-DD(Mon) / month: YYYY-MM
  count: number;
  shortCount: number;
  lowStarCount?: number; // ★1-2（無い場合あり）
  stars?: StarCounts; // （無い場合あり）
};

type Review = { text: string; stars: number | null; dateISO?: string; dateText?: string };

type ViewMode = "peaks" | "last28";
type Gran = "day" | "week" | "month";

function toDate(s: string) {
  // YYYY-MM-DD 前提
  const [y, m, d] = s.split("-").map((v) => Number(v));
  return new Date(y, (m || 1) - 1, d || 1);
}

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function fmtMD(date: string) {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return date;
  return `${Number(m[2])}/${Number(m[3])}`;
}

function emptyStars(): StarCounts {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, unknown: 0 };
}

function sumStars(a: StarCounts, b: StarCounts): StarCounts {
  return {
    1: a[1] + b[1],
    2: a[2] + b[2],
    3: a[3] + b[3],
    4: a[4] + b[4],
    5: a[5] + b[5],
    unknown: a.unknown + b.unknown,
  };
}

function addPoint(base: Point, x: Point): Point {
  const stars = sumStars(base.stars ?? emptyStars(), x.stars ?? emptyStars());
  return {
    date: base.date,
    count: (base.count ?? 0) + (x.count ?? 0),
    shortCount: (base.shortCount ?? 0) + (x.shortCount ?? 0),
    lowStarCount: (base.lowStarCount ?? 0) + (x.lowStarCount ?? 0),
    stars,
  };
}

/**
 * 全体ヒストグラム：期間が長いほど「週」「月」に寄せる
 */
function bucketKey(dateISO: string, gran: Gran) {
  const d = toDate(dateISO);
  if (gran === "day") return dateISO;

  if (gran === "month") {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`; // YYYY-MM
  }

  // week（Mon始まり）
  const dow = (d.getDay() + 6) % 7; // Mon=0
  const monday = new Date(d);
  monday.setDate(d.getDate() - dow);
  return ymd(monday); // YYYY-MM-DD (Mon)
}

function granularityForSpan(days: number): Gran {
  if (days <= 60) return "day";
  if (days <= 240) return "week";
  return "month";
}

function labelForBucket(key: string, gran: Gran) {
  if (gran === "day") return fmtMD(key);

  if (gran === "month") {
    const m = key.match(/^(\d{4})-(\d{2})$/);
    if (!m) return key;
    return `${m[1]}/${m[2]}`; // 年付き
  }

  // week: key is Monday YYYY-MM-DD
  const mm = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!mm) return `週 ${fmtMD(key)}`;
  return `${mm[1]}/${mm[2]}/${mm[3]}週`; // 年付き
}

function rangeForBucket(key: string, gran: Gran): { start: string; end: string } {
  if (gran === "day") return { start: key, end: key };

  if (gran === "month") {
    // key: YYYY-MM
    const m = key.match(/^(\d{4})-(\d{2})$/);
    if (!m) return { start: key, end: key };
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const start = new Date(y, mo - 1, 1);
    const end = new Date(y, mo, 0); // last day
    return { start: ymd(start), end: ymd(end) };
  }

  // week: key is Monday
  const start = toDate(key);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start: ymd(start), end: ymd(end) };
}

const STAR_SEGMENTS: Array<{ k: keyof StarCounts; label: string; className: string }> = [
  { k: 5, label: "★5", className: "bg-emerald-500/85" },
  { k: 4, label: "★4", className: "bg-emerald-400/75" },
  { k: 3, label: "★3", className: "bg-slate-400/70" },
  { k: 2, label: "★2", className: "bg-amber-500/80" },
  { k: 1, label: "★1", className: "bg-red-500/85" },
  { k: "unknown", label: "不明", className: "bg-slate-300/70" },
];

function toneBadgeClass(stars: number | null) {
  if (stars === 5) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (stars === 4) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (stars === 3) return "bg-slate-50 text-slate-700 border-slate-200";
  if (stars === 2) return "bg-amber-50 text-amber-800 border-amber-200";
  if (stars === 1) return "bg-red-50 text-red-700 border-red-200";
  return "bg-slate-50 text-slate-700 border-slate-200";
}

/**
 * ✅ 口コミの日付を YYYY-MM-DD に正規化
 */
function normalizeReviewYMD(r: Review): string | null {
  const raw = (r.dateISO || r.dateText || "").trim();
  if (!raw) return null;

  // "YYYY-MM-DD"（ISOに時間が付いててもOK）
  const m1 = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m1) return `${m1[1]}-${m1[2]}-${m1[3]}`;

  // "YYYY/MM/DD"
  const m2 = raw.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (m2) {
    const mm = String(Number(m2[2])).padStart(2, "0");
    const dd = String(Number(m2[3])).padStart(2, "0");
    return `${m2[1]}-${mm}-${dd}`;
  }

  // Date() で解釈できるなら
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) return ymd(d);

  return null;
}

/**
 * ✅ 入力data（呼び出し側）: ts.daily が {date,count,shortCount} しか無くても受けられる型
 */
type InputPoint = {
  date: string;
  count: number;
  shortCount: number;
  lowStarCount?: number;
  stars?: Partial<StarCounts>;
};

export default function TimeBurstChart({
  title,
  subtitle,
  data,
  defaultView = "peaks",
  topN = 10,
  reviews,
  spikeScore,
}: {
  title: string;
  subtitle?: string;
  data: InputPoint[]; // ✅ ここが重要（Point[] ではなく InputPoint[]）
  defaultView?: ViewMode;
  topN?: number;
  reviews?: Review[];
  spikeScore?: number;
}) {
  const [view, setView] = useState<ViewMode>(defaultView);
  const [hover, setHover] = useState<{ x: number; y: number; p: Point; label: string } | null>(null);

  const [selected, setSelected] = useState<{
    key: string;
    label: string;
    gran: Gran;
    range: { start: string; end: string };
    point: Point;
  } | null>(null);

  const [starFilter, setStarFilter] = useState<"all" | "unknown" | 1 | 2 | 3 | 4 | 5>("all");

  const computed = useMemo(() => {
    // ✅ dataを「正規化済み Point」に変換（dateの崩れも救う）
    const normalized: Point[] = (data || [])
      .filter((x) => x && typeof x.date === "string")
      .map((x) => {
        // date を YYYY-MM-DD に寄せる（崩れてても可能な範囲で補正）
        let date = String(x.date);
        const ok = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!ok) {
          const dd = new Date(date);
          if (!Number.isNaN(dd.getTime())) date = ymd(dd);
        }

        const stars: StarCounts = x.stars ? { ...emptyStars(), ...x.stars } : emptyStars();
        const count = Number(x.count ?? 0) || 0;
        const shortCount = Number(x.shortCount ?? 0) || 0;
        const lowStarCount = Number(x.lowStarCount ?? 0) || 0;

        return { date, count, shortCount, lowStarCount, stars };
      });

    const sorted = [...normalized].sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length === 0) {
      return {
        series: [] as Array<{ key: string; label: string; p: Point }>,
        max: 1,
        meta: "",
        gran: "day" as Gran,
        spanDays: 0,
      };
    }

    const first = toDate(sorted[0].date);
    const last = toDate(sorted[sorted.length - 1].date);
    const spanDays = Math.max(1, Math.round((last.getTime() - first.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const gran = granularityForSpan(spanDays);

    // view=last28：直近28日を日付で作り直す（0件も埋める）
    const now = new Date();
    const start = new Date(now);
    start.setDate(start.getDate() - 27);

    const dayMap = new Map<string, Point>();
    for (const p of sorted) dayMap.set(p.date, p);

    const last28Series: Array<{ key: string; label: string; p: Point }> = [];
    for (let i = 0; i < 28; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = ymd(d);
      const found = dayMap.get(key);
      const p: Point =
        found ||
        ({
          date: key,
          count: 0,
          shortCount: 0,
          lowStarCount: 0,
          stars: emptyStars(),
        } as Point);
      last28Series.push({ key, label: fmtMD(key), p });
    }

    // view=peaks：全期間を bucket 集計 → 多い箇所(topN)だけ表示
    const bucket = new Map<string, Point>();
    for (const p of sorted) {
      const k = bucketKey(p.date, gran);
      const cur = bucket.get(k);
      if (!cur) bucket.set(k, { ...p, date: k });
      else bucket.set(k, addPoint(cur, { ...p, date: k }));
    }

    const bucketArr = Array.from(bucket.entries())
      .map(([k, p]) => ({ key: k, label: labelForBucket(k, gran), p }))
      .sort((a, b) => a.key.localeCompare(b.key));

    const topKeys = [...bucketArr]
      .sort((a, b) => (b.p.count ?? 0) - (a.p.count ?? 0))
      .slice(0, Math.max(3, topN))
      .map((x) => x.key);

    const peaksSeries = bucketArr.filter((x) => topKeys.includes(x.key));

    const series = view === "last28" ? last28Series : peaksSeries;

    const max = Math.max(1, ...series.map((x) => x.p.count ?? 0));
    const sum = series.reduce((a, x) => a + (x.p.count ?? 0), 0);

    let meta = "";
    if (view === "last28") {
      const startKey = last28Series[0]?.key;
      const endKey = last28Series[last28Series.length - 1]?.key;
      meta = `直近28日（${startKey}〜${endKey}） 合計 ${sum}件`;
    } else {
      meta = `全期間（${gran === "day" ? "日" : gran === "week" ? "週" : "月"}集計）ピーク ${peaksSeries.length}区間 / 合計 ${sum}件`;
    }

    return { series, max, meta, gran, spanDays };
  }, [data, view, topN]);

  const spike = typeof spikeScore === "number" ? Math.max(0, Math.min(100, Math.round(spikeScore))) : null;
  const spikeLabel =
    spike == null ? null : spike >= 75 ? `🔥 急増: ${spike}/100` : spike >= 50 ? `急増: ${spike}/100` : `急増: ${spike}/100`;
  const spikeVariant = spike == null ? "secondary" : spike >= 75 ? "destructive" : spike >= 50 ? "secondary" : "outline";

  const selectedReviews = useMemo(() => {
    if (!selected) return [];
    if (!Array.isArray(reviews) || reviews.length === 0) return [];

    const { start, end } = selected.range;

    const out = reviews
      .map((r) => ({ r, d: normalizeReviewYMD(r) }))
      .filter((x) => !!x.d && (x.d as string) >= start && (x.d as string) <= end)
      .map((x) => x.r);

    const filtered =
      starFilter === "all"
        ? out
        : starFilter === "unknown"
        ? out.filter((r) => r.stars == null)
        : out.filter((r) => r.stars === starFilter);

    filtered.sort((a, b) => (a.stars ?? 99) - (b.stars ?? 99));
    return filtered.slice(0, 80);
  }, [selected, reviews, starFilter]);

  if (!data || data.length === 0) return null;
  const series = computed.series;
  if (series.length === 0) return null;

  return (
    <div className="rounded-2xl border bg-card/70 backdrop-blur p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="space-y-1">
          <div className="text-sm font-semibold">{title}</div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
          <div className="text-[11px] text-muted-foreground">{computed.meta}</div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          {spikeLabel && (
            <Badge variant={spikeVariant as any} className="rounded-full">
              {spikeLabel}
            </Badge>
          )}
          <Button
            size="sm"
            variant={view === "peaks" ? "default" : "outline"}
            onClick={() => {
              setView("peaks");
              setSelected(null);
              setStarFilter("all");
            }}
          >
            全体ピーク
          </Button>
          <Button
            size="sm"
            variant={view === "last28" ? "default" : "outline"}
            onClick={() => {
              setView("last28");
              setSelected(null);
              setStarFilter("all");
            }}
          >
            直近28日
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
        {STAR_SEGMENTS.map((s) => (
          <span key={String(s.k)} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${s.className}`} />
            {s.label}
          </span>
        ))}
      </div>

      <div className="mt-4 relative">
        <div className="rounded-xl bg-muted/40 p-3">
          <div className="flex items-end gap-1 h-32">
            {series.map(({ key, label, p }, i) => {
              const total = p.count ?? 0;
              const hTotal = Math.max(2, Math.round((total / computed.max) * 100));

              const stars = p.stars ? { ...emptyStars(), ...p.stars } : emptyStars();
              const lowStarCount = Number(p.lowStarCount ?? 0) || 0;
              const shortCount = Number(p.shortCount ?? 0) || 0;

              const order: Array<keyof StarCounts> = ["unknown", 1, 2, 3, 4, 5];

              let bottom = 0;
              const segs = order
                .map((k) => {
                  const v = stars?.[k] ?? 0;
                  if (!total || v <= 0) return null;
                  const hh = Math.max(1, Math.round((v / total) * hTotal));
                  const seg = { k, v, hh, bottom };
                  bottom += hh;
                  return seg;
                })
                .filter(Boolean) as Array<{ k: keyof StarCounts; v: number; hh: number; bottom: number }>;

              const isSelected = selected?.key === key;

              return (
                <button
                  key={`${key}-${i}`}
                  type="button"
                  className={`flex-1 min-w-[6px] relative h-full self-stretch outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-md ${
                    isSelected ? "ring-2 ring-ring/30" : ""
                  }`}
                  onMouseEnter={(e) => {
                    const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
                    setHover({ x: rect.left + rect.width / 2, y: rect.top, p: { ...p, stars, lowStarCount, shortCount }, label });
                  }}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => {
                    const gran: Gran = view === "last28" ? "day" : computed.gran;
                    const range = rangeForBucket(key, gran);
                    setSelected({ key, label, gran, range, point: { ...p, stars, lowStarCount, shortCount } });
                    setStarFilter("all");
                  }}
                >
                  {/* 外枠（ゼロでも当たり判定） */}
                  <div className="absolute bottom-0 left-0 right-0 rounded-md bg-slate-200/40" style={{ height: `${Math.max(2, hTotal)}%` }} />

                  {/* 積み上げバー */}
                  {segs.map((s) => {
                    const meta = STAR_SEGMENTS.find((x) => x.k === s.k);
                    const cls = meta?.className ?? "bg-slate-300/70";
                    return (
                      <div
                        key={`${key}-${String(s.k)}`}
                        className={`absolute left-0 right-0 ${cls}`}
                        style={{
                          height: `${s.hh}%`,
                          bottom: `${s.bottom}%`,
                          borderTopLeftRadius: s.bottom + s.hh >= hTotal ? 8 : 2,
                          borderTopRightRadius: s.bottom + s.hh >= hTotal ? 8 : 2,
                          borderBottomLeftRadius: s.bottom === 0 ? 8 : 2,
                          borderBottomRightRadius: s.bottom === 0 ? 8 : 2,
                        }}
                      />
                    );
                  })}
                </button>
              );
            })}
          </div>

          {/* Xラベル（間引き） */}
          <div className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
            {series.map(({ key, label }, i) => (
              <div key={key} className="flex-1 text-center">
                {series.length <= 14 ? label : i % 3 === 0 ? label : ""}
              </div>
            ))}
          </div>
        </div>

        {hover && (
          <div
            className="fixed z-50 pointer-events-none rounded-xl border bg-background/95 backdrop-blur px-3 py-2 text-xs shadow-lg"
            style={{ left: hover.x + 10, top: hover.y - 10 }}
          >
            <div className="font-medium">
              {hover.label} <span className="text-muted-foreground">({hover.p.date})</span>
            </div>

            <div className="mt-1 flex items-center gap-2 flex-wrap">
              <Badge variant="secondary">合計 {hover.p.count ?? 0}件</Badge>
              <Badge variant="outline">★1-2 {hover.p.lowStarCount ?? 0}件</Badge>
              <Badge variant="outline">短文 {hover.p.shortCount ?? 0}件</Badge>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <div>
                ★5: <span className="text-foreground font-semibold">{hover.p.stars?.[5] ?? 0}</span>
              </div>
              <div>
                ★4: <span className="text-foreground font-semibold">{hover.p.stars?.[4] ?? 0}</span>
              </div>
              <div>
                ★3: <span className="text-foreground font-semibold">{hover.p.stars?.[3] ?? 0}</span>
              </div>
              <div>
                ★2: <span className="text-foreground font-semibold">{hover.p.stars?.[2] ?? 0}</span>
              </div>
              <div>
                ★1: <span className="text-foreground font-semibold">{hover.p.stars?.[1] ?? 0}</span>
              </div>
              <div>
                不明: <span className="text-foreground font-semibold">{hover.p.stars?.unknown ?? 0}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {selected && (
        <div className="mt-4 rounded-2xl border bg-background/60 backdrop-blur p-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <div className="text-sm font-semibold">選択中：{selected.label}</div>
              <div className="text-xs text-muted-foreground">
                期間：{selected.range.start} 〜 {selected.range.end}（{selected.point.count ?? 0}件）
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setSelected(null)}>
                閉じる
              </Button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant={starFilter === "all" ? "default" : "outline"} onClick={() => setStarFilter("all")}>
              ALL
            </Button>
            <Button size="sm" variant={starFilter === 5 ? "default" : "outline"} onClick={() => setStarFilter(5)}>
              ★5
            </Button>
            <Button size="sm" variant={starFilter === 4 ? "default" : "outline"} onClick={() => setStarFilter(4)}>
              ★4
            </Button>
            <Button size="sm" variant={starFilter === 3 ? "default" : "outline"} onClick={() => setStarFilter(3)}>
              ★3
            </Button>
            <Button size="sm" variant={starFilter === 2 ? "default" : "outline"} onClick={() => setStarFilter(2)}>
              ★2
            </Button>
            <Button size="sm" variant={starFilter === 1 ? "default" : "outline"} onClick={() => setStarFilter(1)}>
              ★1
            </Button>
            <Button
              size="sm"
              variant={starFilter === "unknown" ? "default" : "outline"}
              onClick={() => setStarFilter("unknown")}
            >
              不明
            </Button>
          </div>

          {!reviews || reviews.length === 0 ? (
            <div className="mt-4 text-sm text-muted-foreground">
              ※ 口コミ本文が渡されていないため表示できません（拡張取得データで実行すると表示できます）
            </div>
          ) : (selected.point.count ?? 0) === 0 ? (
            <div className="mt-4 text-sm text-muted-foreground">この期間は口コミがありません。</div>
          ) : selectedReviews.length === 0 ? (
            <div className="mt-4 text-sm text-muted-foreground">
              該当する口コミがありません（フィルタ条件を変えてみてください）。
              <br />
              <span className="text-xs">※ dateISO/dateText の形式が崩れている場合もあります（この版は大抵救えます）。</span>
            </div>
          ) : (
            <div className="mt-4 grid gap-3">
              {selectedReviews.map((r, idx) => (
                <div key={`rv-${selected.key}-${idx}`} className="rounded-xl border bg-card/50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`text-xs px-2 py-1 rounded-full border ${toneBadgeClass(r.stars)}`}>{r.stars ? `${r.stars}★` : "★不明"}</span>
                    <span className="text-xs text-muted-foreground">{normalizeReviewYMD(r) ?? r.dateISO ?? r.dateText ?? ""}</span>
                  </div>
                  <div className="text-sm leading-6 whitespace-pre-wrap break-words">{r.text}</div>
                </div>
              ))}
              {selectedReviews.length >= 80 && <div className="text-xs text-muted-foreground">※ 表示は最大80件までです。</div>}
            </div>
          )}
        </div>
      )}

      <div className="mt-3 text-xs text-muted-foreground">
        ※ 「全体ピーク」は全期間を日/週/月に自動集計し、件数が多い区間だけを表示します。「直近28日」はカレンダー日付で切り替えます。
      </div>
    </div>
  );
}
