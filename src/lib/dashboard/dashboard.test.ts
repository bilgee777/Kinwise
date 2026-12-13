import { describe, expect, it } from "vitest";
import { EVENT_SCHEMA_VERSION, type AnalyticsEventMap, type AnalyticsEventName, type AnalyticsRecord } from "@/lib/analytics/events";
import { validateRecord } from "@/lib/analytics/schema";
import { createRateLimiter } from "@/lib/http/rate-limit";
import { isAuthorized, safeEqual } from "./access";
import { computeDashboard, parseFilters, summarizeSessions } from "./metrics";
import { generateSyntheticEvents, SYNTHETIC_SESSION_PREFIX } from "./synthetic";

const NOW = Date.parse("2026-12-14T12:00:00Z");
let seq = 0;

function ev<E extends AnalyticsEventName>(
  session: string,
  name: E,
  props: AnalyticsEventMap[E],
  { at = NOW - 3_600_000, device = "desktop", variant = "A" }: { at?: number; device?: "mobile" | "desktop"; variant?: "A" | "B" | null } = {},
): AnalyticsRecord {
  return {
    name,
    props,
    context: {
      event_id: `evt-${seq++}-abcdefgh`,
      session_id: session,
      timestamp: new Date(at).toISOString(),
      path: "/",
      device_type: device,
      hero_variant: variant,
      schema_version: EVENT_SCHEMA_VERSION,
    },
  } as AnalyticsRecord;
}

const exposed = (s: string, variant: "A" | "B", opts = {}) =>
  ev(s, "experiment_exposed", { experiment_key: "hero_headline_v1", variant }, { variant, ...opts });

describe("validateRecord (collector schema)", () => {
  const good = ev("session-0001", "checkout_failed", { plan_id: "annual", reason: "card_declined" }, { at: NOW });

  it("accepts a well-formed record and rebuilds its context", () => {
    const withExtra = { ...good, context: { ...good.context, ip: "1.2.3.4" } };
    const r = validateRecord(withExtra, NOW);
    expect(r?.props).toEqual({ plan_id: "annual", reason: "card_declined" });
    expect(r?.context).not.toHaveProperty("ip");
  });

  it("rejects unknown events, extra or wrong props, bad context and stale timestamps", () => {
    expect(validateRecord({ ...good, name: "made_up" }, NOW)).toBeNull();
    expect(validateRecord({ ...good, props: { ...good.props, note: "x" } }, NOW)).toBeNull();
    expect(validateRecord({ ...good, props: { plan_id: "annual", reason: "Card was declined!" } }, NOW)).toBeNull();
    expect(validateRecord({ ...good, props: { plan_id: "annual" } }, NOW)).toBeNull();
    expect(validateRecord({ ...good, context: { ...good.context, session_id: "x" } }, NOW)).toBeNull();
    expect(validateRecord({ ...good, context: { ...good.context, path: "https://evil.example" } }, NOW)).toBeNull();
    expect(validateRecord({ ...good, context: { ...good.context, hero_variant: "C" } }, NOW)).toBeNull();
    expect(validateRecord({ ...good, context: { ...good.context, timestamp: new Date(NOW - 2 * 86_400_000).toISOString() } }, NOW)).toBeNull();
    expect(validateRecord({ ...good, context: { ...good.context, timestamp: new Date(NOW + 3_600_000).toISOString() } }, NOW)).toBeNull();
    expect(validateRecord(null, NOW)).toBeNull();
    expect(validateRecord({ ...good, name: "__proto__" }, NOW)).toBeNull();
  });
});

describe("dashboard metrics", () => {
  const records = [
    // s1: A, desktop, hero → paid
    exposed("s1", "A"),
    ev("s1", "cta_clicked", { location: "hero", variant: "A" }),
    ev("s1", "onboarding_started", { entry_point: "hero", resumed: false }),
    ev("s1", "onboarding_step_completed", { step_id: "interests", step_index: 0, total_steps: 6, time_on_step_ms: 1 }),
    ev("s1", "onboarding_completed", { duration_ms: 1, total_steps: 6 }),
    ev("s1", "checkout_started", { plan_id: "annual", mode: "simulated" }),
    ev("s1", "checkout_completed", { plan_id: "annual", mode: "simulated" }),
    // s2: B, mobile, bounced
    exposed("s2", "B", { device: "mobile" }),
    // s3: B, mobile, pricing → started only; the exposure event wins over a stale context variant
    ev("s3", "landing_page_viewed", { variant: "B" }, { device: "mobile", variant: "A" }),
    exposed("s3", "B", { device: "mobile" }),
    ev("s3", "onboarding_started", { entry_point: "pricing", resumed: false }, { device: "mobile" }),
    // s4: direct to onboarding, no exposure, 10 days ago (outside a 7-day window)
    ev("s4", "onboarding_started", { entry_point: "direct", resumed: false }, { at: NOW - 10 * 86_400_000, variant: null }),
  ];

  it("summarizes each session once, attributing variant from the exposure", () => {
    const s3 = summarizeSessions(records).find((s) => s.id === "s3");
    expect(s3).toMatchObject({ variant: "B", exposed: true, started: true, source: "pricing", device: "mobile" });
  });

  it("computes KPIs, the previous period, funnel and breakdowns", () => {
    const r = computeDashboard(records, { days: 7, device: "all", source: "all" }, NOW);
    const k = Object.fromEntries(r.kpis.map((x) => [x.id, x]));
    expect(k.sessions.value).toBe(3);
    expect(k.start_rate.value).toBeCloseTo(2 / 3);
    expect(k.completion_rate.value).toBeCloseTo(1 / 2);
    expect(k.paid_conversion.value).toBeCloseTo(1 / 3);
    expect(k.checkout_success.value).toBe(1);
    expect(k.sessions.previous).toBe(1); // s4, in the previous 7 days
    expect(r.funnel[0]).toMatchObject({ id: "visited", sessions: 3 });
    expect(r.funnel.at(-1)).toMatchObject({ id: "paid", sessions: 1 });
    expect(r.byDevice.map((d) => [d.key, d.sessions])).toEqual([["mobile", 2], ["desktop", 1]]);
    expect(r.daily).toHaveLength(7);
  });

  it("filters by device and entry point", () => {
    expect(computeDashboard(records, { days: 7, device: "mobile", source: "all" }, NOW).kpis[0].value).toBe(2);
    expect(computeDashboard(records, { days: 7, device: "all", source: "pricing" }, NOW).kpis[0].value).toBe(1);
  });

  it("splits the experiment by exposed variant", () => {
    const { experiment } = computeDashboard(records, { days: 7, device: "all", source: "all" }, NOW);
    expect(experiment.exposures).toEqual({ A: 1, B: 2 });
    const start = experiment.metrics.find((m) => m.id === "onboarding_start");
    expect(start?.a).toEqual({ conversions: 1, visitors: 1 });
    expect(start?.b).toEqual({ conversions: 1, visitors: 2 });
  });

  it("parses filters defensively", () => {
    expect(parseFilters({ days: "999", device: "toaster", source: ["hero", "nav"] })).toEqual({ days: 30, device: "all", source: "hero" });
  });
});

describe("synthetic dataset", () => {
  const end = Date.parse("2026-12-15T00:00:00Z");

  it("is deterministic and clearly marked", () => {
    const a = generateSyntheticEvents({ days: 5, end });
    const b = generateSyntheticEvents({ days: 5, end });
    expect(a).toEqual(b);
    expect(a.every((r) => r.context.session_id.startsWith(SYNTHETIC_SESSION_PREFIX))).toBe(true);
  });

  it("produces records that pass the collector's own validation", () => {
    const sample = generateSyntheticEvents({ days: 2, end });
    const invalid = sample.filter((r) => validateRecord(r, Date.parse(r.context.timestamp)) === null);
    expect(invalid).toEqual([]);
  });
});

describe("rate limiter", () => {
  it("allows up to the limit per window, then reports when to retry", () => {
    const consume = createRateLimiter({ limit: 3, windowMs: 1000 });
    expect(consume("ip", 2, 0).ok).toBe(true);
    expect(consume("ip", 1, 10).ok).toBe(true);
    expect(consume("ip", 1, 20)).toEqual({ ok: false, retryAfterSeconds: 1 });
    expect(consume("other", 1, 20).ok).toBe(true);
    expect(consume("ip", 1, 1001).ok).toBe(true);
  });
});

describe("dashboard access", () => {
  it("checks Basic auth against the key in constant time", () => {
    const header = (pw: string) => `Basic ${btoa(`any:${pw}`)}`;
    expect(isAuthorized(header("s3cret"), "s3cret")).toBe(true);
    expect(isAuthorized(header("s3cre"), "s3cret")).toBe(false);
    expect(isAuthorized("Bearer s3cret", "s3cret")).toBe(false);
    expect(isAuthorized("Basic !!!", "s3cret")).toBe(false);
    expect(isAuthorized(null, "s3cret")).toBe(false);
    expect(safeEqual("a:b", "a:b")).toBe(true);
  });
});
