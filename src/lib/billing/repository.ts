import type { CheckoutMode, PaidPlanId } from "./plans";

/**
 * Storage boundary for billing. Two implementations:
 *  - Supabase Postgres (supabase-repository.ts) when credentials are configured
 *  - in-memory (below) for local development, tests, and the keyless demo
 * Everything above this interface is storage-agnostic and unit-tested.
 */

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "unpaid"
  | "canceled"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

export const SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "paused",
];

export interface SubscriptionRecord {
  checkoutSessionId: string;
  planId: PaidPlanId;
  mode: CheckoutMode;
  status: SubscriptionStatus;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  /** ISO 8601, when known. */
  currentPeriodEnd: string | null;
}

export interface SubscriptionStatusUpdate {
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
}

export interface BillingRepository {
  readonly kind: "supabase" | "memory";
  /**
   * Records a completed checkout. Idempotent: if the session is already stored,
   * only missing Stripe IDs are filled in — the status is never overwritten,
   * so reloading the success page cannot revive a subscription that a later
   * webhook marked as canceled.
   */
  recordCheckout(record: SubscriptionRecord): Promise<void>;
  getSubscriptionBySession(checkoutSessionId: string): Promise<SubscriptionRecord | null>;
  /** Explicit status change for a known checkout session (e.g. delayed payment succeeded). */
  updateStatusBySession(checkoutSessionId: string, status: SubscriptionStatus): Promise<boolean>;
  /** Returns false when no subscription with this Stripe ID is stored yet. */
  updateSubscriptionByStripeId(stripeSubscriptionId: string, update: SubscriptionStatusUpdate): Promise<boolean>;

  /**
   * Claims a webhook event for processing. Returns false if it was already
   * claimed, which means this delivery is a duplicate and must not be re-applied.
   */
  claimWebhookEvent(eventId: string, type: string): Promise<boolean>;
  markWebhookEventProcessed(eventId: string): Promise<void>;
  /** Removes a claim after processing failed, so Stripe's retry is processed again. */
  releaseWebhookEvent(eventId: string): Promise<void>;
}

export function createMemoryRepository(): BillingRepository & { readonly subscriptions: Map<string, SubscriptionRecord> } {
  const subscriptions = new Map<string, SubscriptionRecord>();
  const events = new Map<string, { type: string; processed: boolean }>();

  return {
    kind: "memory",
    subscriptions,
    async recordCheckout(record) {
      const existing = subscriptions.get(record.checkoutSessionId);
      if (!existing) {
        subscriptions.set(record.checkoutSessionId, { ...record });
        return;
      }
      subscriptions.set(record.checkoutSessionId, {
        ...existing,
        stripeCustomerId: existing.stripeCustomerId ?? record.stripeCustomerId,
        stripeSubscriptionId: existing.stripeSubscriptionId ?? record.stripeSubscriptionId,
        currentPeriodEnd: existing.currentPeriodEnd ?? record.currentPeriodEnd,
      });
    },
    async updateStatusBySession(id, status) {
      const existing = subscriptions.get(id);
      if (!existing) return false;
      subscriptions.set(id, { ...existing, status });
      return true;
    },
    async getSubscriptionBySession(id) {
      return subscriptions.get(id) ?? null;
    },
    async updateSubscriptionByStripeId(stripeId, update) {
      for (const [key, sub] of subscriptions) {
        if (sub.stripeSubscriptionId === stripeId) {
          subscriptions.set(key, { ...sub, status: update.status, currentPeriodEnd: update.currentPeriodEnd ?? sub.currentPeriodEnd });
          return true;
        }
      }
      return false;
    },
    async claimWebhookEvent(eventId, type) {
      if (events.has(eventId)) return false;
      events.set(eventId, { type, processed: false });
      return true;
    },
    async markWebhookEventProcessed(eventId) {
      const event = events.get(eventId);
      if (event) event.processed = true;
    },
    async releaseWebhookEvent(eventId) {
      events.delete(eventId);
    },
  };
}
