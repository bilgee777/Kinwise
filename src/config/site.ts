export const siteConfig = {
  name: "SoulSync",
  fullName: "SoulSync AI",
  tagline: "An AI companion that learns how you like to talk.",
  description:
    "SoulSync is an AI companion you shape yourself — choose its personality, voice, and style, then talk any time. A portfolio project exploring web funnels, experimentation, and growth analytics.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  author: "Bilge Korkmaz",
  disclaimer:
    "SoulSync AI is an independent portfolio project. It is not affiliated with, endorsed by, or connected to Replika or Luka, Inc.",
} as const;

export const navLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#privacy", label: "Privacy" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
] as const;

/** Entry point of the onboarding funnel. */
export const ONBOARDING_PATH = "/onboarding";

/**
 * Builds an onboarding link that carries attribution (`from`) and an optional
 * preselected plan. `from` feeds `onboarding_started.entry_point`, so the
 * dashboard can compare which landing CTA produces the best onboarding starts.
 */
export function onboardingHref({ from, plan }: { from: string; plan?: string }): string {
  const params = new URLSearchParams({ from });
  if (plan) params.set("plan", plan);
  return `${ONBOARDING_PATH}?${params.toString()}`;
}
