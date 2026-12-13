import type { Metadata } from "next";
import { Suspense } from "react";
import { BillingShell } from "@/components/billing/billing-shell";
import { TrackOnce } from "@/components/billing/track-once";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/layout";
import { parsePaidPlanId } from "@/lib/billing/plans";
import { getCheckoutMode } from "@/lib/billing/server";

export const metadata: Metadata = { title: "Checkout canceled" };

export default function CheckoutCancelPage({ searchParams }: PageProps<"/checkout/cancel">) {
  return (
    <BillingShell>
      <Container className="max-w-xl py-12 text-center sm:py-16" data-testid="checkout-canceled">
        <h1 className="font-display text-4xl sm:text-5xl">No charge was made.</h1>
        <p className="mt-3 text-muted">Your companion is still saved. Come back whenever it feels right, or keep chatting on the free plan.</p>
        <Suspense fallback={null}>
          <CancelActions searchParams={searchParams} />
        </Suspense>
      </Container>
    </BillingShell>
  );
}

async function CancelActions({ searchParams }: { searchParams: PageProps<"/checkout/cancel">["searchParams"] }) {
  const { plan } = await searchParams;
  const planId = parsePaidPlanId(plan);

  return (
    <>
      {planId ? <TrackOnce event="checkout_canceled" props={{ plan_id: planId, mode: getCheckoutMode() }} /> : null}
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <ButtonLink href={planId ? `/checkout?plan=${planId}` : "/pricing"} size="lg" data-testid="cancel-retry">
          Return to checkout
        </ButtonLink>
        <ButtonLink href="/chat" variant="secondary" size="lg">
          Continue free
        </ButtonLink>
      </div>
    </>
  );
}
