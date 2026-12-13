import type { BillingRepository, SubscriptionRecord } from "./repository";

/**
 * The one place a completed checkout turns into a subscription.
 *
 * Called from the webhook (checkout.session.completed) AND from the success
 * page, because either can arrive first. Stripe's guidance is that this must
 * be safe to run several times, even concurrently, for the same session:
 * `recordCheckout` is keyed on checkout_session_id and never overwrites a
 * stored status, so repeated calls converge on one row.
 */
export async function fulfillCheckout(repo: BillingRepository, snapshot: SubscriptionRecord): Promise<SubscriptionRecord> {
  await repo.recordCheckout(snapshot);
  return (await repo.getSubscriptionBySession(snapshot.checkoutSessionId)) ?? snapshot;
}
