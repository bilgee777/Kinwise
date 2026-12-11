/**
 * Typed analytics event catalogue.
 *
 * Every event name maps to exactly one property shape, so
 * `track("cta_clicked", { ... })` fails to compile if a property is missing
 * or misspelled. Properties are deliberately limited to non-sensitive,
 * product-level data: no message content, no free-text answers, no payment data.
 */

import type { PlanId } from "@/config/plans";
import type { HeroVariantId } from "@/config/experiments";

export type CtaLocation = "nav" | "hero" | "pricing" | "final_cta" | "mobile_nav";

export interface AnalyticsEventMap {
  landing_page_viewed: { variant: HeroVariantId };
  experiment_exposed: { experiment_key: string; variant: HeroVariantId };
  cta_clicked: { location: CtaLocation; variant: HeroVariantId; plan_id?: PlanId };
  onboarding_started: Record<string, never>;
  onboarding_step_completed: { step_id: string; step_index: number };
  onboarding_completed: { duration_ms: number };
  companion_created: { personality: string; communication_style: string };
  paywall_viewed: { source: string };
  plan_selected: { plan_id: PlanId };
  checkout_started: { plan_id: PlanId; mode: "stripe_test" | "simulated" };
  checkout_completed: { plan_id: PlanId; mode: "stripe_test" | "simulated" };
  checkout_failed: { plan_id: PlanId; reason: string };
  subscription_created: { plan_id: PlanId };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;
