"use client";

import { useEffect } from "react";
import { HERO_EXPERIMENT_KEY, type HeroVariantId } from "@/config/experiments";
import { track } from "@/lib/analytics/track";

const EXPOSED_FLAG = `soulsync:exposed:${HERO_EXPERIMENT_KEY}`;

/**
 * Emits `landing_page_viewed` on every load and `experiment_exposed` once
 * per session: exposure is the denominator of the A/B test, so counting a
 * reload twice would inflate it. Renders nothing.
 */
export function LandingViewTracker({ variant }: { variant: HeroVariantId }) {
  useEffect(() => {
    track("landing_page_viewed", { variant });

    let firstExposure = true;
    try {
      firstExposure = !window.sessionStorage.getItem(EXPOSED_FLAG);
      window.sessionStorage.setItem(EXPOSED_FLAG, variant);
    } catch {
      /* storage unavailable: count it */
    }
    if (firstExposure) track("experiment_exposed", { experiment_key: HERO_EXPERIMENT_KEY, variant });
  }, [variant]);
  return null;
}
