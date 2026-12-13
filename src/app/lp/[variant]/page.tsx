import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LandingPage } from "@/components/landing/landing-page";
import { HERO_VARIANTS } from "@/config/experiments";
import { parseVariant } from "@/lib/experiments/assignment";

/**
 * Rewrite target for the landing A/B test (see src/proxy.ts). Each variant is
 * prerendered at build time; visitors always see this page at "/".
 */
export function generateStaticParams() {
  return HERO_VARIANTS.map((v) => ({ variant: v.toLowerCase() }));
}

export const metadata: Metadata = {
  // Both variants are the same page for search engines.
  alternates: { canonical: "/" },
};

export default async function VariantLandingPage({ params }: PageProps<"/lp/[variant]">) {
  const { variant: raw } = await params;
  const variant = parseVariant(raw);
  if (!variant || raw !== variant.toLowerCase()) notFound();
  return <LandingPage variant={variant} />;
}
