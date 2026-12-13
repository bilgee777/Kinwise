import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSiteUrl } from "@/config/site";

vi.mock("server-only", () => ({}));

const SECRET_VALUE = "a-very-secret-simulated-checkout-value-0123456789";

async function report() {
  vi.resetModules();
  const { buildHealthReport } = await import("./report");
  return buildHealthReport();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("resolveSiteUrl", () => {
  it("prefers the explicit NEXT_PUBLIC_SITE_URL", () => {
    expect(
      resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://soulsync.example/", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" }),
    ).toBe("https://soulsync.example");
  });

  it("falls back to Vercel's production host with https", () => {
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "soulsync-ai-lilac.vercel.app" })).toBe(
      "https://soulsync-ai-lilac.vercel.app",
    );
  });

  it("ignores invalid values instead of crashing the build", () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "not a url", VERCEL_PROJECT_PRODUCTION_URL: "" })).toBe(
      "http://localhost:3000",
    );
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "javascript:alert(1)" })).toBe("http://localhost:3000");
  });

  it("uses localhost when nothing is configured", () => {
    expect(resolveSiteUrl({})).toBe("http://localhost:3000");
  });
});

describe("buildHealthReport", () => {
  it("is degraded when production has no simulated checkout secret", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("SIMULATED_CHECKOUT_SECRET", "");
    const r = await report();
    expect(r.status).toBe("degraded");
    expect(r.checkout).toMatchObject({ mode: "simulated", ready: false });
    expect(r.problems.join(" ")).toContain("SIMULATED_CHECKOUT_SECRET");
  });

  it("is ok with a secret and never echoes it", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("SIMULATED_CHECKOUT_SECRET", SECRET_VALUE);
    vi.stubEnv("OPENAI_API_KEY", "sk-proj-should-not-appear");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://soulsync.example");
    const r = await report();
    expect(r.status).toBe("ok");
    expect(r.checkout).toEqual({ mode: "simulated", ready: true });
    expect(r.chat.mode).toBe("openai");
    expect(r.siteUrl).toEqual({ value: "https://soulsync.example", isLocalhost: false });
    const json = JSON.stringify(r);
    expect(json).not.toContain(SECRET_VALUE);
    expect(json).not.toContain("sk-proj");
  });

  it("flags a live Stripe key as a configuration problem", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_nope");
    const r = await report();
    expect(r.checkout).toMatchObject({ mode: "stripe_test", ready: false });
    expect(r.status).toBe("degraded");
  });

  it("flags a localhost canonical URL on a Vercel production deploy", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("SIMULATED_CHECKOUT_SECRET", SECRET_VALUE);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    const r = await report();
    expect(r.siteUrl.isLocalhost).toBe(true);
    expect(r.problems.some((p) => p.startsWith("siteUrl"))).toBe(true);
  });
});
