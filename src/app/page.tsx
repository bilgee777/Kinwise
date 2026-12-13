import { LandingPage } from "@/components/landing/landing-page";
import { DEFAULT_HERO_VARIANT } from "@/config/experiments";

/**
 * Fallback only. In normal operation src/proxy.ts rewrites "/" to the
 * visitor's variant (/lp/a or /lp/b) before this page is reached.
 */
export default function HomePage() {
  return <LandingPage variant={DEFAULT_HERO_VARIANT} />;
}
