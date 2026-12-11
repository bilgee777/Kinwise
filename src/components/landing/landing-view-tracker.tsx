"use client";

import { useEffect } from "react";
import type { HeroVariantId } from "@/config/experiments";
import { track } from "@/lib/analytics/track";

/** Emits `landing_page_viewed` once per page load. Renders nothing. */
export function LandingViewTracker({ variant }: { variant: HeroVariantId }) {
  useEffect(() => {
    track("landing_page_viewed", { variant });
  }, [variant]);
  return null;
}
