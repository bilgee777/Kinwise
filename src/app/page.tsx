import { Faq } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { FinalCta } from "@/components/landing/final-cta";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { LandingViewTracker } from "@/components/landing/landing-view-tracker";
import { PricingPreview } from "@/components/landing/pricing-preview";
import { Privacy } from "@/components/landing/privacy";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { DEFAULT_HERO_VARIANT, heroVariants } from "@/config/experiments";

export default function HomePage() {
  // Day 4 replaces this constant with a persistent, cookie-based 50/50 assignment.
  const variant = DEFAULT_HERO_VARIANT;
  const copy = heroVariants[variant];

  return (
    <div className="bg-aurora">
      <LandingViewTracker variant={variant} />
      <SiteHeader variant={variant} />
      <main id="main">
        <Hero copy={copy} variant={variant} />
        <HowItWorks />
        <Features />
        <Privacy />
        <PricingPreview variant={variant} />
        <Faq />
        <FinalCta variant={variant} label={copy.cta} />
      </main>
      <SiteFooter />
    </div>
  );
}
