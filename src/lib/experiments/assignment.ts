import { HERO_VARIANTS, type HeroVariantId } from "@/config/experiments";

/**
 * Variant assignment helpers. Framework-free and runtime-agnostic (uses Web
 * Crypto), so the same code runs in proxy.ts, the browser and unit tests.
 */

/** Accepts "A"/"B" in any case; anything else is not a variant. */
export function parseVariant(value: string | null | undefined): HeroVariantId | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  return HERO_VARIANTS.find((v) => v === upper) ?? null;
}

/**
 * Unbiased 50/50 draw. `random` is injectable for tests; by default it uses
 * crypto.getRandomValues, never Math.random.
 */
export function assignVariant(random: () => number = cryptoRandom): HeroVariantId {
  return random() < 0.5 ? "A" : "B";
}

function cryptoRandom(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}

/** Path of the statically prerendered landing page for a variant. */
export function variantPath(variant: HeroVariantId): string {
  return `/lp/${variant.toLowerCase()}`;
}

export interface AssignmentDecision {
  variant: HeroVariantId;
  /** True when the cookie must be (re)written. */
  setCookie: boolean;
  source: "forced" | "cookie" | "new";
}

/**
 * Decides the variant for a request:
 *  1. `?variant=` override (QA, demos, E2E) — also persisted
 *  2. existing cookie — returning visitors keep their variant
 *  3. new random assignment
 */
export function decideVariant(
  forcedParam: string | null,
  cookieValue: string | undefined,
  random?: () => number,
): AssignmentDecision {
  const existing = parseVariant(cookieValue);
  const forced = parseVariant(forcedParam);
  if (forced) return { variant: forced, setCookie: forced !== existing, source: "forced" };
  if (existing) return { variant: existing, setCookie: false, source: "cookie" };
  return { variant: assignVariant(random), setCookie: true, source: "new" };
}

/** Browser helper: the visitor's current variant, for attributing conversion events. */
export function readVariantCookie(cookieName: string): HeroVariantId | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${cookieName}=`));
  return parseVariant(match?.split("=")[1]);
}
