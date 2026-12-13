import { BillingConfigError, completeSimulatedCheckout, readOpenSimulatedSession } from "@/lib/billing/server";
import { isSameOrigin, jsonError, readJsonBody } from "@/lib/http/request";

/**
 * POST /api/checkout/simulated  { session, outcome: "success" | "decline" }
 *
 * Stands in for Stripe's hosted payment page when no Stripe keys are set.
 * "decline" mirrors Stripe's declined test card so the failure path can be
 * exercised end to end. Disabled (404) whenever real Stripe is configured.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "forbidden", "Cross-site request rejected.");

  const body = (await readJsonBody(request)) as { session?: unknown; outcome?: unknown } | null;
  const token = typeof body?.session === "string" ? body.session : "";
  const outcome = body?.outcome;
  if (outcome !== "success" && outcome !== "decline") {
    return jsonError(400, "invalid_outcome", "Unknown payment outcome.");
  }

  try {
    const session = await readOpenSimulatedSession(token);
    if (!session) return jsonError(404, "session_not_found", "This checkout session is invalid or has expired.");

    if (outcome === "decline") {
      return jsonError(402, "card_declined", "Your card was declined. No charge was made.");
    }

    const completed = await completeSimulatedCheckout(token);
    if (!completed) return jsonError(404, "session_not_found", "This checkout session is invalid or has expired.");
    return Response.json({ url: completed.url }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof BillingConfigError) return jsonError(503, "checkout_unavailable", error.message);
    console.error("[checkout/simulated] failed:", error);
    return jsonError(500, "checkout_failed", "Something went wrong. No charge was made.");
  }
}
