"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

type Props = {
  value: number; // 0-100
  label?: string; // "健全度スコア" など
  subLabel?: string; // "取得: 37件（入力テキスト）" など
  className?: string;
};

export function ScoreRing({ value, label, subLabel, className }: Props) {
  const clamped = Math.max(0, Math.min(100, value));
  const [v, setV] = useState(0);

  useEffect(() => {
    // ふわっと上がる
    const start = performance.now();
    const dur = 900;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setV(Math.round(eased * clamped));
      if (t < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }, [clamped]);

  const ringStyle = useMemo(() => {
    // グラデーション円：conic-gradient を2層で “ツヤ” を作る
    // 角度 = v * 3.6
    const deg = v * 3.6;
    return {
      background: `
        radial-gradient(closest-side, var(--card) 72%, transparent 73%),
        conic-gradient(
          from 220deg,
          color-mix(in oklch, var(--primary) 85%, white 15%) 0deg,
          var(--primary) ${deg}deg,
          color-mix(in oklch, var(--border) 75%, transparent) ${deg}deg,
          color-mix(in oklch, var(--border) 75%, transparent) 360deg
        )
      `,
    } as React.CSSProperties;
  }, [v]);

  return (
    <div className={cn("flex items-center gap-5", className)}>
      <div
        className={cn(
          "relative grid h-28 w-28 place-items-center rounded-full",
          "shadow-[0_10px_30px_-18px_rgba(0,0,0,0.35)]"
        )}
        style={ringStyle}
        aria-label={`score ${v}`}
      >
        {/* inner */}
        <div className="grid h-[74%] w-[74%] place-items-center rounded-full bg-card shadow-inner">
          <div className="text-center leading-none">
            <div className="text-2xl font-semibold tabular-nums">{v}</div>
            <div className="mt-1 text-[10px] text-muted-foreground">/ 100</div>
          </div>
        </div>

        {/* outer shine */}
        <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-white/30" />
      </div>

      <div className="min-w-0">
        {label && <div className="text-sm font-semibold">{label}</div>}
        {subLabel && (
          <div className="mt-1 text-xs text-muted-foreground">{subLabel}</div>
        )}
      </div>
    </div>
  );
}
