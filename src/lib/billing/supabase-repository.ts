import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { BillingRepository, SubscriptionRecord, SubscriptionStatus } from "./repository";

/**
 * Supabase Postgres implementation of BillingRepository.
 * Uses the service-role key (server only); the tables have RLS enabled with
 * no policies, so nothing is reachable with the public anon key.
 * Schema: supabase/migrations/20261213000000_billing.sql
 */

interface SubscriptionRow {
  checkout_session_id: string;
  plan_id: SubscriptionRecord["planId"];
  mode: SubscriptionRecord["mode"];
  status: SubscriptionStatus;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
}

const UNIQUE_VIOLATION = "23505";

function toRow(r: SubscriptionRecord): SubscriptionRow {
  return {
    checkout_session_id: r.checkoutSessionId,
    plan_id: r.planId,
    mode: r.mode,
    status: r.status,
    stripe_customer_id: r.stripeCustomerId,
    stripe_subscription_id: r.stripeSubscriptionId,
    current_period_end: r.currentPeriodEnd,
  };
}

function fromRow(r: SubscriptionRow): SubscriptionRecord {
  return {
    checkoutSessionId: r.checkout_session_id,
    planId: r.plan_id,
    mode: r.mode,
    status: r.status,
    stripeCustomerId: r.stripe_customer_id,
    stripeSubscriptionId: r.stripe_subscription_id,
    currentPeriodEnd: r.current_period_end,
  };
}

function check(error: { message: string } | null, action: string): void {
  if (error) throw new Error(`Supabase ${action} failed: ${error.message}`);
}

export function createSupabaseRepository(url: string, serviceRoleKey: string): BillingRepository {
  const db: SupabaseClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const subscriptions = () => db.from("subscriptions");

  return {
    kind: "supabase",

    async recordCheckout(record) {
      // INSERT ... ON CONFLICT (checkout_session_id) DO NOTHING — never overwrites status.
      const { error } = await subscriptions().upsert(toRow(record), {
        onConflict: "checkout_session_id",
        ignoreDuplicates: true,
      });
      check(error, "recordCheckout");

      // Fill Stripe IDs that an earlier, less complete snapshot did not have.
      for (const [column, value] of [
        ["stripe_customer_id", record.stripeCustomerId],
        ["stripe_subscription_id", record.stripeSubscriptionId],
        ["current_period_end", record.currentPeriodEnd],
      ] as const) {
        if (!value) continue;
        const { error: fillError } = await subscriptions()
          .update({ [column]: value })
          .eq("checkout_session_id", record.checkoutSessionId)
          .is(column, null);
        check(fillError, `recordCheckout(${column})`);
      }
    },

    async getSubscriptionBySession(checkoutSessionId) {
      const { data, error } = await subscriptions()
        .select("checkout_session_id, plan_id, mode, status, stripe_customer_id, stripe_subscription_id, current_period_end")
        .eq("checkout_session_id", checkoutSessionId)
        .maybeSingle<SubscriptionRow>();
      check(error, "getSubscriptionBySession");
      return data ? fromRow(data) : null;
    },

    async updateStatusBySession(checkoutSessionId, status) {
      const { data, error } = await subscriptions()
        .update({ status })
        .eq("checkout_session_id", checkoutSessionId)
        .select("checkout_session_id");
      check(error, "updateStatusBySession");
      return (data?.length ?? 0) > 0;
    },

    async updateSubscriptionByStripeId(stripeSubscriptionId, update) {
      const patch: Partial<SubscriptionRow> = { status: update.status };
      if (update.currentPeriodEnd) patch.current_period_end = update.currentPeriodEnd;
      const { data, error } = await subscriptions()
        .update(patch)
        .eq("stripe_subscription_id", stripeSubscriptionId)
        .select("checkout_session_id");
      check(error, "updateSubscriptionByStripeId");
      return (data?.length ?? 0) > 0;
    },

    async claimWebhookEvent(eventId, type) {
      const { error } = await db.from("stripe_webhook_events").insert({ id: eventId, type });
      if (error?.code === UNIQUE_VIOLATION) return false;
      check(error, "claimWebhookEvent");
      return true;
    },

    async markWebhookEventProcessed(eventId) {
      const { error } = await db
        .from("stripe_webhook_events")
        .update({ processed_at: new Date().toISOString() })
        .eq("id", eventId);
      check(error, "markWebhookEventProcessed");
    },

    async releaseWebhookEvent(eventId) {
      const { error } = await db.from("stripe_webhook_events").delete().eq("id", eventId).is("processed_at", null);
      check(error, "releaseWebhookEvent");
    },
  };
}
