"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useTransition, type ReactNode } from "react";
import { DATE_RANGES, DEVICE_FILTERS, SOURCE_FILTERS, type DashboardFilters } from "@/lib/dashboard/metrics";

const PendingContext = createContext(false);

/**
 * Holds the previous render at reduced opacity while new numbers load:
 * no skeleton, no layout jump.
 */
export function DashboardFrame({ filters, dataSource, liveAvailable, children }: {
  filters: DashboardFilters;
  dataSource: "demo" | "live";
  liveAvailable: boolean;
  children: ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  const select = "h-9 rounded-full border border-line-strong bg-surface px-3 text-sm text-ink";
  const labels: Record<string, string> = {
    all: "All",
    mobile: "Mobile",
    tablet: "Tablet",
    desktop: "Desktop",
    hero: "Hero CTA",
    nav: "Header CTA",
    mobile_nav: "Mobile menu",
    pricing: "Pricing",
    final_cta: "Final CTA",
    direct: "Direct",
  };

  return (
    <PendingContext value={pending}>
      <form className="flex flex-wrap items-end gap-3" aria-label="Dashboard filters" onSubmit={(e) => e.preventDefault()}>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Date range
          <select className={select} value={filters.days} onChange={(e) => update("days", e.target.value)} data-testid="filter-days">
            {DATE_RANGES.map((d) => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Device
          <select className={select} value={filters.device} onChange={(e) => update("device", e.target.value)} data-testid="filter-device">
            {DEVICE_FILTERS.map((d) => (
              <option key={d} value={d}>
                {labels[d]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Entry point
          <select className={select} value={filters.source} onChange={(e) => update("source", e.target.value)} data-testid="filter-source">
            {SOURCE_FILTERS.map((s) => (
              <option key={s} value={s}>
                {labels[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Data
          <select className={select} value={dataSource} onChange={(e) => update("data", e.target.value)} data-testid="filter-data">
            <option value="demo">Synthetic demo</option>
            <option value="live" disabled={!liveAvailable}>
              Live events{liveAvailable ? "" : " (disabled)"}
            </option>
          </select>
        </label>
        {pending ? <span className="pb-2 text-xs text-subtle" role="status">Updating…</span> : null}
      </form>
      <div className={pending ? "opacity-50 transition-opacity" : "transition-opacity"} aria-busy={pending}>
        {children}
      </div>
    </PendingContext>
  );
}

