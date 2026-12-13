const LOCAL_SITE_URL = "http://localhost:3000";

/**
 * Canonical origin used for metadata, sitemap and robots.
 *
 * 1. NEXT_PUBLIC_SITE_URL — explicit, wins everywhere (custom domain).
 * 2. VERCEL_PROJECT_PRODUCTION_URL — set by Vercel at build and run time on
 *    every deployment (host only, no scheme). Previews also point at
 *    production, which is what canonical URLs should do.
 * 3. localhost — local development.
 *
 * Invalid values are ignored rather than crashing the build with `new URL()`.
 */
export function resolveSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const candidates = [explicit, vercelHost ? `https://${vercelHost}` : undefined];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
    } catch {
      // try the next candidate
    }
  }
  return LOCAL_SITE_URL;
}

export const siteConfig = {
  name: "SoulSync",
  fullName: "SoulSync AI",
  tagline: "An AI companion that learns how you like to talk.",
  description:
    "SoulSync is an AI companion you shape yourself — choose its personality, voice, and style, then talk any time. A portfolio project exploring web funnels, experimentation, and growth analytics.",
  url: resolveSiteUrl(),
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
