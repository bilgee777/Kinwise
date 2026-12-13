import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke suite: critical journeys against ANY deployment, production included.
 *
 *   SMOKE_BASE_URL=https://soulsync-ai-lilac.vercel.app npm run test:smoke
 *
 * Without SMOKE_BASE_URL it builds nothing and starts the local production
 * server (`npm run build` first), like the E2E suite.
 *
 * Rules that keep it safe to run against production:
 *  - read-only: it never completes a payment or writes a subscription;
 *  - analytics consent is DECLINED in every context, so no smoke traffic ends
 *    up in the real event store, GA4 or Amplitude;
 *  - at most one chat message per run (it may cost one model call).
 */
const remote = process.env.SMOKE_BASE_URL?.replace(/\/$/, "");
const PORT = Number(process.env.PORT ?? 3100);
const baseURL = remote ?? `http://localhost:${PORT}`;

const executablePath = process.env.PW_CHROMIUM_PATH;
const launchOptions = executablePath ? { executablePath } : undefined;

export const SMOKE_STORAGE_STATE = {
  cookies: [],
  origins: [
    {
      origin: baseURL,
      localStorage: [{ name: "soulsync:consent", value: JSON.stringify({ v: 1, analytics: false, at: "2026-01-01T00:00:00.000Z" }) }],
    },
  ],
};

export default defineConfig({
  testDir: "./tests/smoke",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: remote ? 1 : 0, // the network to a remote deployment can blip
  reporter: process.env.CI ? "github" : "list",
  timeout: 45_000,
  use: {
    baseURL,
    storageState: SMOKE_STORAGE_STATE,
    trace: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions } },
  ],
  webServer: remote
    ? undefined
    : {
        command: `npm run start -- -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
        env: { SIMULATED_CHECKOUT_SECRET: "smoke-simulated-checkout-secret-not-for-production" },
      },
});
