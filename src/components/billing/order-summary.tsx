import type { Plan } from "@/config/plans";
import { formatPrice } from "@/lib/utils";

const CHECK = (
  <svg viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 text-lavender" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** What the visitor is about to pay for, in plain numbers. */
export function OrderSummary({ plan }: { plan: Plan }) {
  const period = plan.interval === "year" ? "year" : "month";
  return (
    <section aria-labelledby="order-title" className="rounded-(--radius-card) border border-line bg-surface/60 p-6">
      <h2 id="order-title" className="text-sm font-medium text-muted">
        Order summary
      </h2>
      <div className="mt-4 flex items-baseline justify-between gap-4" data-testid="checkout-plan">
        <p className="text-lg font-medium">{plan.name}</p>
        <p className="text-lg">
          {formatPrice(plan.priceCents)} <span className="text-sm text-muted">/ {period}</span>
        </p>
      </div>
      <ul className="mt-5 space-y-2.5 text-sm">
        {plan.features.map((feature) => (
          <li key={feature} className="flex gap-3">
            {CHECK}
            {feature}
          </li>
        ))}
      </ul>
      <dl className="mt-6 space-y-2 border-t border-line pt-4 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Billed</dt>
          <dd>{plan.interval === "year" ? "Once a year" : "Every month"}</dd>
        </div>
        <div className="flex justify-between gap-4 text-base font-medium">
          <dt>Due today</dt>
          <dd data-testid="checkout-total">{formatPrice(plan.priceCents)}</dd>
        </div>
      </dl>
    </section>
  );
}
