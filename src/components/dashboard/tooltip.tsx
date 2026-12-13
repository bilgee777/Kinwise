"use client";

import type { ReactNode } from "react";

export interface TooltipState {
  x: number;
  y: number;
  content: ReactNode;
}

/**
 * Positioned inside a `relative` chart container. Values lead, labels follow.
 * Content is rendered as React text nodes — never injected as HTML.
 */
export function ChartTooltip({ state }: { state: TooltipState | null }) {
  if (!state) return null;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-32 -translate-x-1/2 -translate-y-full rounded-xl border border-line-strong bg-night/95 px-3 py-2 text-xs shadow-xl"
      style={{ left: state.x, top: state.y - 10 }}
    >
      {state.content}
    </div>
  );
}

/** One tooltip row: a short line key in the series color, the value strong, the name secondary. */
export function TooltipRow({ color, value, label }: { color?: string; value: string; label: string }) {
  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      {color ? <span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ background: color }} /> : null}
      <span className="font-semibold text-ink tabular-nums">{value}</span>
      <span className="text-muted">{label}</span>
    </div>
  );
}
