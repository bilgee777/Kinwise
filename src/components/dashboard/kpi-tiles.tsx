import type { Kpi } from "@/lib/dashboard/metrics";
import { formatCount, formatPercent, formatPp, formatRelative } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";

/** Stat tiles: label, value, and the change against the previous equal-length period. */
export function KpiTiles({ kpis, days }: { kpis: Kpi[]; days: number }) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" aria-label="Key metrics">
      {kpis.map((k) => {
        const value = k.format === "count" ? formatCount(k.value) : formatPercent(k.value);
        let delta: { text: string; up: boolean; flat: boolean } | null = null;
        if (k.previous !== null) {
          const diff = k.value - k.previous;
          const flat = Math.abs(diff) < (k.format === "count" ? 0.5 : 0.0005);
          const text =
            k.format === "count"
              ? k.previous === 0
                ? "new"
                : formatRelative(diff / k.previous)
              : formatPp(diff);
          delta = { text, up: diff > 0, flat };
        }
        return (
          <li key={k.id} className="rounded-(--radius-card) border border-line bg-surface p-4" data-testid={`kpi-${k.id}`}>
            <p className="text-sm text-muted">{k.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
            {delta ? (
              <p
                className={cn("mt-1 flex items-center gap-1 text-xs", delta.flat ? "text-subtle" : delta.up ? "text-success" : "text-danger")}
              >
                <span aria-hidden="true">{delta.flat ? "→" : delta.up ? "▲" : "▼"}</span>
                <span>
                  {delta.text} <span className="text-subtle">vs previous {days} days</span>
                </span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-subtle">No previous period</p>
            )}
            <p className="mt-2 text-xs text-subtle">{k.definition}</p>
          </li>
        );
      })}
    </ul>
  );
}
