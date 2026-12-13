import "server-only";
import { siteConfig } from "@/config/site";
import { checkoutStatus } from "@/lib/billing/server";
import { chatMode } from "@/lib/chat/server";
import { liveDashboardEnabled } from "@/lib/dashboard/access";

/**
 * Deployment self-check for /api/health. It reports which mode every
 * integration runs in, so "is this real or simulated?" has one answer.
 *
 * Booleans and mode names only: a health endpoint is public, so it must never
 * echo a key, a key prefix or a key length.
 */
export interface HealthReport {
  status: "ok" | "degraded";
  /** Short commit SHA on Vercel, "local" elsewhere. */
  version: string;
  siteUrl: { value: string; isLocalhost: boolean };
  checkout: { mode: "stripe_test" | "simulated"; ready: boolean; problem?: string };
  chat: { mode: "openai" | "demo" };
  storage: { mode: "supabase" | "memory" };
  analytics: { ga4: boolean; amplitude: boolean; firstPartyCollector: true };
  dashboard: { liveDataEnabled: boolean };
  problems: string[];
}

const has = (name: string) => Boolean(process.env[name]?.trim());

export function buildHealthReport(): HealthReport {
  const checkout = checkoutStatus();
  const isLocalhost = new URL(siteConfig.url).hostname === "localhost";
  const isProduction = process.env.NODE_ENV === "production" && has("VERCEL");

  const problems: string[] = [];
  if (!checkout.ready) problems.push(`checkout: ${checkout.problem ?? "not configured"}`);
  if (isProduction && isLocalhost) problems.push("siteUrl: canonical URL resolves to localhost; set NEXT_PUBLIC_SITE_URL.");

  return {
    status: problems.length === 0 ? "ok" : "degraded",
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    siteUrl: { value: siteConfig.url, isLocalhost },
    checkout,
    chat: { mode: chatMode() },
    storage: { mode: has("NEXT_PUBLIC_SUPABASE_URL") && has("SUPABASE_SERVICE_ROLE_KEY") ? "supabase" : "memory" },
    analytics: {
      ga4: has("NEXT_PUBLIC_GA4_MEASUREMENT_ID"),
      amplitude: has("NEXT_PUBLIC_AMPLITUDE_API_KEY"),
      firstPartyCollector: true,
    },
    dashboard: { liveDataEnabled: liveDashboardEnabled() },
    problems,
  };
}
