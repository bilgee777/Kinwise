import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { parsePaidPlanId, type PaidPlanId } from "./plans";

/**
 * Simulated checkout sessions — the labeled fallback used when no Stripe
 * test keys are configured.
 *
 * A session is a signed token instead of a database row, so the flow works
 * the same on one server, many serverless instances, or with no database at
 * all. The success page still verifies it on the server: a token whose
 * signature, status, or expiry is wrong is rejected exactly like an unpaid
 * Stripe session would be.
 *
 *   token = base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload))
 */

export type SimulatedStatus = "open" | "paid";

export interface SimulatedSession {
  /** Stable ID shared by the open and paid tokens; used as the checkout session ID. */
  id: string;
  planId: PaidPlanId;
  status: SimulatedStatus;
  /** Issued at, epoch seconds. */
  iat: number;
}

/** An open session must be paid within 30 minutes, like a Stripe Checkout Session's default window is bounded. */
export const OPEN_TTL_SECONDS = 30 * 60;
/** A paid token only needs to survive the redirect and a few reloads of the success page. */
export const PAID_TTL_SECONDS = 24 * 60 * 60;

const PREFIX = "sim_";

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function newSimulatedSessionId(): string {
  return `${PREFIX}${randomBytes(12).toString("hex")}`;
}

export function isSimulatedToken(value: string): boolean {
  return value.includes(".") && !value.startsWith("cs_");
}

export function encodeSimulatedSession(session: SimulatedSession, secret: string): string {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/**
 * Returns the session only if the signature matches and it has not expired.
 * Never throws on malformed input: anything unexpected is simply invalid.
 */
export function decodeSimulatedSession(
  token: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): SimulatedSession | null {
  if (typeof token !== "string" || token.length > 1024) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(payload, secret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { id, planId, status, iat } = data as Record<string, unknown>;

  const plan = parsePaidPlanId(planId);
  if (typeof id !== "string" || !id.startsWith(PREFIX) || !plan) return null;
  if (status !== "open" && status !== "paid") return null;
  if (typeof iat !== "number" || !Number.isFinite(iat) || iat > nowSeconds + 60) return null;

  const ttl = status === "open" ? OPEN_TTL_SECONDS : PAID_TTL_SECONDS;
  if (nowSeconds - iat > ttl) return null;

  return { id, planId: plan, status, iat };
}
