"use client";

import { CompanionOrb } from "@/components/brand/companion-orb";
import { useOnboardingState } from "@/lib/onboarding/store";

/**
 * Personal touch on the paywall: shows the companion the visitor just made.
 * The name stays in the browser (localStorage) — it is never sent anywhere.
 */
export function CompanionSummary({ fallback }: { fallback: string }) {
  const state = useOnboardingState();
  const name = state?.companionName.trim();

  return (
    <div className="flex items-center gap-4">
      <CompanionOrb palette={state?.palette ?? "lavender"} className="size-14 shrink-0" />
      <p className="text-sm text-muted">
        {name ? (
          <>
            <span className="text-ink">{name}</span> is ready for longer, unlimited conversations.
          </>
        ) : (
          fallback
        )}
      </p>
    </div>
  );
}
