"use client";

import { ButtonLink } from "@/components/ui/button";
import type { PlanId } from "@/config/plans";
import { track } from "@/lib/analytics/track";

/**
 * Plan choice on the /pricing page. Paid plans go straight to checkout;
 * the free plan goes to onboarding, where the companion is created.
 */
export function PlanCta({ planId, label, highlighted }: { planId: PlanId; label: string; highlighted?: boolean }) {
  const href = planId === "free" ? "/onboarding?from=pricing&plan=free" : `/checkout?plan=${planId}`;
  return (
    <ButtonLink
      href={href}
      variant={highlighted ? "primary" : "secondary"}
      className="mt-8 w-full"
      data-testid={`pricing-cta-${planId}`}
      onClick={() => track("plan_selected", { plan_id: planId, source: "pricing_page", preselected: false })}
    >
      {label}
    </ButtonLink>
  );
}
