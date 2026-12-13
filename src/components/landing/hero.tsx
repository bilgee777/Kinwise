import { Container } from "@/components/ui/layout";
import { Reveal } from "@/components/ui/reveal";
import type { HeroCopy, HeroVariantId } from "@/config/experiments";
import { onboardingHref } from "@/config/site";
import { CompanionPreview } from "./companion-preview";
import { TrackedCta } from "./tracked-cta";

interface HeroProps {
  copy: HeroCopy;
  variant: HeroVariantId;
}

export function Hero({ copy, variant }: HeroProps) {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden pt-32 pb-20 sm:pt-40 sm:pb-28">
      <Container className="grid items-center gap-14 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm text-muted">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            {copy.eyebrow}
          </p>
          <h1
            id="hero-title"
            data-testid="hero-headline"
            className="mt-6 font-display text-[3.25rem] leading-[0.98] tracking-tight text-balance sm:text-7xl"
          >
            {copy.headline.lead} <em className="text-lavender">{copy.headline.emphasis}</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted text-pretty sm:text-xl">{copy.subheadline}</p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
            <TrackedCta href={onboardingHref({ from: "hero" })} location="hero" experimentVariant={variant} size="lg" data-testid="hero-cta">
              {copy.cta}
              <span aria-hidden="true">→</span>
            </TrackedCta>
            <a href="#how-it-works" className="px-2 py-3 text-center text-muted transition-colors hover:text-ink">
              See how it works
            </a>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-subtle">
            {["Free plan available", "No card needed to start", "Chats never used for ads"].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <span className="size-1 rounded-full bg-lavender/70" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <Reveal delay={0.15}>
          <CompanionPreview />
        </Reveal>
      </Container>
    </section>
  );
}
