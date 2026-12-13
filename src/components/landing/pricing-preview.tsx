import Link from "next/link";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { Reveal } from "@/components/ui/reveal";
import type { HeroVariantId } from "@/config/experiments";
import { annualSavingsPercent, monthlyEquivalentCents, plans, type Plan } from "@/config/plans";
import { onboardingHref } from "@/config/site";
import { cn, formatPrice } from "@/lib/utils";
import { TrackedCta } from "./tracked-cta";

export function PriceLine({ plan }: { plan: Plan }) {
  if (plan.priceCents === 0) {
    return (
      <p className="mt-6 flex items-baseline gap-1">
        <span className="font-display text-5xl">$0</span>
        <span className="text-muted">forever</span>
      </p>
    );
  }
  return (
    <div className="mt-6">
      <p className="flex items-baseline gap-1">
        <span className="font-display text-5xl">{formatPrice(monthlyEquivalentCents(plan))}</span>
        <span className="text-muted">/ month</span>
      </p>
      <p className="mt-1 text-sm text-subtle">
        {plan.interval === "year" ? `Billed ${formatPrice(plan.priceCents)} once a year` : "Billed monthly"}
      </p>
    </div>
  );
}

export function PricingPreview({ variant }: { variant: HeroVariantId }) {
  const savings = annualSavingsPercent();

  return (
    <Section id="pricing" aria-labelledby="pricing-title" className="border-t border-line">
      <Container>
        <SectionHeading
          id="pricing-title"
          eyebrow="Pricing"
          align="center"
          title="Start free. Upgrade when it feels right."
          description={`Transparent prices, no hidden fees. The annual plan saves ${savings}% compared to paying monthly.`}
        />

        <ul className="mt-14 grid gap-5 lg:grid-cols-3">
          {plans.map((plan, i) => (
            <li key={plan.id}>
              <Reveal delay={i * 0.06} className="h-full">
                <article
                  aria-labelledby={`plan-${plan.id}`}
                  className={cn(
                    "relative flex h-full flex-col rounded-(--radius-card) border p-7",
                    plan.highlighted
                      ? "border-lavender/60 bg-surface-raised shadow-[0_20px_60px_-30px_rgb(139_108_255/0.8)]"
                      : "border-line bg-surface/50",
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 id={`plan-${plan.id}`} className="text-lg font-medium">
                      {plan.name}
                    </h3>
                    {plan.badge ? (
                      <span className="rounded-full bg-lavender px-2.5 py-0.5 text-xs font-medium text-night">
                        {plan.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm text-muted">{plan.description}</p>
                  <PriceLine plan={plan} />
                  <ul className="mt-7 flex-1 space-y-3 text-sm">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-3">
                        <svg viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 text-lavender" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                          <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <TrackedCta
                    href={onboardingHref({ from: "pricing", plan: plan.id })}
                    location="pricing"
                    experimentVariant={variant}
                    planId={plan.id}
                    variant={plan.highlighted ? "primary" : "secondary"}
                    className="mt-8 w-full"
                    aria-label={plan.priceCents === 0 ? "Start with the Free plan" : `Choose ${plan.name}`}
                  >
                    {plan.priceCents === 0 ? "Start free" : `Choose ${plan.name}`}
                  </TrackedCta>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-center">
          <Link href="/pricing" className="text-sm text-lavender underline-offset-4 hover:underline" data-testid="compare-plans-link">
            Compare every feature <span aria-hidden="true">→</span>
          </Link>
        </p>
        <p className="mt-4 text-center text-sm text-subtle">
          Demo pricing. Payments run in Stripe test mode — no real charges are made.
        </p>
      </Container>
    </Section>
  );
}
