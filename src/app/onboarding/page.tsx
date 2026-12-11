import type { Metadata } from "next";
import Link from "next/link";
import { CompanionOrb } from "@/components/brand/companion-orb";
import { Logo } from "@/components/brand/logo";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/layout";

export const metadata: Metadata = {
  title: "Create your companion",
  robots: { index: false },
};

/** Placeholder route so landing CTAs resolve. Replaced by the onboarding funnel on Day 2. */
export default function OnboardingPlaceholder() {
  return (
    <main id="main" className="bg-aurora flex min-h-dvh items-center">
      <Container className="flex flex-col items-center py-20 text-center">
        <Logo />
        <CompanionOrb className="mt-12 size-28" />
        <h1 className="mt-8 font-display text-5xl">Onboarding is on its way.</h1>
        <p className="mt-4 max-w-md text-muted">
          The personalized onboarding funnel is the next milestone of this build (Day 2).
        </p>
        <Link href="/" className={buttonClasses({ variant: "secondary", size: "lg" }) + " mt-8"}>
          Back to home
        </Link>
      </Container>
    </main>
  );
}
