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

/** Entry point of the onboarding funnel (built on Day 2). */
export const ONBOARDING_PATH = "/onboarding";
