import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingFlow, OnboardingSkeleton } from "@/components/onboarding/onboarding-flow";

export const metadata: Metadata = {
  title: "Create your companion",
  description: "Choose interests, personality, and style to shape your SoulSync companion.",
  robots: { index: false },
};

/**
 * The page shell stays a Server Component. The flow reads `?step=` with
 * useSearchParams, which requires a Suspense boundary for static prerendering.
 */
export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingSkeleton />}>
      <OnboardingFlow />
    </Suspense>
  );
}
