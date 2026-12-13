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
import { heroVariants, type HeroVariantId } from "@/config/experiments";

/** The full landing page for one experiment variant. Server Component. */
export function LandingPage({ variant }: { variant: HeroVariantId }) {
  const copy = heroVariants[variant];
  return (
    <div className="bg-aurora" data-variant={variant}>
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
