"use client";

import { resetConsent } from "@/lib/consent/consent";

/** Footer link that lets people change their mind at any time. */
export function PrivacySettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} data-testid="privacy-settings" onClick={resetConsent}>
      Privacy settings
    </button>
  );
}
