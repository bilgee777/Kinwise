import { plans, type Plan, type PlanId } from "@/config/plans";

/** Plans that go through checkout. The free plan never does. */
export type PaidPlanId = Exclude<PlanId, "free">;
export const PAID_PLAN_IDS = ["monthly", "annual"] as const satisfies readonly PaidPlanId[];

export type CheckoutMode = "stripe_test" | "simulated";

/** Narrows untrusted input (query string, JSON body, Stripe metadata) to a paid plan. */
export function parsePaidPlanId(value: unknown): PaidPlanId | null {
  return PAID_PLAN_IDS.find((id) => id === value) ?? null;
}

export function getPaidPlan(id: PaidPlanId): Plan {
  const plan = plans.find((p) => p.id === id);
  if (!plan) throw new Error(`Unknown plan: ${id}`);
  return plan;
}
