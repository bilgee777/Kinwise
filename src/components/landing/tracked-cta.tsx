"use client";

import type { ComponentProps } from "react";
import { ButtonLink } from "@/components/ui/button";
import type { HeroVariantId } from "@/config/experiments";
import type { PlanId } from "@/config/plans";
import type { CtaLocation } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";

type TrackedCtaProps = ComponentProps<typeof ButtonLink> & {
  location: CtaLocation;
  /** Experiment variant the visitor saw (not the button style). */
  experimentVariant: HeroVariantId;
  planId?: PlanId;
};

/**
 * A link-styled CTA that emits `cta_clicked` before navigating.
 * Keeps landing sections as Server Components: only this small leaf ships JS.
 */
export function TrackedCta({ location, experimentVariant, planId, onClick, ...props }: TrackedCtaProps) {
  return (
    <ButtonLink
      {...props}
      onClick={(event) => {
        track("cta_clicked", {
          location,
          variant: experimentVariant,
          ...(planId ? { plan_id: planId } : {}),
        });
        onClick?.(event);
      }}
    />
  );
}
