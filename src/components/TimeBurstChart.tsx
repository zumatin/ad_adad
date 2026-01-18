"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type StarCounts = { 1: number; 2: number; 3: number; 4: number; 5: number; unknown: number };

export type Point = {
  date: string; // YYYY-MM-DD
  count: number;
  shortCount: number;
  lowStarCount: number; // ★1-2
  stars: StarCounts;
};

type ViewMode = "peaks" | "last28";

function toDate(s: string) {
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
  const stars = sumStars(base.stars, x.stars);
  return {
    date: base.date,
    count: base.count + x.count,
    shortCount: base.shortCount + x.shortCount,
    lowStarCount: base.lowStarCount + x.lowStarCount,
    stars,
  };
}

/**
 * 全体ヒストグラム：期間が長いほど「週」「月」に寄せる
 */
function bucketKey(dateISO: string, gran: "day" | "week" | "month") {
  const d = toDate(dateISO);
  if (gran === "day") return dateISO;

  if (gran === "month") {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }

  // week（Mon始まりに寄せる）
  const dow = (d.getDay() + 6) % 7; // Mon=0
  const monday = new Date(d);
  monday.setDate(d.getDate() - dow);
  return ymd(monday);
}

function granularityForSpan(days: number): "day" | "week" | "month" {
  if (days <= 60) return "day";
  if (days <= 240) return "week";
  return "month";
}

function labelForBucket(key: string, gran: "day" | "week" | "month") {
  if (gran === "day") return fmtMD(key);
  if (gran === "month") {
    const m = key.match(/^(\d{4})-(\d{2})$/);
    if (!m) return key;
    return `${Number(m[2])}月`;
  }
  return `週 ${fmtMD(key)}`; // week: key is Monday YYYY-MM-DD
}

function badgeVariantForSpike(spikeScore?: number): "default" | "secondary" | "destructive" {
  const s = typeof spikeScore === "number" ? spikeScore : 0;
  if (s >= 70) return "destructive";
  if (s >= 45) return "secondary";
  return "default";
}

function spikeLabel(spikeScore?: number) {
  const s = typeof spikeScore === "number" ? spikeScore : 0;

  // 表示の“演出”
  const fire = s >= 80 ? "🔥🔥" : s >= 65 ? "🔥" : "";
  const head = s >= 45 ? "急増" : "安定";

  return `${fire ? fire + " " : ""}${head}: ${s}/100`;
}

function spikeTitle(spikeScore?: number) {
  const s = typeof spikeScore === "number" ? spikeScore : 0;
  if (s >= 80) return "かなり急増（直近7日が過去平均より大きく突出）";
  if (s >= 65) return "急増傾向（直近7日が過去平均より目立って増加）";
  if (s >= 45) return "やや増加（直近7日が過去平均より増え気味）";
  return "安定（直近7日が過去平均と同程度）";
}

const STAR_SEGMENTS: Array<{ k: keyof StarCounts; label: string; className: string }> = [
  { k: 5, label: "★5", className: "bg-emerald-500/85" },
  { k: 4, label: "★4", className: "bg-emerald-400/75" },
  { k: 3, label: "★3", className: "bg-slate-400/70" },
  { k: 2, label: "★2", className: "bg-amber-500/80" },
  { k: 1, label: "★1", className: "bg-red-500/85" },
  { k: "unknown", label: "不明", className: "bg-slate-300/70" },
];

export default function TimeBurstChart({
  title,
  subtitle,
  data,
  defaultView = "peaks",
  topN = 10,
  spikeScore,
}: {
  title: string;
  subtitle?: string;
  data: Point[];
  defaultView?: ViewMode;
  topN?: number;
  spikeScore?: number; // ✅ 右上に表示
}) {
  const [view, setView] = useState<ViewMode>(defaultView);
  const [hover, setHover] = useState<{ x: number; y: number; p: Point; label: string } | null>(null);

  const computed = useMemo(() => {
    const sorted = [...(data || [])].sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length === 0) {
      return {
        series: [] as Array<{ key: string; label: string; p: Point }>,
        max: 1,
        meta: "",
        rangeAll: { start: "", end: "" },
        rangeLast28: { start: "", end: "" },
        sumSeries: 0,
        gran: "day" as "day" | "week" | "month",
        peaksCount: 0,
      };
    }

    const allStart = sorted[0].date;
    const allEnd = sorted[sorted.length - 1].date;

    const first = toDate(allStart);
    const last = toDate(allEnd);
    const spanDays = Math.max(1, Math.round((last.getTime() - first.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const gran = granularityForSpan(spanDays);

    // ✅ 直近28日は「今日」ではなく「データ最新日」を基準にする
    const anchor = new Date(last);
    const start28 = new Date(anchor);
    start28.setDate(start28.getDate() - 27);
    const last28Start = ymd(start28);
    const last28End = ymd(anchor);

    const dayMap = new Map<string, Point>();
    for (const p of sorted) dayMap.set(p.date, p);

    const last28Series: Array<{ key: string; label: string; p: Point }> = [];
    for (let i = 0; i < 28; i++) {
      const d = new Date(start28);
      d.setDate(start28.getDate() + i);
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
      .sort((a, b) => b.p.count - a.p.count)
      .slice(0, Math.max(3, topN))
      .map((x) => x.key);

    const peaksSeries = bucketArr.filter((x) => topKeys.includes(x.key));

    const series = view === "last28" ? last28Series : peaksSeries;

    const max = Math.max(1, ...series.map((x) => x.p.count));
    const sumSeries = series.reduce((a, x) => a + x.p.count, 0);

    // ✅ 「期間・合計件数」をモード別に明確表示
    const meta =
      view === "last28"
        ? `直近28日（${last28Start}〜${last28End}）／合計 ${sumSeries}件`
        : `全期間（${allStart}〜${allEnd}）／ピーク ${peaksSeries.length}区間（${gran === "day" ? "日" : gran === "week" ? "週" : "月"}集計）／合計 ${sumSeries}件`;

    return {
      series,
      max,
      meta,
      rangeAll: { start: allStart, end: allEnd },
      rangeLast28: { start: last28Start, end: last28End },
      sumSeries,
      gran,
      peaksCount: peaksSeries.length,
    };
  }, [data, view, topN]);

  if (!data || data.length === 0) return null;
  if (computed.series.length === 0) return null;

  const series = computed.series;

  return (
    <div className="rounded-2xl border bg-card/70 backdrop-blur p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="space-y-1">
          <div className="text-sm font-semibold">{title}</div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
          <div className="text-[11px] text-muted-foreground">{computed.meta}</div>
        </div>

        <div className="flex items-center gap-2">
          {/* ✅ 急増バッジ（右上） */}
          {typeof spikeScore === "number" && (
            <Badge
              variant={badgeVariantForSpike(spikeScore)}
              title={spikeTitle(spikeScore)}
              className="gap-1"
            >
              {spikeLabel(spikeScore)}
            </Badge>
          )}

          <Button size="sm" variant={view === "peaks" ? "default" : "outline"} onClick={() => setView("peaks")}>
            全体ピーク
          </Button>
          <Button size="sm" variant={view === "last28" ? "default" : "outline"} onClick={() => setView("last28")}>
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
              const total = p.count;
              const hTotal = Math.max(2, Math.round((total / computed.max) * 100));

              // 積み上げ順：unknown → 1 → 2 → 3 → 4 → 5（良い評価が上）
              const order: Array<keyof StarCounts> = ["unknown", 1, 2, 3, 4, 5];

              let bottom = 0;
              const segs = order
                .map((k) => {
                  const v = p.stars?.[k] ?? 0;
                  if (!total || v <= 0) return null;
                  const hh = Math.max(1, Math.round((v / total) * hTotal));
                  const seg = { k, v, hh, bottom };
                  bottom += hh;
                  return seg;
                })
                .filter(Boolean) as Array<{ k: keyof StarCounts; v: number; hh: number; bottom: number }>;

              return (
                <div
                  key={`${key}-${i}`}
                  className="flex-1 min-w-[6px] relative h-full self-stretch"
                  onMouseEnter={(e) => {
                    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                    setHover({ x: rect.left + rect.width / 2, y: rect.top, p, label });
                  }}
                  onMouseLeave={() => setHover(null)}
                >
                  {/* 外枠（ゼロでも当たり判定） */}
                  <div className="absolute bottom-0 left-0 right-0 rounded-md bg-transparent" style={{ height: `${Math.max(2, hTotal)}%` }} />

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
                </div>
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
            className="fixed z-50 rounded-xl border bg-background/95 backdrop-blur px-3 py-2 text-xs shadow-lg"
            style={{ left: hover.x + 10, top: hover.y - 10 }}
          >
            <div className="font-medium">
              {hover.label} <span className="text-muted-foreground">({hover.p.date})</span>
            </div>

            <div className="mt-1 flex items-center gap-2 flex-wrap">
              <Badge variant="secondary">合計 {hover.p.count}件</Badge>
              <Badge variant="outline">★1-2 {hover.p.lowStarCount}件</Badge>
              <Badge variant="outline">短文 {hover.p.shortCount}件</Badge>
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

      <div className="mt-3 text-xs text-muted-foreground">
        ※ 「全体ピーク」は全期間を日/週/月に自動集計して多い区間のみ表示。「直近28日」はデータの最新日を基準に28日間の推移を表示します。
      </div>
    </div>
  );
}
