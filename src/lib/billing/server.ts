import "server-only";
import { io } from "next/cache";
import Stripe from "stripe";
import { createMemoryRepository, type BillingRepository, type SubscriptionRecord } from "./repository";
import { fulfillCheckout } from "./fulfillment";
import { getPaidPlan, type CheckoutMode, type PaidPlanId } from "./plans";
import {
  decodeSimulatedSession,
  encodeSimulatedSession,
  isSimulatedToken,
  newSimulatedSessionId,
  type SimulatedSession,
} from "./simulated-session";
import { isCheckoutPaid, snapshotFromCheckoutSession } from "./stripe-mapping";
import { createSupabaseRepository } from "./supabase-repository";

/**
 * Server-side billing entry points. Every integration has a labeled fallback:
 *
 * | Configured                         | Behaviour                                   |
 * | ---------------------------------- | ------------------------------------------- |
 * | STRIPE_SECRET_KEY (sk_test_) + prices | Real Stripe Checkout in test mode         |
 * | nothing                            | Simulated checkout (signed sessions)        |
 * | Supabase URL + service role key    | Subscriptions stored in Postgres            |
 * | nothing                            | In-memory store (lost on restart)           |
 */

export class BillingConfigError extends Error {}

// ---------- Configuration ----------

interface StripeConfig {
  secretKey: string;
  prices: Record<PaidPlanId, string>;
}

function readStripeConfig(): StripeConfig | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  // This is a portfolio demo: refuse anything that could move real money.
  if (!secretKey.startsWith("sk_test_")) {
    throw new BillingConfigError("STRIPE_SECRET_KEY must be a test-mode key (sk_test_...).");
  }
  const monthly = process.env.STRIPE_PRICE_MONTHLY?.trim();
  const annual = process.env.STRIPE_PRICE_ANNUAL?.trim();
  if (!monthly || !annual) {
    throw new BillingConfigError("STRIPE_PRICE_MONTHLY and STRIPE_PRICE_ANNUAL are required with STRIPE_SECRET_KEY.");
  }
  return { secretKey, prices: { monthly, annual } };
}

export function getCheckoutMode(): CheckoutMode {
  return readStripeConfig() ? "stripe_test" : "simulated";
}

export interface CheckoutStatus {
  mode: CheckoutMode;
  /** false when POST /api/checkout would answer 503 checkout_unavailable. */
  ready: boolean;
  /** Human-readable configuration problem. Never contains a secret value. */
  problem?: string;
}

/**
 * Whether checkout can start right now, using the exact checks
 * `startCheckout` runs. Powers /api/health so a misconfigured deployment is
 * visible before a visitor reaches the payment step.
 */
export function checkoutStatus(): CheckoutStatus {
  // Stripe keys present means Stripe mode, even if they are incomplete.
  const mode: CheckoutMode = process.env.STRIPE_SECRET_KEY?.trim() ? "stripe_test" : "simulated";
  try {
    readStripeConfig();
    if (mode === "simulated") simulationSecret();
    return { mode, ready: true };
  } catch (error) {
    if (error instanceof BillingConfigError) return { mode, ready: false, problem: error.message };
    throw error;
  }
}

let stripeClient: Stripe | null = null;
function getStripe(config: StripeConfig): Stripe {
  stripeClient ??= new Stripe(config.secretKey, { maxNetworkRetries: 2, timeout: 15_000 });
  return stripeClient;
}

/**
 * Secret for signing simulated sessions. Production must set it explicitly so
 * every server instance agrees on it; development falls back to a fixed value.
 */
function simulationSecret(): string {
  const secret = process.env.SIMULATED_CHECKOUT_SECRET?.trim();
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new BillingConfigError("Set SIMULATED_CHECKOUT_SECRET (32+ characters) to enable simulated checkout in production.");
  }
  return "soulsync-local-development-simulation-secret";
}

// One repository per server process. Kept on globalThis so every route
// bundle shares the same in-memory store during development and tests.
const globalForBilling = globalThis as typeof globalThis & { __soulsyncBillingRepo?: BillingRepository };

export function getBillingRepository(): BillingRepository {
  if (!globalForBilling.__soulsyncBillingRepo) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    globalForBilling.__soulsyncBillingRepo = url && key ? createSupabaseRepository(url, key) : createMemoryRepository();
  }
  return globalForBilling.__soulsyncBillingRepo;
}

// ---------- Checkout ----------

export interface CheckoutStart {
  mode: CheckoutMode;
  url: string;
}

/** Creates a checkout for a paid plan and returns where to send the browser. */
export async function startCheckout(planId: PaidPlanId, origin: string): Promise<CheckoutStart> {
  const config = readStripeConfig();
  getPaidPlan(planId); // asserts the plan exists in config

  if (!config) {
    const session: SimulatedSession = {
      id: newSimulatedSessionId(),
      planId,
      status: "open",
      iat: Math.floor(Date.now() / 1000),
    };
    const token = encodeSimulatedSession(session, simulationSecret());
    return { mode: "simulated", url: `/checkout/simulated?session=${encodeURIComponent(token)}` };
  }

  const session = await getStripe(config).checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: config.prices[planId], quantity: 1 }],
    success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/checkout/cancel?plan=${planId}`,
    metadata: { plan_id: planId },
    subscription_data: { metadata: { plan_id: planId } },
    allow_promotion_codes: false,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return { mode: "stripe_test", url: session.url };
}

/** Reads an open simulated session (for the simulated payment page). */
export async function readOpenSimulatedSession(token: string): Promise<SimulatedSession | null> {
  // Expiry depends on the current time: never evaluate it into a prerender.
  await io();
  if (getCheckoutMode() !== "simulated") return null;
  const session = decodeSimulatedSession(token, simulationSecret());
  return session?.status === "open" ? session : null;
}

/**
 * Completes a simulated payment: records the subscription and returns the
 * success URL carrying a "paid" token. Never available when Stripe is
 * configured, so it cannot be used to skip a real (test) payment.
 */
export async function completeSimulatedCheckout(token: string): Promise<{ url: string; planId: PaidPlanId } | null> {
  const open = await readOpenSimulatedSession(token);
  if (!open) return null;

  const paid: SimulatedSession = { ...open, status: "paid", iat: Math.floor(Date.now() / 1000) };
  await fulfillCheckout(getBillingRepository(), simulatedSnapshot(paid));
  const paidToken = encodeSimulatedSession(paid, simulationSecret());
  return { url: `/checkout/success?session_id=${encodeURIComponent(paidToken)}`, planId: open.planId };
}

function simulatedSnapshot(session: SimulatedSession): SubscriptionRecord {
  return {
    checkoutSessionId: session.id,
    planId: session.planId,
    mode: "simulated",
    status: "active",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
  };
}

export type VerifiedCheckout =
  | { ok: true; subscription: SubscriptionRecord }
  | { ok: false; reason: "invalid_session" | "not_paid" };

/**
 * Server-side verification for the success page. The query string is never
 * trusted: a Stripe session is re-fetched from Stripe, a simulated one must
 * carry a valid signature. Verified sessions are fulfilled (idempotently),
 * in case the webhook has not arrived yet.
 */
export async function verifyCheckout(sessionId: string): Promise<VerifiedCheckout> {
  await io(); // request-time only: reads the clock, Stripe and the database
  const repo = getBillingRepository();
  const config = readStripeConfig();

  if (config && sessionId.startsWith("cs_test_")) {
    let session: Stripe.Checkout.Session;
    try {
      session = await getStripe(config).checkout.sessions.retrieve(sessionId);
    } catch {
      return { ok: false, reason: "invalid_session" };
    }
    const snapshot = snapshotFromCheckoutSession(session);
    if (!snapshot) return { ok: false, reason: "invalid_session" };
    if (!isCheckoutPaid(session)) return { ok: false, reason: "not_paid" };
    return { ok: true, subscription: await fulfillCheckout(repo, snapshot) };
  }

  if (!config && isSimulatedToken(sessionId)) {
    const session = decodeSimulatedSession(sessionId, simulationSecret());
    if (!session) return { ok: false, reason: "invalid_session" };
    if (session.status !== "paid") return { ok: false, reason: "not_paid" };
    return { ok: true, subscription: await fulfillCheckout(repo, simulatedSnapshot(session)) };
  }

  return { ok: false, reason: "invalid_session" };
}

// ---------- Webhooks ----------

export function getWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
}

/** Verifies the Stripe-Signature header against the raw body. Throws if invalid. */
export function constructWebhookEvent(rawBody: string, signature: string, secret: string): Stripe.Event {
  return Stripe.webhooks.constructEvent(rawBody, signature, secret);
}
