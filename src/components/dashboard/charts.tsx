"use client";

import type { BreakdownRow, DailyPoint, FunnelStage } from "@/lib/dashboard/metrics";
import { formatCount, formatDay, formatPercent } from "@/lib/dashboard/format";
import { BarList } from "./bar-list";
import { SERIES, SINGLE } from "./chart-theme";
import { LineChart } from "./line-chart";
import { TooltipRow } from "./tooltip";

/** Client wrappers that turn report data into chart props (functions can't cross the server boundary). */

export function FunnelChart({ stages }: { stages: FunnelStage[] }) {
  return (
    <BarList
      ariaLabel="Funnel stages"
      max={stages[0]?.sessions || 1}
      rows={stages.map((s) => ({
        key: s.id,
        label: s.label,
        value: s.sessions,
        display: formatCount(s.sessions),
        tooltip: (
          <>
            <p className="mb-1 text-subtle">{s.label}</p>
            <TooltipRow value={formatCount(s.sessions)} label="sessions" />
            <TooltipRow value={formatPercent(s.fromStart)} label="of visitors" />
            <TooltipRow value={formatPercent(s.fromPrevious)} label="of previous stage" />
          </>
        ),
      }))}
    />
  );
}

export function RateBars({ rows, metric, ariaLabel }: { rows: BreakdownRow[]; metric: "startRate" | "paidConversion"; ariaLabel: string }) {
  return (
    <BarList
      ariaLabel={ariaLabel}
      rows={rows.map((r) => ({
        key: r.key,
        label: r.label,
        value: r[metric],
        display: formatPercent(r[metric]),
        tooltip: (
          <>
            <p className="mb-1 text-subtle">{r.label}</p>
            <TooltipRow value={formatCount(r.sessions)} label="sessions" />
            <TooltipRow value={formatPercent(r.startRate)} label="started onboarding" />
            <TooltipRow value={formatPercent(r.paidConversion)} label="paid" />
          </>
        ),
      }))}
    />
  );
}

export function CountBars({ rows, ariaLabel }: { rows: BreakdownRow[]; ariaLabel: string }) {
  return (
    <BarList
      ariaLabel={ariaLabel}
      rows={rows.map((r) => ({
        key: r.key,
        label: r.label,
        value: r.sessions,
        display: formatCount(r.sessions),
        tooltip: (
          <>
            <p className="mb-1 text-subtle">{r.label}</p>
            <TooltipRow value={formatCount(r.sessions)} label="onboarding starts" />
            <TooltipRow value={formatPercent(r.paidConversion)} label="went on to pay" />
          </>
        ),
      }))}
    />
  );
}

export function SessionsTrend({ daily }: { daily: DailyPoint[] }) {
  return (
    <LineChart
      ariaLabel="Sessions per day"
      area
      xLabels={daily.map((d) => formatDay(d.day))}
      formatY={(v) => formatCount(Math.round(v))}
      series={[{ id: "sessions", label: "Sessions", color: SINGLE, values: daily.map((d) => d.sessions) }]}
    />
  );
}

export function VariantTrend({ daily }: { daily: DailyPoint[] }) {
  return (
    <LineChart
      ariaLabel="Cumulative onboarding start rate by variant"
      xLabels={daily.map((d) => formatDay(d.day))}
      formatY={(v) => formatPercent(v, 0)}
      series={[
        { id: "A", label: "Variant A", color: SERIES.A, values: daily.map((d) => d.cumulativeStartRate.A) },
        { id: "B", label: "Variant B", color: SERIES.B, values: daily.map((d) => d.cumulativeStartRate.B) },
      ]}
    />
  );
}
