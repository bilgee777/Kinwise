import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { fulfillCheckout } from "./fulfillment";
import { parsePaidPlanId } from "./plans";
import { createMemoryRepository, type BillingRepository, type SubscriptionRecord } from "./repository";
import {
  decodeSimulatedSession,
  encodeSimulatedSession,
  newSimulatedSessionId,
  OPEN_TTL_SECONDS,
  type SimulatedSession,
} from "./simulated-session";
import { processStripeEvent, RetryableWebhookError } from "./webhook";

const SECRET = "test-secret-that-is-long-enough-123456";
const NOW = 1_800_000_000;

// ---------- helpers ----------

function session(overrides: Partial<SimulatedSession> = {}): SimulatedSession {
  return { id: newSimulatedSessionId(), planId: "annual", status: "open", iat: NOW, ...overrides };
}

function checkoutEvent(
  overrides: Record<string, unknown> = {},
  { id = `evt_${Math.random().toString(36).slice(2)}`, type = "checkout.session.completed" } = {},
): Stripe.Event {
  return {
    id,
    object: "event",
    type,
    data: {
      object: {
        id: "cs_test_123",
        object: "checkout.session",
        mode: "subscription",
        status: "complete",
        payment_status: "paid",
        customer: "cus_1",
        subscription: "sub_1",
        metadata: { plan_id: "monthly" },
        ...overrides,
      },
    },
  } as unknown as Stripe.Event;
}

function subscriptionEvent(
  status: string,
  {
    id = `evt_${Math.random().toString(36).slice(2)}`,
    subId = "sub_1",
    metadata = { plan_id: "monthly" } as Record<string, string>,
    type = "customer.subscription.updated",
  } = {},
): Stripe.Event {
  return {
    id,
    object: "event",
    type,
    data: {
      object: {
        id: subId,
        object: "subscription",
        status,
        metadata,
        items: { data: [{ current_period_end: NOW + 86_400 }] },
      },
    },
  } as unknown as Stripe.Event;
}

const baseRecord: SubscriptionRecord = {
  checkoutSessionId: "cs_test_123",
  planId: "monthly",
  mode: "stripe_test",
  status: "active",
  stripeCustomerId: null,
  stripeSubscriptionId: null,
  currentPeriodEnd: null,
};

// ---------- tests ----------

describe("parsePaidPlanId", () => {
  it("accepts paid plans only", () => {
    expect(parsePaidPlanId("monthly")).toBe("monthly");
    expect(parsePaidPlanId("annual")).toBe("annual");
    expect(parsePaidPlanId("free")).toBeNull();
    expect(parsePaidPlanId("ANNUAL")).toBeNull();
    expect(parsePaidPlanId(undefined)).toBeNull();
    expect(parsePaidPlanId({ toString: () => "annual" })).toBeNull();
  });
});

describe("simulated sessions", () => {
  it("round-trips a signed session", () => {
    const s = session();
    expect(decodeSimulatedSession(encodeSimulatedSession(s, SECRET), SECRET, NOW)).toEqual(s);
  });

  it("rejects a token signed with another secret", () => {
    expect(decodeSimulatedSession(encodeSimulatedSession(session(), "another-secret-0000000000000000000"), SECRET, NOW)).toBeNull();
  });

  it("rejects a tampered payload (e.g. flipping open → paid)", () => {
    const token = encodeSimulatedSession(session(), SECRET);
    const [, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...session(), status: "paid" })).toString("base64url");
    expect(decodeSimulatedSession(`${forged}.${signature}`, SECRET, NOW)).toBeNull();
  });

  it("expires open sessions after the TTL but keeps paid ones longer", () => {
    const open = encodeSimulatedSession(session(), SECRET);
    expect(decodeSimulatedSession(open, SECRET, NOW + OPEN_TTL_SECONDS)).not.toBeNull();
    expect(decodeSimulatedSession(open, SECRET, NOW + OPEN_TTL_SECONDS + 1)).toBeNull();

    const paid = encodeSimulatedSession(session({ status: "paid" }), SECRET);
    expect(decodeSimulatedSession(paid, SECRET, NOW + OPEN_TTL_SECONDS + 1)).not.toBeNull();
  });

  it("rejects malformed tokens without throwing", () => {
    for (const bad of ["", ".", "abc", "a.b.c", "%%%.###", "x".repeat(5000)]) {
      expect(decodeSimulatedSession(bad, SECRET, NOW)).toBeNull();
    }
  });

  it("rejects sessions issued in the future or for an unknown plan", () => {
    expect(decodeSimulatedSession(encodeSimulatedSession(session({ iat: NOW + 3600 }), SECRET), SECRET, NOW)).toBeNull();
    const freePlan = { ...session(), planId: "free" } as unknown as SimulatedSession;
    expect(decodeSimulatedSession(encodeSimulatedSession(freePlan, SECRET), SECRET, NOW)).toBeNull();
  });
});

describe("fulfillCheckout", () => {
  it("is idempotent: repeated calls keep one row", async () => {
    const repo = createMemoryRepository();
    await fulfillCheckout(repo, baseRecord);
    await fulfillCheckout(repo, baseRecord);
    expect(repo.subscriptions.size).toBe(1);
  });

  it("never revives a canceled subscription, but fills in missing Stripe IDs", async () => {
    const repo = createMemoryRepository();
    await fulfillCheckout(repo, baseRecord);
    await repo.updateStatusBySession(baseRecord.checkoutSessionId, "canceled");

    const stored = await fulfillCheckout(repo, { ...baseRecord, stripeSubscriptionId: "sub_9" });
    expect(stored.status).toBe("canceled");
    expect(stored.stripeSubscriptionId).toBe("sub_9");
  });
});

describe("processStripeEvent", () => {
  it("records a subscription from checkout.session.completed", async () => {
    const repo = createMemoryRepository();
    expect(await processStripeEvent(repo, checkoutEvent())).toBe("processed");
    expect(await repo.getSubscriptionBySession("cs_test_123")).toMatchObject({
      planId: "monthly",
      mode: "stripe_test",
      status: "active",
      stripeCustomerId: "cus_1",
      stripeSubscriptionId: "sub_1",
    });
  });

  it("acknowledges a redelivered event without applying it twice", async () => {
    const repo = createMemoryRepository();
    const event = checkoutEvent({}, { id: "evt_same" });
    expect(await processStripeEvent(repo, event)).toBe("processed");
    await repo.updateStatusBySession("cs_test_123", "canceled");

    expect(await processStripeEvent(repo, event)).toBe("duplicate");
    expect(repo.subscriptions.size).toBe(1);
    expect((await repo.getSubscriptionBySession("cs_test_123"))?.status).toBe("canceled");
  });

  it("releases the claim when processing fails, so Stripe's retry is processed", async () => {
    const repo = createMemoryRepository();
    let failOnce = true;
    const flaky: BillingRepository = {
      ...repo,
      async recordCheckout(record) {
        if (failOnce) {
          failOnce = false;
          throw new Error("database unavailable");
        }
        return repo.recordCheckout(record);
      },
    };
    const event = checkoutEvent({}, { id: "evt_retry" });

    await expect(processStripeEvent(flaky, event)).rejects.toThrow("database unavailable");
    expect(await processStripeEvent(flaky, event)).toBe("processed");
    expect(repo.subscriptions.size).toBe(1);
  });

  it("ignores sessions that are not ours", async () => {
    const repo = createMemoryRepository();
    expect(await processStripeEvent(repo, checkoutEvent({ mode: "payment" }))).toBe("ignored");
    expect(await processStripeEvent(repo, checkoutEvent({ metadata: { plan_id: "free" } }))).toBe("ignored");
    expect(await processStripeEvent(repo, checkoutEvent({ metadata: null }))).toBe("ignored");
    expect(await processStripeEvent(repo, subscriptionEvent("active", { type: "invoice.paid" }))).toBe("ignored");
    expect(repo.subscriptions.size).toBe(0);
  });

  it("marks delayed payments incomplete until async_payment_succeeded", async () => {
    const repo = createMemoryRepository();
    await processStripeEvent(repo, checkoutEvent({ payment_status: "unpaid" }));
    expect((await repo.getSubscriptionBySession("cs_test_123"))?.status).toBe("incomplete");

    await processStripeEvent(repo, checkoutEvent({ payment_status: "paid" }, { type: "checkout.session.async_payment_succeeded" }));
    expect((await repo.getSubscriptionBySession("cs_test_123"))?.status).toBe("active");
  });

  it("applies subscription status changes and period end", async () => {
    const repo = createMemoryRepository();
    await processStripeEvent(repo, checkoutEvent());
    expect(await processStripeEvent(repo, subscriptionEvent("past_due"))).toBe("processed");
    expect(await repo.getSubscriptionBySession("cs_test_123")).toMatchObject({
      status: "past_due",
      currentPeriodEnd: new Date((NOW + 86_400) * 1000).toISOString(),
    });

    await processStripeEvent(repo, subscriptionEvent("canceled", { type: "customer.subscription.deleted" }));
    expect((await repo.getSubscriptionBySession("cs_test_123"))?.status).toBe("canceled");
  });

  it("asks Stripe to retry an out-of-order subscription event, and ignores foreign ones", async () => {
    const repo = createMemoryRepository();
    const early = subscriptionEvent("active", { id: "evt_early" });
    await expect(processStripeEvent(repo, early)).rejects.toBeInstanceOf(RetryableWebhookError);

    // After checkout lands, the retried delivery succeeds (claim was released).
    await processStripeEvent(repo, checkoutEvent());
    expect(await processStripeEvent(repo, early)).toBe("processed");

    expect(await processStripeEvent(repo, subscriptionEvent("active", { subId: "sub_other", metadata: {} }))).toBe("ignored");
  });
});

describe("webhook signature verification (Stripe SDK)", () => {
  const secret = "whsec_test_secret";
  const payload = JSON.stringify(checkoutEvent({}, { id: "evt_signed" }));

  it("accepts a correctly signed raw body", () => {
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(Stripe.webhooks.constructEvent(payload, header, secret).id).toBe("evt_signed");
  });

  it("rejects a modified body, a wrong secret, and a stale timestamp", () => {
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(() => Stripe.webhooks.constructEvent(payload.replace("monthly", "annual"), header, secret)).toThrow();
    expect(() => Stripe.webhooks.constructEvent(payload, header, "whsec_other")).toThrow();

    const stale = Stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp: Math.floor(Date.now() / 1000) - 3600 });
    expect(() => Stripe.webhooks.constructEvent(payload, stale, secret)).toThrow();
  });
});
