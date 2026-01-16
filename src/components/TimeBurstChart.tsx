"use client";

import { useMemo, useState } from "react";

type Point = { date: string; count: number; shortCount: number };

function fmt(date: string) {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return date;
  return `${Number(m[2])}/${Number(m[3])}`;
}

export default function TimeBurstChart({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: Point[];
}) {
  const [hover, setHover] = useState<{ x: number; y: number; p: Point } | null>(null);

  const { max, lastN } = useMemo(() => {
    const lastN = data.slice(Math.max(0, data.length - 28)); // 直近28日表示
    const max = Math.max(1, ...lastN.map((d) => d.count));
    return { max, lastN };
  }, [data]);

  if (!data || data.length === 0) return null;

  return (
    <div className="rounded-2xl border bg-card/70 backdrop-blur p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-sm font-semibold">{title}</div>
          {subtitle && <div className="text-xs text-muted-foreground mt-1">{subtitle}</div>}
        </div>

        <div className="text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary" />
            件数
          </span>
          <span className="ml-4 inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary/35" />
            短文
          </span>
        </div>
      </div>

      <div className="mt-4 relative">
        <div className="rounded-xl bg-muted/40 p-3">
          <div className="flex items-end gap-1 h-28">
            {lastN.map((p, i) => {
              const h = Math.max(2, Math.round((p.count / max) * 100));
              const hs = p.count ? Math.round((p.shortCount / p.count) * h) : 0;

              return (
                <div
                  key={`${p.date}-${i}`}
                  className="flex-1 min-w-[6px] relative"
                  onMouseEnter={(e) => {
                    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                    setHover({ x: rect.left + rect.width / 2, y: rect.top, p });
                  }}
                  onMouseLeave={() => setHover(null)}
                >
                  {/* 外側バー（件数） */}
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-full shadow-[0_8px_20px_rgba(0,0,0,0.06)]"
                    style={{
                      height: `${h}%`,
                      background:
                        "linear-gradient(180deg, hsl(var(--primary)) 0%, color-mix(in oklch, hsl(var(--primary)) 70%, white) 100%)",
                      opacity: 0.95,
                    }}
                  />
                  {/* 内側バー（短文） */}
                  <div
                    className="absolute bottom-0 left-[18%] right-[18%] rounded-full"
                    style={{
                      height: `${hs}%`,
                      background:
                        "linear-gradient(180deg, color-mix(in oklch, hsl(var(--primary)) 35%, white) 0%, rgba(255,255,255,0.45) 100%)",
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* Xラベル：間引き */}
          <div className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
            {lastN.map((p, i) => (
              <div key={p.date} className="flex-1 text-center">
                {i % 7 === 0 ? fmt(p.date) : ""}
              </div>
            ))}
          </div>
        </div>

        {hover && (
          <div
            className="fixed z-50 rounded-xl border bg-background/95 backdrop-blur px-3 py-2 text-xs shadow-lg"
            style={{ left: hover.x + 10, top: hover.y - 10 }}
          >
            <div className="font-medium">{hover.p.date}</div>
            <div className="mt-1 text-muted-foreground">
              件数：<span className="text-foreground font-semibold">{hover.p.count}</span>
              <span className="ml-2">
                短文：<span className="text-foreground font-semibold">{hover.p.shortCount}</span>
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 text-xs text-muted-foreground">
        ※ 短文＝28文字以下。急増＋短文集中が重なると“キャンペーン/炎上由来”の可能性が上がります（参考）。
      </div>
    </div>
  );
}
