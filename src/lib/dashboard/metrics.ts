import { HERO_EXPERIMENT_KEY, type HeroVariantId } from "@/config/experiments";
import { ONBOARDING_STEPS, type OnboardingStepId } from "@/config/onboarding";
import type { AnalyticsRecord, DeviceType, EntryPoint } from "@/lib/analytics/events";
import { sampleRatioMismatch, sampleSizePerVariant, twoProportionZTest, type TwoProportionResult } from "@/lib/experiments/stats";

/**
 * Growth dashboard metrics. Pure: records in, numbers out, so the same code
 * serves the synthetic demo dataset, live events, and unit tests.
 *
 * Counting unit = session (random per browser tab). Each session gets one
 * device, one variant and one entry point (the first seen), so a session is
 * never counted in two slices.
 */

export const DATE_RANGES = [7, 14, 30, 90] as const;
export type DateRangeDays = (typeof DATE_RANGES)[number];
export const DEVICE_FILTERS = ["all", "mobile", "tablet", "desktop"] as const;
export const SOURCE_FILTERS = ["all", "hero", "nav", "mobile_nav", "pricing", "final_cta", "direct"] as const;
export type DeviceFilter = (typeof DEVICE_FILTERS)[number];
export type SourceFilter = (typeof SOURCE_FILTERS)[number];

export interface DashboardFilters {
  days: DateRangeDays;
  device: DeviceFilter;
  source: SourceFilter;
}

const DAY_MS = 86_400_000;

// ---------- Sessions ----------

export interface SessionSummary {
  id: string;
  firstSeen: number;
  device: DeviceType;
  variant: HeroVariantId | null;
  exposed: boolean;
  source: EntryPoint | null;
  ctaClicked: boolean;
  started: boolean;
  stepsCompleted: Set<OnboardingStepId>;
  onboardingCompleted: boolean;
  checkoutStarted: boolean;
  paid: boolean;
}

export function summarizeSessions(records: readonly AnalyticsRecord[]): SessionSummary[] {
  const byId = new Map<string, SessionSummary>();
  const sorted = [...records].sort((a, b) => a.context.timestamp.localeCompare(b.context.timestamp));

  for (const r of sorted) {
    const id = r.context.session_id;
    let s = byId.get(id);
    if (!s) {
      s = {
        id,
        firstSeen: Date.parse(r.context.timestamp),
        device: r.context.device_type,
        variant: r.context.hero_variant,
        exposed: false,
        source: null,
        ctaClicked: false,
        started: false,
        stepsCompleted: new Set(),
        onboardingCompleted: false,
        checkoutStarted: false,
        paid: false,
      };
      byId.set(id, s);
    }
    s.variant ??= r.context.hero_variant;

    switch (r.name) {
      case "experiment_exposed": {
        const p = (r as AnalyticsRecord<"experiment_exposed">).props;
        if (p.experiment_key === HERO_EXPERIMENT_KEY && !s.exposed) {
          s.exposed = true;
          s.variant = p.variant; // the exposure itself is the source of truth
        }
        break;
      }
      case "cta_clicked":
        s.ctaClicked = true;
        break;
      case "onboarding_started":
        s.started = true;
        s.source ??= (r as AnalyticsRecord<"onboarding_started">).props.entry_point;
        break;
      case "onboarding_step_completed":
        s.stepsCompleted.add((r as AnalyticsRecord<"onboarding_step_completed">).props.step_id);
        break;
      case "onboarding_completed":
        s.onboardingCompleted = true;
        break;
      case "checkout_started":
        s.checkoutStarted = true;
        break;
      case "checkout_completed":
        s.paid = true;
        break;
    }
  }
  return [...byId.values()];
}

function applyFilters(sessions: readonly SessionSummary[], f: DashboardFilters, from: number, to: number) {
  return sessions.filter(
    (s) =>
      s.firstSeen >= from &&
      s.firstSeen < to &&
      (f.device === "all" || s.device === f.device) &&
      (f.source === "all" || s.source === f.source),
  );
}

const rate = (num: number, den: number) => (den === 0 ? 0 : num / den);
const count = (xs: readonly SessionSummary[], pred: (s: SessionSummary) => boolean) => xs.reduce((n, s) => n + (pred(s) ? 1 : 0), 0);

// ---------- KPIs ----------

export interface Kpi {
  id: "sessions" | "start_rate" | "completion_rate" | "paid_conversion" | "checkout_success";
  label: string;
  value: number;
  format: "count" | "percent";
  /** Same metric over the previous period of equal length; null when that period has no data. */
  previous: number | null;
  /** Shown under the tile: what the ratio means. */
  definition: string;
}

function kpis(current: readonly SessionSummary[], previous: readonly SessionSummary[]): Kpi[] {
  const calc = (xs: readonly SessionSummary[]) => {
    const started = count(xs, (s) => s.started);
    const checkout = count(xs, (s) => s.checkoutStarted);
    const paid = count(xs, (s) => s.paid);
    return {
      sessions: xs.length,
      start_rate: rate(started, xs.length),
      completion_rate: rate(count(xs, (s) => s.onboardingCompleted), started),
      paid_conversion: rate(paid, xs.length),
      checkout_success: rate(paid, checkout),
    };
  };
  const c = calc(current);
  const p = previous.length > 0 ? calc(previous) : null;
  const tile = (id: Kpi["id"], label: string, format: Kpi["format"], definition: string): Kpi => ({
    id,
    label,
    value: c[id],
    format,
    previous: p ? p[id] : null,
    definition,
  });
  return [
    tile("sessions", "Sessions", "count", "Unique browser sessions"),
    tile("start_rate", "Onboarding start rate", "percent", "Started onboarding ÷ sessions"),
    tile("completion_rate", "Onboarding completion", "percent", "Finished onboarding ÷ started"),
    tile("paid_conversion", "Paid conversion", "percent", "Paid checkouts ÷ sessions"),
    tile("checkout_success", "Checkout success", "percent", "Paid ÷ checkouts started"),
  ];
}

// ---------- Funnel ----------

export interface FunnelStage {
  id: string;
  label: string;
  sessions: number;
  /** Share of the first stage. */
  fromStart: number;
  /** Share of the previous stage. */
  fromPrevious: number;
}

function funnel(xs: readonly SessionSummary[]): FunnelStage[] {
  const raw: { id: string; label: string; n: number }[] = [
    { id: "visited", label: "Visited", n: xs.length },
    { id: "started", label: "Started onboarding", n: count(xs, (s) => s.started) },
    ...ONBOARDING_STEPS.map((step) => ({
      id: `step_${step.id}`,
      label: step.id === "plan" ? "Chose a plan" : `Completed: ${step.label}`,
      n: count(xs, (s) => s.stepsCompleted.has(step.id)),
    })),
    { id: "checkout", label: "Started checkout", n: count(xs, (s) => s.checkoutStarted) },
    { id: "paid", label: "Paid", n: count(xs, (s) => s.paid) },
  ];
  return raw.map((r, i) => ({
    id: r.id,
    label: r.label,
    sessions: r.n,
    fromStart: rate(r.n, raw[0].n),
    fromPrevious: i === 0 ? 1 : rate(r.n, raw[i - 1].n),
  }));
}

// ---------- Experiment ----------

export interface ExperimentMetric {
  id: "cta_click" | "onboarding_start" | "onboarding_complete" | "paid";
  label: string;
  primary: boolean;
  a: { conversions: number; visitors: number };
  b: { conversions: number; visitors: number };
  test: TwoProportionResult;
}

export interface ExperimentReport {
  key: string;
  exposures: { A: number; B: number };
  srm: { pValue: number; mismatch: boolean };
  metrics: ExperimentMetric[];
  /** Per-variant sample needed to detect `mde` on the primary metric (null without a baseline). */
  requiredPerVariant: number | null;
  mde: number;
}

const EXPERIMENT_METRICS: { id: ExperimentMetric["id"]; label: string; primary: boolean; pred: (s: SessionSummary) => boolean }[] = [
  { id: "onboarding_start", label: "Onboarding start", primary: true, pred: (s) => s.started },
  { id: "cta_click", label: "CTA click", primary: false, pred: (s) => s.ctaClicked },
  { id: "onboarding_complete", label: "Onboarding completed", primary: false, pred: (s) => s.onboardingCompleted },
  { id: "paid", label: "Paid conversion", primary: false, pred: (s) => s.paid },
];

/** Minimum detectable effect the test was planned for: a 10% relative lift. */
export const PLANNED_MDE = 0.1;

function experiment(xs: readonly SessionSummary[]): ExperimentReport {
  const exposed = xs.filter((s) => s.exposed && s.variant);
  const armA = exposed.filter((s) => s.variant === "A");
  const armB = exposed.filter((s) => s.variant === "B");

  const metrics = EXPERIMENT_METRICS.map((m): ExperimentMetric => {
    const a = { conversions: count(armA, m.pred), visitors: armA.length };
    const b = { conversions: count(armB, m.pred), visitors: armB.length };
    return { id: m.id, label: m.label, primary: m.primary, a, b, test: twoProportionZTest(a, b) };
  });

  const baseline = metrics[0].test.controlRate;
  let requiredPerVariant: number | null = null;
  if (baseline > 0 && baseline * (1 + PLANNED_MDE) < 1) requiredPerVariant = sampleSizePerVariant(baseline, PLANNED_MDE);

  return {
    key: HERO_EXPERIMENT_KEY,
    exposures: { A: armA.length, B: armB.length },
    srm: sampleRatioMismatch(armA.length, armB.length),
    metrics,
    requiredPerVariant,
    mde: PLANNED_MDE,
  };
}

// ---------- Time series ----------

export interface DailyPoint {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  sessions: number;
  /** Cumulative onboarding start rate per variant up to and including this day. */
  cumulativeStartRate: { A: number | null; B: number | null };
}

function daily(xs: readonly SessionSummary[], from: number, days: number): DailyPoint[] {
  const buckets = Array.from({ length: days }, () => ({ sessions: 0, A: [0, 0], B: [0, 0] }));
  for (const s of xs) {
    const i = Math.floor((s.firstSeen - from) / DAY_MS);
    if (i < 0 || i >= days) continue;
    buckets[i].sessions++;
    if (s.exposed && s.variant) {
      buckets[i][s.variant][1]++;
      if (s.started) buckets[i][s.variant][0]++;
    }
  }
  const cum = { A: [0, 0], B: [0, 0] };
  return buckets.map((b, i) => {
    for (const v of ["A", "B"] as const) {
      cum[v][0] += b[v][0];
      cum[v][1] += b[v][1];
    }
    return {
      day: new Date(from + i * DAY_MS).toISOString().slice(0, 10),
      sessions: b.sessions,
      cumulativeStartRate: {
        A: cum.A[1] ? cum.A[0] / cum.A[1] : null,
        B: cum.B[1] ? cum.B[0] / cum.B[1] : null,
      },
    };
  });
}

// ---------- Breakdowns ----------

export interface BreakdownRow {
  key: string;
  label: string;
  sessions: number;
  startRate: number;
  paidConversion: number;
}

const DEVICE_LABELS: Record<DeviceType, string> = { mobile: "Mobile", tablet: "Tablet", desktop: "Desktop" };
const SOURCE_LABELS: Record<EntryPoint, string> = {
  hero: "Hero CTA",
  nav: "Header CTA",
  mobile_nav: "Mobile menu CTA",
  pricing: "Pricing section",
  final_cta: "Final CTA",
  direct: "Direct / other",
};

function breakdown<K extends string>(
  xs: readonly SessionSummary[],
  keyOf: (s: SessionSummary) => K | null,
  labels: Record<K, string>,
): BreakdownRow[] {
  const groups = new Map<K, SessionSummary[]>();
  for (const s of xs) {
    const k = keyOf(s);
    if (k === null) continue;
    const g = groups.get(k);
    if (g) g.push(s);
    else groups.set(k, [s]);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({
      key,
      label: labels[key],
      sessions: g.length,
      startRate: rate(count(g, (s) => s.started), g.length),
      paidConversion: rate(count(g, (s) => s.paid), g.length),
    }))
    .sort((a, b) => b.sessions - a.sessions);
}

// ---------- Report ----------

export interface DashboardReport {
  filters: DashboardFilters;
  range: { from: string; to: string };
  kpis: Kpi[];
  funnel: FunnelStage[];
  experiment: ExperimentReport;
  daily: DailyPoint[];
  byDevice: BreakdownRow[];
  /** Entry points of sessions that started onboarding. */
  bySource: BreakdownRow[];
  totalRecords: number;
}

/** Start of the UTC day containing `t`. */
export function startOfUtcDay(t: number): number {
  return Math.floor(t / DAY_MS) * DAY_MS;
}

export function computeDashboard(records: readonly AnalyticsRecord[], filters: DashboardFilters, now: number): DashboardReport {
  const sessions = summarizeSessions(records);
  const to = startOfUtcDay(now) + DAY_MS; // include today
  const from = to - filters.days * DAY_MS;
  const current = applyFilters(sessions, filters, from, to);
  const previous = applyFilters(sessions, filters, from - filters.days * DAY_MS, from);

  return {
    filters,
    range: { from: new Date(from).toISOString(), to: new Date(to).toISOString() },
    kpis: kpis(current, previous),
    funnel: funnel(current),
    experiment: experiment(current),
    daily: daily(current, from, filters.days),
    byDevice: breakdown(current, (s) => s.device, DEVICE_LABELS),
    bySource: breakdown(current, (s) => s.source, SOURCE_LABELS),
    totalRecords: records.length,
  };
}

export function parseFilters(params: Record<string, string | string[] | undefined>): DashboardFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const days = Number(one(params.days));
  const device = one(params.device);
  const source = one(params.source);
  return {
    days: (DATE_RANGES as readonly number[]).includes(days) ? (days as DateRangeDays) : 30,
    device: (DEVICE_FILTERS as readonly string[]).includes(device ?? "") ? (device as DeviceFilter) : "all",
    source: (SOURCE_FILTERS as readonly string[]).includes(source ?? "") ? (source as SourceFilter) : "all",
  };
}
