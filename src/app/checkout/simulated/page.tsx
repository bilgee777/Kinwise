import type { Metadata } from "next";
import { Suspense } from "react";
import { BillingShell, ModeNotice } from "@/components/billing/billing-shell";
import { SimulatedPaymentForm } from "@/components/billing/simulated-payment-form";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/layout";
import { getPaidPlan } from "@/lib/billing/plans";
import { readOpenSimulatedSession } from "@/lib/billing/server";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Simulated payment" };

/** Labeled stand-in for Stripe's hosted payment page (only when no Stripe keys are set). */
export default function SimulatedPaymentPage({ searchParams }: PageProps<"/checkout/simulated">) {
  return (
    <BillingShell>
      <Container className="max-w-md py-12 sm:py-16">
        <Suspense fallback={<p className="text-muted">Loading payment…</p>}>
          <SimulatedPayment searchParams={searchParams} />
        </Suspense>
      </Container>
    </BillingShell>
  );
}

async function SimulatedPayment({ searchParams }: { searchParams: PageProps<"/checkout/simulated">["searchParams"] }) {
  const { session: token } = await searchParams;
  const session = typeof token === "string" ? await readOpenSimulatedSession(token) : null;

  if (!session || typeof token !== "string") {
    return (
      <div className="text-center" data-testid="simulated-invalid">
        <h1 className="font-display text-4xl">This checkout has expired</h1>
        <p className="mt-3 text-muted">Checkout links are valid for 30 minutes. Nothing was charged.</p>
        <ButtonLink href="/pricing" size="lg" className="mt-8">
          Start again
        </ButtonLink>
      </div>
    );
  }

  const plan = getPaidPlan(session.planId);
  const amount = formatPrice(plan.priceCents);

  return (
    <>
      <ModeNotice mode="simulated" />
      <h1 className="mt-5 font-display text-4xl">Payment</h1>
      <p className="mt-3 text-muted">
        {plan.name} · <span className="text-ink">{amount}</span> per {plan.interval}
      </p>
      <SimulatedPaymentForm session={token} planId={plan.id} amountLabel={amount} />
    </>
  );
}
