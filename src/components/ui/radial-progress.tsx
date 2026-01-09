import * as React from "react";
import { cn } from "@/lib/utils";

type Props = {
  value: number;        // 0-100
  size?: number;        // px
  strokeWidth?: number; // px
  label?: string;
  subLabel?: string;
  className?: string;
};

function strokeClassFor(v: number) {
  if (v >= 80) return "stroke-emerald-500";
  if (v >= 60) return "stroke-amber-500";
  return "stroke-red-500";
}

export function RadialProgress({
  value,
  size = 160,
  strokeWidth = 14,
  label,
  subLabel,
  className
}: Props) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const dash = (v / 100) * c;

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="block">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="hsl(var(--muted))"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            className={strokeClassFor(v)}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${c - dash}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>

        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-4xl font-bold leading-none">{Math.round(v)}</div>
            <div className="text-sm text-muted-foreground">/ 100</div>
          </div>
        </div>
      </div>

      <div className="space-y-1">
        {label && <div className="text-lg font-semibold">{label}</div>}
        {subLabel && <div className="text-sm text-muted-foreground">{subLabel}</div>}
      </div>
    </div>
  );
}
