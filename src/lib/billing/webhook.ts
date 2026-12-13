import type Stripe from "stripe";
import { fulfillCheckout } from "./fulfillment";
import type { BillingRepository } from "./repository";
import { currentPeriodEndOf, snapshotFromCheckoutSession, toSubscriptionStatus } from "./stripe-mapping";

export type WebhookOutcome = "processed" | "ignored" | "duplicate";

/** Thrown when an event cannot be applied yet; the route answers 500 so Stripe retries. */
export class RetryableWebhookError extends Error {}

/**
 * Applies one verified Stripe event, exactly once.
 *
 * 1. Claim the event ID. If it was claimed before, this is a redelivery:
 *    acknowledge it without touching any data.
 * 2. Apply it.
 * 3. On failure, release the claim and rethrow, so Stripe's automatic retry
 *    gets processed instead of being mistaken for a duplicate.
 */
export async function processStripeEvent(repo: BillingRepository, event: Stripe.Event): Promise<WebhookOutcome> {
  const claimed = await repo.claimWebhookEvent(event.id, event.type);
  if (!claimed) return "duplicate";

  try {
    const outcome = await applyEvent(repo, event);
    await repo.markWebhookEventProcessed(event.id);
    return outcome;
  } catch (error) {
    await repo.releaseWebhookEvent(event.id);
    throw error;
  }
}

async function applyEvent(repo: BillingRepository, event: Stripe.Event): Promise<"processed" | "ignored"> {
  switch (event.type) {
    case "checkout.session.completed": {
      const snapshot = snapshotFromCheckoutSession(event.data.object);
      if (!snapshot) return "ignored";
      await fulfillCheckout(repo, snapshot);
      return "processed";
    }

    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed": {
      const snapshot = snapshotFromCheckoutSession(event.data.object);
      if (!snapshot) return "ignored";
      await fulfillCheckout(repo, snapshot);
      const status = event.type === "checkout.session.async_payment_succeeded" ? "active" : "incomplete_expired";
      await repo.updateStatusBySession(snapshot.checkoutSessionId, status);
      return "processed";
    }

    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      const status = toSubscriptionStatus(subscription.status);
      if (!status) return "ignored";
      const updated = await repo.updateSubscriptionByStripeId(subscription.id, {
        status,
        currentPeriodEnd: currentPeriodEndOf(subscription),
      });
      if (updated) return "processed";
      // Stripe does not guarantee event order. If this subscription came from
      // our checkout but checkout.session.completed hasn't landed yet, retry later.
      if (subscription.metadata?.plan_id) {
        throw new RetryableWebhookError(`Subscription ${subscription.id} not recorded yet`);
      }
      return "ignored";
    }

    default:
      return "ignored";
  }
}
