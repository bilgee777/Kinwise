import { ONBOARDING_STEPS, type OnboardingStepId } from "@/config/onboarding";
import type { AnalyticsRecord } from "./events";

/**
 * Pure funnel math used by the growth dashboard (Day 4) and unit tests.
 *
 * Counting unit = unique sessions, not raw events. A visitor who reloads a
 * step three times is still one visitor at that step.
 *
 * For each step:
 *  - reached:   sessions that viewed the step
 *  - completed: sessions that completed the step
 *  - dropOff:   reached − completed (abandoned at this step)
 *  - completionRate: completed / reached
 *  - conversionFromStart: completed / sessions that started onboarding
 */

export interface FunnelStepStats {
  stepId: OnboardingStepId;
  label: string;
  reached: number;
  completed: number;
  dropOff: number;
  completionRate: number;
  abandonmentRate: number;
  conversionFromStart: number;
}

export interface OnboardingFunnel {
  started: number;
  completed: number;
  completionRate: number;
  steps: FunnelStepStats[];
  /** Step with the most absolute drop-off, or null if nobody dropped. */
  biggestDropOff: OnboardingStepId | null;
}

const ratio = (num: number, den: number) => (den === 0 ? 0 : num / den);

export function computeOnboardingFunnel(records: readonly AnalyticsRecord[]): OnboardingFunnel {
  const started = new Set<string>();
  const finished = new Set<string>();
  const viewed = new Map<OnboardingStepId, Set<string>>();
  const done = new Map<OnboardingStepId, Set<string>>();

  const add = (map: Map<OnboardingStepId, Set<string>>, step: OnboardingStepId, session: string) => {
    let set = map.get(step);
    if (!set) map.set(step, (set = new Set()));
    set.add(session);
  };

  for (const record of records) {
    const session = record.context.session_id;
    switch (record.name) {
      case "onboarding_started":
        started.add(session);
        break;
      case "onboarding_completed":
        finished.add(session);
        break;
      case "onboarding_step_viewed":
        add(viewed, (record as AnalyticsRecord<"onboarding_step_viewed">).props.step_id, session);
        break;
      case "onboarding_step_completed":
        add(done, (record as AnalyticsRecord<"onboarding_step_completed">).props.step_id, session);
        break;
    }
  }

  const steps = ONBOARDING_STEPS.map(({ id, label }): FunnelStepStats => {
    const reached = viewed.get(id)?.size ?? 0;
    const completed = done.get(id)?.size ?? 0;
    const dropOff = Math.max(0, reached - completed);
    return {
      stepId: id,
      label,
      reached,
      completed,
      dropOff,
      completionRate: ratio(completed, reached),
      abandonmentRate: ratio(dropOff, reached),
      conversionFromStart: ratio(completed, started.size),
    };
  });

  const worst = steps.reduce<FunnelStepStats | null>((max, s) => (s.dropOff > (max?.dropOff ?? 0) ? s : max), null);

  return {
    started: started.size,
    completed: finished.size,
    completionRate: ratio(finished.size, started.size),
    steps,
    biggestDropOff: worst?.stepId ?? null,
  };
}
