import { describe, expect, it } from "vitest";
import type { AnalyticsEventName, AnalyticsRecord } from "./events";
import { computeOnboardingFunnel } from "./funnel";
import { sanitizeProps } from "./sanitize";

function rec<E extends AnalyticsEventName>(session: string, name: E, props: object = {}): AnalyticsRecord {
  return {
    name,
    props,
    context: {
      event_id: Math.random().toString(36),
      session_id: session,
      timestamp: new Date().toISOString(),
      path: "/onboarding",
      device_type: "desktop",
      schema_version: 2,
    },
  } as AnalyticsRecord;
}

const step = (id: string, i: number) => ({ step_id: id, step_index: i, total_steps: 6 });

describe("sanitizeProps", () => {
  it("keeps enum IDs, numbers and booleans", () => {
    const { safe, dropped } = sanitizeProps({ step_id: "personality", step_index: 1, resumed: false });
    expect(safe).toEqual({ step_id: "personality", step_index: 1, resumed: false });
    expect(dropped).toEqual([]);
  });

  it("drops free text and denylisted keys", () => {
    const { safe, dropped } = sanitizeProps({
      personality: "warm",
      reason: "I feel lonely lately",
      companion_name: "nova",
      interests: ["music"],
      score: Number.NaN,
    });
    expect(safe).toEqual({ personality: "warm" });
    expect(dropped.sort()).toEqual(["companion_name", "interests", "reason", "score"]);
  });

  it("keeps single-letter experiment variants but not capitalized words", () => {
    const { safe, dropped } = sanitizeProps({ variant: "B", other: "Pip", multi: "AB" });
    expect(safe).toEqual({ variant: "B" });
    expect(dropped.sort()).toEqual(["multi", "other"]);
  });
});

describe("computeOnboardingFunnel", () => {
  it("counts unique sessions per step and finds the biggest drop-off", () => {
    const records = [
      // Session A: finishes everything up to the paywall
      rec("A", "onboarding_started"),
      ...["interests", "personality", "style", "customize", "preview"].flatMap((id, i) => [
        rec("A", "onboarding_step_viewed", step(id, i)),
        rec("A", "onboarding_step_completed", step(id, i)),
      ]),
      rec("A", "onboarding_completed", { duration_ms: 1000, total_steps: 6 }),
      // Session B: views interests twice (reload), completes it, abandons at personality
      rec("B", "onboarding_started"),
      rec("B", "onboarding_step_viewed", step("interests", 0)),
      rec("B", "onboarding_step_viewed", step("interests", 0)),
      rec("B", "onboarding_step_completed", step("interests", 0)),
      rec("B", "onboarding_step_viewed", step("personality", 1)),
      // Session C: abandons at personality too
      rec("C", "onboarding_started"),
      rec("C", "onboarding_step_viewed", step("interests", 0)),
      rec("C", "onboarding_step_completed", step("interests", 0)),
      rec("C", "onboarding_step_viewed", step("personality", 1)),
      // Unrelated event is ignored
      rec("D", "landing_page_viewed", { variant: "A" }),
    ];

    const funnel = computeOnboardingFunnel(records);
    expect(funnel.started).toBe(3);
    expect(funnel.completed).toBe(1);
    expect(funnel.completionRate).toBeCloseTo(1 / 3);

    const interests = funnel.steps[0];
    expect(interests).toMatchObject({ reached: 3, completed: 3, dropOff: 0, completionRate: 1 });

    const personality = funnel.steps[1];
    expect(personality).toMatchObject({ reached: 3, completed: 1, dropOff: 2 });
    expect(personality.abandonmentRate).toBeCloseTo(2 / 3);
    expect(personality.conversionFromStart).toBeCloseTo(1 / 3);

    expect(funnel.biggestDropOff).toBe("personality");
  });

  it("returns zeros instead of NaN for an empty dataset", () => {
    const funnel = computeOnboardingFunnel([]);
    expect(funnel.started).toBe(0);
    expect(funnel.completionRate).toBe(0);
    expect(funnel.steps.every((s) => s.completionRate === 0 && s.abandonmentRate === 0)).toBe(true);
    expect(funnel.biggestDropOff).toBeNull();
  });
});
