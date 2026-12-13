/** Display formatting for the dashboard. One place, so every view agrees. */

const nf = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function formatCount(n: number): string {
  return Math.abs(n) >= 10_000 ? compact.format(n) : nf.format(n);
}

export function formatPercent(rate: number, digits = 1): string {
  return `${(rate * 100).toFixed(digits)}%`;
}

/** Signed difference of two rates in percentage points: "+1.2 pp". */
export function formatPp(diff: number, digits = 1): string {
  const v = diff * 100;
  const sign = v > 0.00001 ? "+" : v < -0.00001 ? "−" : "±";
  return `${sign}${Math.abs(v).toFixed(digits)} pp`;
}

/** Signed relative change: "+13.1%". */
export function formatRelative(change: number, digits = 1): string {
  const v = change * 100;
  const sign = v > 0.00001 ? "+" : v < -0.00001 ? "−" : "±";
  return `${sign}${Math.abs(v).toFixed(digits)}%`;
}

export function formatPValue(p: number): string {
  if (p < 0.001) return "< 0.001";
  return p.toFixed(3);
}

export function formatDay(isoDay: string): string {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
