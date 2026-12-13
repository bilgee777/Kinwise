import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BillingShell, ModeNotice } from "@/components/billing/billing-shell";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { CompanionSummary } from "@/components/billing/companion-summary";
import { OrderSummary } from "@/components/billing/order-summary";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/layout";
import { annualSavingsPercent } from "@/config/plans";
import { getPaidPlan, parsePaidPlanId } from "@/lib/billing/plans";
import { getCheckoutMode } from "@/lib/billing/server";

export const metadata: Metadata = { title: "Checkout" };

/**
 * Review step before payment. The shell is prerendered; everything that
 * depends on `?plan=` streams in inside a Suspense boundary.
 */
export default function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  return (
    <BillingShell
      aside={
        <Link href="/pricing" className="text-sm text-muted transition-colors hover:text-ink">
          Compare plans
        </Link>
      }
    >
      <Container className="max-w-xl py-12 sm:py-16">
        <Suspense fallback={<p className="text-muted">Loading your plan…</p>}>
          <CheckoutContent searchParams={searchParams} />
        </Suspense>
      </Container>
    </BillingShell>
  );
}

async function CheckoutContent({ searchParams }: { searchParams: PageProps<"/checkout">["searchParams"] }) {
  const { plan: planParam } = await searchParams;
  const planId = parsePaidPlanId(planParam);

  if (!planId) {
    return (
      <div className="text-center">
        <h1 className="font-display text-4xl">Choose a plan first</h1>
        <p className="mt-3 text-muted">Pick a paid plan to continue, or start free with no checkout at all.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <ButtonLink href="/pricing" size="lg">
            See plans
          </ButtonLink>
          <ButtonLink href="/onboarding?from=direct" variant="secondary" size="lg">
            Start free
          </ButtonLink>
        </div>
      </div>
    );
  }

  const plan = getPaidPlan(planId);
  const mode = getCheckoutMode();
  const other = getPaidPlan(planId === "annual" ? "monthly" : "annual");

  return (
    <>
      <ModeNotice mode={mode} />
      <h1 className="mt-5 font-display text-4xl sm:text-5xl">Confirm your plan</h1>
      <div className="mt-6">
        <CompanionSummary fallback="Your companion will be ready for longer, unlimited conversations." />
      </div>
      <div className="mt-8">
        <OrderSummary plan={plan} />
      </div>
      <p className="mt-4 text-sm text-muted">
        {planId === "monthly" ? (
          <>
            Prefer to pay once a year?{" "}
            <Link href="/checkout?plan=annual" className="text-lavender underline-offset-4 hover:underline" data-testid="switch-plan">
              Switch to {other.name} and save {annualSavingsPercent()}%
            </Link>
          </>
        ) : (
          <>
            Want more flexibility?{" "}
            <Link href="/checkout?plan=monthly" className="text-lavender underline-offset-4 hover:underline" data-testid="switch-plan">
              Switch to {other.name}
            </Link>
          </>
        )}
      </p>
      <div className="mt-8">
        <CheckoutButton
          planId={planId}
          label={mode === "stripe_test" ? "Continue to secure payment" : "Continue to simulated payment"}
        />
      </div>
      <p className="mt-4 text-center text-xs text-subtle">
        {mode === "stripe_test"
          ? "You'll pay on Stripe's hosted page in test mode. Card details never touch SoulSync's servers."
          : "No payment provider is connected, so the next screen simulates one. Nothing is charged."}
      </p>
    </>
  );
}
