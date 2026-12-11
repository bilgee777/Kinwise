/**
 * Experiment definitions. Day 1 only defines the copy for each variant;
 * the assignment engine (cookie-based, 50/50, persistent) is built on Day 4.
 * Keeping copy here means the Hero component stays presentation-only.
 */

export type HeroVariantId = "A" | "B";

export interface HeroCopy {
  eyebrow: string;
  headline: { lead: string; emphasis: string };
  subheadline: string;
  cta: string;
}

export const HERO_EXPERIMENT_KEY = "hero_headline_v1";

export const heroVariants: Record<HeroVariantId, HeroCopy> = {
  // Variant A — emotion-focused headline, personalized CTA
  A: {
    eyebrow: "Your AI companion",
    headline: { lead: "Someone who's always", emphasis: "glad you're here." },
    subheadline:
      "Shape a companion with the personality and voice that feel right to you. Talk through your day, your ideas, or nothing in particular.",
    cta: "Create my companion",
  },
  // Variant B — benefit-focused headline, alternative CTA
  B: {
    eyebrow: "Your AI companion",
    headline: { lead: "Conversations that", emphasis: "fit the way you think." },
    subheadline:
      "Pick a personality, set the tone, and get a companion that remembers context and responds in your style — in under two minutes.",
    cta: "Start for free",
  },
};

export const DEFAULT_HERO_VARIANT: HeroVariantId = "A";
