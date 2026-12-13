import { constructWebhookEvent, getBillingRepository, getWebhookSecret } from "@/lib/billing/server";
import { processStripeEvent } from "@/lib/billing/webhook";

/**
 * POST /api/webhooks/stripe
 *
 * 1. Verify the Stripe-Signature header against the RAW body (re-serialized
 *    JSON would not match the signature).
 * 2. Process the event exactly once (claim table, see lib/billing/webhook.ts).
 * 3. 2xx tells Stripe to stop retrying; 5xx makes it retry with backoff.
 */
export async function POST(request: Request) {
  const secret = getWebhookSecret();
  if (!secret) {
    return Response.json({ error: "webhooks_not_configured" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "missing_signature" }, { status: 400 });

  const rawBody = await request.text();
  let event;
  try {
    event = constructWebhookEvent(rawBody, signature, secret);
  } catch {
    // Do not echo details: they would help someone probing the endpoint.
    return Response.json({ error: "invalid_signature" }, { status: 400 });
  }

  try {
    const outcome = await processStripeEvent(getBillingRepository(), event);
    return Response.json({ received: true, outcome });
  } catch (error) {
    console.error(`[webhook] ${event.type} ${event.id} failed:`, error);
    return Response.json({ error: "processing_failed" }, { status: 500 });
  }
}
