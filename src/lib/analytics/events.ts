/**
 * Typed analytics event catalogue — the single contract between the UI,
 * analytics providers (GA4, Amplitude), and the growth dashboard.
 *
 * Rules:
 * 1. Every event name maps to exactly one property shape. A missing or
 *    misspelled property is a compile error.
 * 2. Properties are bounded enums, IDs, counts, and durations only.
 *    No free text: no companion names, no chat messages, no interest lists,
 *    no payment data. (`sanitizeProps` in track.ts enforces this at runtime too.)
 * 3. Changing a property shape means bumping EVENT_SCHEMA_VERSION.
 */

import type { HeroVariantId } from "@/config/experiments";
import type { OnboardingStepId, PersonalityId, StyleId } from "@/config/onboarding";
import type { PlanId } from "@/config/plans";
import type { OrbPalette } from "@/components/brand/companion-orb";

export const EVENT_SCHEMA_VERSION = 4;

export type CtaLocation = "nav" | "hero" | "pricing" | "final_cta" | "mobile_nav";
export type EntryPoint = CtaLocation | "direct";
export type DeviceType = "mobile" | "tablet" | "desktop";
export type PaywallSource = "onboarding" | "pricing_page";
export type CheckoutMode = "stripe_test" | "simulated";
/** Bounded failure reasons — never a raw error message, which could contain anything. */
export type CheckoutFailureReason =
  | "card_declined"
  | "session_expired"
  | "unavailable"
  | "server_error"
  | "network_error";

interface StepProps {
  step_id: OnboardingStepId;
  /** 0-based position in the funnel. */
  step_index: number;
  total_steps: number;
}

export interface AnalyticsEventMap {
  // Acquisition
  landing_page_viewed: { variant: HeroVariantId };
  experiment_exposed: { experiment_key: string; variant: HeroVariantId };
  cta_clicked: { location: CtaLocation; variant: HeroVariantId; plan_id?: PlanId };

  // Onboarding funnel
  onboarding_started: { entry_point: EntryPoint; intended_plan_id?: PlanId; resumed: boolean };
  onboarding_step_viewed: StepProps;
  onboarding_step_completed: StepProps & { time_on_step_ms: number; selection_count?: number };
  onboarding_step_back: { from_step_id: OnboardingStepId; to_step_id: OnboardingStepId };
  onboarding_validation_failed: { step_id: OnboardingStepId };
  onboarding_completed: { duration_ms: number; total_steps: number };
  companion_created: {
    personality: PersonalityId;
    communication_style: StyleId;
    palette: OrbPalette;
    /** Count only — which interests were chosen is a personal answer. */
    interest_count: number;
  };

  // Monetization
  paywall_viewed: { source: PaywallSource };
  plan_selected: { plan_id: PlanId; source: PaywallSource; preselected: boolean };
  checkout_started: { plan_id: PlanId; mode: CheckoutMode };
  checkout_failed: { plan_id: PlanId; reason: CheckoutFailureReason };
  checkout_canceled: { plan_id: PlanId; mode: CheckoutMode };
  /** Fired on the success page after the server verified the payment. */
  checkout_completed: { plan_id: PlanId; mode: CheckoutMode };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

/** Metadata attached to every event by track(). Anonymous by design. */
export interface EventContext {
  event_id: string;
  /** Random per-tab session ID. Not linked to any identity. */
  session_id: string;
  /** ISO 8601. */
  timestamp: string;
  path: string;
  device_type: DeviceType;
  /** Landing A/B variant from the assignment cookie, so every funnel step can be split by variant. */
  hero_variant: HeroVariantId | null;
  schema_version: number;
}

export interface AnalyticsRecord<E extends AnalyticsEventName = AnalyticsEventName> {
  name: E;
  props: AnalyticsEventMap[E];
  context: EventContext;
}
