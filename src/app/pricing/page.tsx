import type { Metadata } from "next";
import Link from "next/link";
import { BillingShell } from "@/components/billing/billing-shell";
import { TrackOnce } from "@/components/billing/track-once";
import { PriceLine } from "@/components/landing/pricing-preview";
import { ComparisonTable } from "@/components/pricing/comparison-table";
import { PlanCta } from "@/components/pricing/plan-cta";
import { Container, SectionHeading } from "@/components/ui/layout";
import { billingFaq } from "@/config/plan-comparison";
import { annualSavingsPercent, plans } from "@/config/plans";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Plans and pricing",
  description: "Compare SoulSync's Free, Plus Monthly and Plus Annual plans side by side.",
  alternates: { canonical: "/pricing" },
};

/** Full paywall: plan cards, a feature-by-feature comparison, and billing answers. Fully static. */
export default function PricingPage() {
  return (
    <BillingShell
      aside={
        <Link href="/" className="text-sm text-muted transition-colors hover:text-ink">
          Back to home
        </Link>
      }
    >
      <TrackOnce event="paywall_viewed" props={{ source: "pricing_page" }} />
      <Container className="py-14 sm:py-20">
        <SectionHeading
          eyebrow="Plans"
          align="center"
          title={
            <>
              Pick the plan that fits <em className="text-lavender">your</em> rhythm.
            </>
          }
          description={`Start free and upgrade only if you want more. Annual saves ${annualSavingsPercent()}% compared to paying monthly.`}
        />

        <ul className="mt-14 grid gap-5 lg:grid-cols-3">
          {plans.map((plan) => (
            <li key={plan.id}>
              <article
                aria-labelledby={`pricing-${plan.id}`}
                className={cn(
                  "relative flex h-full flex-col rounded-(--radius-card) border p-7",
                  plan.highlighted
                    ? "border-lavender/60 bg-surface-raised shadow-[0_20px_60px_-30px_rgb(139_108_255/0.8)]"
                    : "border-line bg-surface/50",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 id={`pricing-${plan.id}`} className="text-lg font-medium">
                    {plan.name}
                  </h2>
                  {plan.badge ? (
                    <span className="rounded-full bg-lavender px-2.5 py-0.5 text-xs font-medium text-night">{plan.badge}</span>
                  ) : null}
                </div>
                <p className="mt-2 flex-1 text-sm text-muted">{plan.description}</p>
                <PriceLine plan={plan} />
                <PlanCta
                  planId={plan.id}
                  highlighted={plan.highlighted}
                  label={plan.priceCents === 0 ? "Start free" : `Choose ${plan.name}`}
                />
              </article>
            </li>
          ))}
        </ul>

        <section aria-labelledby="compare-title" className="mt-20">
          <h2 id="compare-title" className="font-display text-3xl sm:text-4xl">
            Compare every feature
          </h2>
          <div className="mt-6">
            <ComparisonTable />
          </div>
        </section>

        <section aria-labelledby="billing-faq-title" className="mt-20 max-w-3xl">
          <h2 id="billing-faq-title" className="font-display text-3xl sm:text-4xl">
            Billing questions
          </h2>
          <div className="mt-6 divide-y divide-line border-y border-line">
            {billingFaq.map((item) => (
              <details key={item.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {item.question}
                  <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-muted">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <p className="mt-12 text-center text-sm text-subtle">
          Demo pricing. Payments run in Stripe test mode — no real charges are made.
        </p>
      </Container>
    </BillingShell>
  );
}
