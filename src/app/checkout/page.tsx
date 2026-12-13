import type { Metadata } from "next";
import { Suspense } from "react";
import { ComingSoon } from "@/components/ui/coming-soon";
import { plans } from "@/config/plans";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

/**
 * Placeholder until Stripe test-mode checkout lands on Day 3.
 * The shell is prerendered; only the plan summary reads `searchParams`,
 * so it streams in inside its own Suspense boundary.
 */
export default function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  return (
    <ComingSoon title="Checkout is almost here." milestone="Day 3" backHref="/onboarding?step=plan" backLabel="Back to plans">
      <Suspense fallback={<p>Loading your plan…</p>}>
        <PlanSummary searchParams={searchParams} />
      </Suspense>
    </ComingSoon>
  );
}

async function PlanSummary({ searchParams }: { searchParams: PageProps<"/checkout">["searchParams"] }) {
  const { plan: planParam } = await searchParams;
  const plan = plans.find((p) => p.id === planParam && p.priceCents > 0);

  if (!plan) return <p>Choose a plan to continue. Stripe test-mode checkout is the next milestone.</p>;
  return (
    <p data-testid="checkout-plan">
      You chose <strong className="text-ink">{plan.name}</strong> ({formatPrice(plan.priceCents)} per {plan.interval}).
      Stripe test-mode checkout is the next milestone. No payment will be taken.
    </p>
  );
}
