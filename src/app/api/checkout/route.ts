import { parsePaidPlanId } from "@/lib/billing/plans";
import { BillingConfigError, startCheckout } from "@/lib/billing/server";
import { isSameOrigin, jsonError, publicOrigin, readJsonBody } from "@/lib/http/request";

/**
 * POST /api/checkout  { planId: "monthly" | "annual" }
 * → 200 { url, mode }   where to send the browser next
 *
 * mode "stripe_test": a Stripe Checkout Session (test keys only)
 * mode "simulated":   the labeled fallback when no Stripe keys are configured
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "forbidden", "Cross-site request rejected.");

  const body = await readJsonBody(request);
  const planId = parsePaidPlanId((body as { planId?: unknown } | null)?.planId);
  if (!planId) return jsonError(400, "invalid_plan", "Choose the monthly or annual plan.");

  try {
    const checkout = await startCheckout(planId, publicOrigin(request));
    return Response.json(checkout, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof BillingConfigError) {
      console.error("[checkout] configuration error:", error.message);
      return jsonError(503, "checkout_unavailable", "Checkout is not configured correctly.");
    }
    console.error("[checkout] failed to start:", error);
    return jsonError(502, "checkout_failed", "We couldn't start checkout. Please try again.");
  }
}
