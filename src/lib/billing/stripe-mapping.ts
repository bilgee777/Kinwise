import type Stripe from "stripe";
import { parsePaidPlanId } from "./plans";
import { SUBSCRIPTION_STATUSES, type SubscriptionRecord, type SubscriptionStatus } from "./repository";

/**
 * Pure translations from Stripe objects to our records. No API calls, so the
 * webhook works from the signed event payload alone and is fully unit-testable.
 */

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

export function toSubscriptionStatus(value: string | null | undefined): SubscriptionStatus | null {
  return SUBSCRIPTION_STATUSES.find((s) => s === value) ?? null;
}

/** True once Stripe considers the checkout paid for (or free, e.g. a 100% coupon). */
export function isCheckoutPaid(session: Pick<Stripe.Checkout.Session, "status" | "payment_status">): boolean {
  return session.status === "complete" && (session.payment_status === "paid" || session.payment_status === "no_payment_required");
}

/**
 * Builds the record to store for a completed Checkout Session, or null when
 * the session is not one of ours (wrong mode or unknown plan metadata).
 */
export function snapshotFromCheckoutSession(session: Stripe.Checkout.Session): SubscriptionRecord | null {
  const planId = parsePaidPlanId(session.metadata?.plan_id);
  if (session.mode !== "subscription" || !planId || session.status !== "complete") return null;

  return {
    checkoutSessionId: session.id,
    planId,
    mode: "stripe_test",
    // Delayed payment methods complete the session before the money arrives.
    status: isCheckoutPaid(session) ? "active" : "incomplete",
    stripeCustomerId: idOf(session.customer),
    stripeSubscriptionId: idOf(session.subscription),
    currentPeriodEnd: null,
  };
}

/** Current period end of a subscription (stored per item in current API versions). */
export function currentPeriodEndOf(subscription: Stripe.Subscription): string | null {
  const ends = subscription.items.data.map((item) => item.current_period_end).filter((n) => typeof n === "number");
  if (ends.length === 0) return null;
  return new Date(Math.min(...ends) * 1000).toISOString();
}
