import { HERO_EXPERIMENT_KEY, type HeroVariantId } from "@/config/experiments";
import { ONBOARDING_STEPS, PALETTES, PERSONALITIES, STYLES } from "@/config/onboarding";
import type { PlanId } from "@/config/plans";
import {
  EVENT_SCHEMA_VERSION,
  type AnalyticsEventMap,
  type AnalyticsEventName,
  type AnalyticsRecord,
  type CtaLocation,
  type DeviceType,
  type EntryPoint,
} from "@/lib/analytics/events";

/**
 * SYNTHETIC demo dataset for the growth dashboard.
 *
 * Generated, not collected: no person is behind any of these events. It
 * exists so the dashboard has something realistic to show in a portfolio
 * demo without real traffic. It is never written to the event store, every
 * session ID starts with "demo-", and the dashboard labels it on screen.
 *
 * The rates below are invented assumptions chosen to look plausible, with a
 * modest built-in effect (variant B lifts CTA clicks) so the A/B view has
 * something to detect. They are not benchmarks and say nothing about real users.
 */

export const SYNTHETIC_SESSION_PREFIX = "demo-";
export const SYNTHETIC_SEED = 20261214;

const DAY_MS = 86_400_000;

/** Small, fast, deterministic PRNG (mulberry32): same seed → same dataset. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, weighted: readonly (readonly [T, number])[]): T {
  const total = weighted.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [value, w] of weighted) {
    r -= w;
    if (r < 0) return value;
  }
  return weighted[weighted.length - 1][0];
}

const DEVICES = [["mobile", 0.6], ["desktop", 0.32], ["tablet", 0.08]] as const;
/** Probability a landing visitor clicks a CTA (the experiment's built-in effect). */
const CTA_RATE: Record<HeroVariantId, number> = { A: 0.3, B: 0.335 };
/** Chance to continue past each onboarding step, by device. */
const STEP_CONTINUE: Record<DeviceType, readonly number[]> = {
  desktop: [0.9, 0.92, 0.93, 0.88, 0.9, 0.95],
  tablet: [0.88, 0.9, 0.92, 0.86, 0.88, 0.94],
  mobile: [0.84, 0.88, 0.9, 0.8, 0.86, 0.93],
};
const PAID_PLAN_SHARE = 0.32;
const CHECKOUT_SUCCESS = 0.72;

interface Options {
  days?: number;
  /** End of the generated window (exclusive), epoch ms. Defaults to the start of tomorrow, UTC. */
  end?: number;
  seed?: number;
}

export function generateSyntheticEvents({ days = 180, end, seed = SYNTHETIC_SEED }: Options = {}): AnalyticsRecord[] {
  const rand = mulberry32(seed);
  const windowEnd = end ?? Math.floor(Date.now() / DAY_MS) * DAY_MS + DAY_MS;
  const windowStart = windowEnd - days * DAY_MS;
  const records: AnalyticsRecord[] = [];
  let eventSeq = 0;

  for (let d = 0; d < days; d++) {
    const dayStart = windowStart + d * DAY_MS;
    const weekday = new Date(dayStart).getUTCDay();
    // Slow growth plus a weekend dip.
    const base = 90 + d * 0.45 + (weekday === 0 || weekday === 6 ? -18 : 0);
    const sessionsToday = Math.max(10, Math.round(base * (0.85 + rand() * 0.3)));

    for (let i = 0; i < sessionsToday; i++) {
      const sessionId = `${SYNTHETIC_SESSION_PREFIX}${seed.toString(36)}-${d}-${i}`;
      const device = pick(rand, DEVICES);
      const variant: HeroVariantId = rand() < 0.5 ? "A" : "B";
      let t = dayStart + Math.floor(rand() * (DAY_MS - 3_600_000));

      const emit = <E extends AnalyticsEventName>(name: E, props: AnalyticsEventMap[E], path: string, gapMs = 4000) => {
        t += Math.floor(gapMs * (0.5 + rand()));
        records.push({
          name,
          props,
          context: {
            event_id: `${sessionId}-${eventSeq++}`,
            session_id: sessionId,
            timestamp: new Date(t).toISOString(),
            path,
            device_type: device,
            hero_variant: variant,
            schema_version: EVENT_SCHEMA_VERSION,
          },
        } as AnalyticsRecord);
      };

      // 8% arrive on onboarding directly (shared link), skipping the landing page.
      const direct = rand() < 0.08;
      let entry: EntryPoint = "direct";
      if (!direct) {
        emit("landing_page_viewed", { variant }, "/", 0);
        emit("experiment_exposed", { experiment_key: HERO_EXPERIMENT_KEY, variant }, "/", 200);
        if (rand() >= CTA_RATE[variant]) continue;
        const location = pick<CtaLocation>(rand, [
          ["hero", 0.55],
          [device === "mobile" ? "mobile_nav" : "nav", 0.15],
          ["pricing", 0.17],
          ["final_cta", 0.13],
        ]);
        entry = location;
        emit("cta_clicked", { location, variant }, "/", 20_000);
        // Some clicks never load the next page.
        if (rand() < 0.06) continue;
      }

      emit("onboarding_started", { entry_point: entry, resumed: false }, "/onboarding", 1500);
      const continueRates = STEP_CONTINUE[device];
      const startedAt = t;
      let finished = true;
      for (let s = 0; s < ONBOARDING_STEPS.length; s++) {
        const step = ONBOARDING_STEPS[s];
        const stepProps = { step_id: step.id, step_index: s, total_steps: ONBOARDING_STEPS.length };
        emit("onboarding_step_viewed", stepProps, "/onboarding", 800);
        if (step.id === "plan") emit("paywall_viewed", { source: "onboarding" }, "/onboarding", 100);
        if (rand() >= continueRates[s]) {
          finished = false;
          break;
        }
        const spent = Math.floor(6000 + rand() * 30_000);
        emit("onboarding_step_completed", { ...stepProps, time_on_step_ms: spent }, "/onboarding", spent);
        if (step.id === "preview") {
          emit("onboarding_completed", { duration_ms: t - startedAt, total_steps: ONBOARDING_STEPS.length }, "/onboarding", 50);
          emit(
            "companion_created",
            {
              personality: PERSONALITIES[Math.floor(rand() * PERSONALITIES.length)].id,
              communication_style: STYLES[Math.floor(rand() * STYLES.length)].id,
              palette: PALETTES[Math.floor(rand() * PALETTES.length)].id,
              interest_count: 1 + Math.floor(rand() * 5),
            },
            "/onboarding",
            50,
          );
        }
      }
      if (!finished) continue;

      const plan: PlanId = rand() < PAID_PLAN_SHARE ? (rand() < 0.6 ? "annual" : "monthly") : "free";
      emit("plan_selected", { plan_id: plan, source: "onboarding", preselected: false }, "/onboarding", 200);
      if (plan === "free") continue;

      emit("checkout_started", { plan_id: plan, mode: "simulated" }, "/checkout", 9000);
      if (rand() < CHECKOUT_SUCCESS) {
        emit("checkout_completed", { plan_id: plan, mode: "simulated" }, "/checkout/success", 40_000);
      } else if (rand() < 0.4) {
        emit("checkout_failed", { plan_id: plan, reason: "card_declined" }, "/checkout/simulated", 30_000);
      } else {
        emit("checkout_canceled", { plan_id: plan, mode: "simulated" }, "/checkout/cancel", 30_000);
      }
    }
  }
  return records;
}

// The dataset only changes once a day: build it once per UTC day per process.
let cached: { day: number; records: AnalyticsRecord[] } | null = null;

export function getSyntheticEvents(now: number = Date.now()): AnalyticsRecord[] {
  const day = Math.floor(now / DAY_MS);
  if (cached?.day !== day) cached = { day, records: generateSyntheticEvents({ end: day * DAY_MS + DAY_MS }) };
  return cached.records;
}
