import type { Metadata } from "next";
import { Suspense } from "react";
import { BillingShell, ModeNotice } from "@/components/billing/billing-shell";
import { CompanionSummary } from "@/components/billing/companion-summary";
import { TrackOnce } from "@/components/billing/track-once";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/layout";
import { getPaidPlan } from "@/lib/billing/plans";
import { verifyCheckout } from "@/lib/billing/server";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Welcome to Plus" };

export default function CheckoutSuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  return (
    <BillingShell>
      <Container className="max-w-xl py-12 text-center sm:py-16">
        <Suspense fallback={<p className="text-muted">Confirming your payment…</p>}>
          <SuccessContent searchParams={searchParams} />
        </Suspense>
      </Container>
    </BillingShell>
  );
}

/**
 * The URL alone proves nothing: the session is verified on the server
 * (re-fetched from Stripe, or its signature checked in simulated mode)
 * before anything is shown as paid.
 */
async function SuccessContent({ searchParams }: { searchParams: PageProps<"/checkout/success">["searchParams"] }) {
  const { session_id: sessionId } = await searchParams;
  const result = typeof sessionId === "string" && sessionId ? await verifyCheckout(sessionId) : null;

  if (!result?.ok) {
    const pending = result?.reason === "not_paid";
    return (
      <div data-testid="checkout-unverified">
        <h1 className="font-display text-4xl">{pending ? "Your payment is still processing" : "We couldn't confirm this payment"}</h1>
        <p className="mt-3 text-muted">
          {pending
            ? "Some payment methods take a little longer. Your plan activates as soon as the payment clears."
            : "This confirmation link is invalid or has expired. If you completed a payment, it is still safe: no plan is activated without a verified payment."}
        </p>
        <ButtonLink href="/pricing" size="lg" className="mt-8">
          Back to plans
        </ButtonLink>
      </div>
    );
  }

  const { subscription } = result;
  const plan = getPaidPlan(subscription.planId);

  return (
    <div data-testid="checkout-success">
      <TrackOnce
        event="checkout_completed"
        props={{ plan_id: subscription.planId, mode: subscription.mode }}
        onceKey={subscription.checkoutSessionId}
      />
      <ModeNotice mode={subscription.mode} className="mx-auto" />
      <h1 className="mt-5 font-display text-5xl text-balance">You&apos;re on {plan.name}.</h1>
      <p className="mt-4 text-muted">
        {formatPrice(plan.priceCents)} per {plan.interval}
        {subscription.mode === "simulated" ? " — simulated, nothing was charged." : " — Stripe test mode, no real charge."}
      </p>
      <div className="mx-auto mt-8 flex max-w-sm justify-center text-left">
        <CompanionSummary fallback="Unlimited conversations are unlocked." />
      </div>
      <ButtonLink href="/chat" size="lg" className="mt-10" data-testid="start-chatting">
        Start chatting
      </ButtonLink>
    </div>
  );
}
