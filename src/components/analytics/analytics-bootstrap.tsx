"use client";

// Side-effect import: registers the consent-gated providers when this module loads,
// i.e. before any component on the page can track an event or read consent.
import "@/lib/analytics/providers";
import { useEffect } from "react";
import { initConsent } from "@/lib/consent/consent";

/** Wires analytics up once per page. Renders nothing. */
export function AnalyticsBootstrap() {
  useEffect(() => {
    initConsent();
  }, []);
  return null;
}
