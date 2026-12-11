/**
 * Single source of truth for subscription plans.
 * The landing page, paywall, and checkout (Day 3) all read from here,
 * so prices can never drift between pages.
 * Amounts are stored in cents to avoid floating-point rounding errors.
 */

export type PlanId = "free" | "monthly" | "annual";
export type BillingInterval = "month" | "year" | null;

export interface Plan {
  id: PlanId;
  name: string;
  description: string;
  /** Price per billing interval, in cents. */
  priceCents: number;
  interval: BillingInterval;
  features: readonly string[];
  highlighted?: boolean;
  /** Short label such as "Best value". Must be factual, not a fabricated stat. */
  badge?: string;
}

export const plans: readonly Plan[] = [
  {
    id: "free",
    name: "Free",
    description: "Meet your companion and see if it clicks.",
    priceCents: 0,
    interval: null,
    features: [
      "One personalized companion",
      "30 messages per day",
      "Core personality presets",
    ],
  },
  {
    id: "monthly",
    name: "Plus Monthly",
    description: "Unlimited conversations, cancel any time.",
    priceCents: 1299,
    interval: "month",
    features: [
      "Unlimited messages",
      "All personalities and styles",
      "Longer conversation memory",
      "Priority response speed",
    ],
  },
  {
    id: "annual",
    name: "Plus Annual",
    description: "Everything in Plus, billed once a year.",
    priceCents: 6999,
    interval: "year",
    features: [
      "Everything in Plus Monthly",
      "Two companions",
      "Early access to new features",
    ],
    highlighted: true,
    badge: "Best value",
  },
] as const;

/** Effective monthly price of a plan in cents (annual ÷ 12, rounded). */
export function monthlyEquivalentCents(plan: Plan): number {
  if (plan.interval === "year") return Math.round(plan.priceCents / 12);
  return plan.priceCents;
}

/** Percentage saved by the annual plan compared to paying monthly for 12 months. */
export function annualSavingsPercent(): number {
  const monthly = plans.find((p) => p.id === "monthly");
  const annual = plans.find((p) => p.id === "annual");
  if (!monthly || !annual) return 0;
  const yearlyAtMonthly = monthly.priceCents * 12;
  return Math.round(((yearlyAtMonthly - annual.priceCents) / yearlyAtMonthly) * 100);
}
