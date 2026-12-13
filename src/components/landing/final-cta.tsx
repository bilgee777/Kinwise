import { CompanionOrb } from "@/components/brand/companion-orb";
import { Container, Section } from "@/components/ui/layout";
import type { HeroVariantId } from "@/config/experiments";
import { onboardingHref } from "@/config/site";
import { TrackedCta } from "./tracked-cta";

export function FinalCta({ variant, label }: { variant: HeroVariantId; label: string }) {
  return (
    <Section aria-labelledby="final-cta-title" className="border-t border-line">
      <Container className="flex flex-col items-center text-center">
        <CompanionOrb palette="lavender" className="size-24" />
        <h2 id="final-cta-title" className="mt-8 max-w-2xl font-display text-5xl leading-[1.02] text-balance sm:text-6xl">
          Your companion is <em className="text-lavender">a few taps away.</em>
        </h2>
        <p className="mt-5 max-w-md text-lg text-muted">Free to start. Takes about two minutes.</p>
        <TrackedCta href={onboardingHref({ from: "final_cta" })} location="final_cta" experimentVariant={variant} size="lg" className="mt-9">
          {label}
          <span aria-hidden="true">→</span>
        </TrackedCta>
      </Container>
    </Section>
  );
}
