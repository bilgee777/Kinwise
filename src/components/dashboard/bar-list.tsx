"use client";

import { useRef, useState, type ReactNode } from "react";
import { SINGLE } from "./chart-theme";
import { ChartTooltip, type TooltipState } from "./tooltip";

export interface BarRow {
  key: string;
  label: string;
  value: number;
  /** The one number printed at the bar's tip. */
  display: string;
  tooltip: ReactNode;
}

/**
 * Horizontal bars on one shared baseline, one hue. Bars are ≤ 16px thick
 * with a 4px rounded data-end and a square baseline. Each row (label + track)
 * is the hover/focus target, much bigger than the bar itself.
 */
export function BarList({ rows, max, ariaLabel }: { rows: BarRow[]; max?: number; ariaLabel: string }) {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const top = max ?? Math.max(1e-9, ...rows.map((r) => r.value));

  return (
    <div ref={wrapper} className="relative" onPointerLeave={() => setTip(null)}>
      <ul aria-label={ariaLabel} className="space-y-1">
        {rows.map((row) => {
          const width = Math.max(0, Math.min(1, row.value / top)) * 100;
          const show = (el: HTMLElement) => {
            const box = el.getBoundingClientRect();
            const origin = wrapper.current?.getBoundingClientRect() ?? box;
            setTip({ x: box.left - origin.left + box.width / 2, y: box.top - origin.top, content: row.tooltip });
          };
          return (
            <li
              key={row.key}
              tabIndex={0}
              aria-label={`${row.label}: ${row.display}`}
              className="grid grid-cols-[minmax(7rem,11rem)_1fr] items-center gap-3 rounded-lg px-1 py-1.5 outline-none hover:bg-white/[0.03] focus-visible:ring-2 focus-visible:ring-lavender"
              onPointerEnter={(e) => show(e.currentTarget)}
              onFocus={(e) => show(e.currentTarget)}
              onBlur={() => setTip(null)}
            >
              <span className="truncate text-sm text-muted" title={row.label}>
                {row.label}
              </span>
              <span className="flex items-center gap-2">
                <span className="h-4 rounded-r-[4px]" style={{ width: `${width}%`, background: SINGLE, minWidth: row.value > 0 ? 2 : 0 }} />
                <span className="shrink-0 text-xs text-ink tabular-nums">{row.display}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <ChartTooltip state={tip} />
    </div>
  );
}
