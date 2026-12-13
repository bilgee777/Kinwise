import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3100);
// Optional: point at an existing Chrome/Chromium instead of `npx playwright install`.
const executablePath = process.env.PW_CHROMIUM_PATH;
const launchOptions = executablePath ? { executablePath } : undefined;

/**
 * Test-only secrets for the server under test. The webhook secret lets the
 * suite sign events exactly like Stripe does; checkout runs in simulated mode
 * because no STRIPE_SECRET_KEY is set. Never real values.
 */
export const E2E_WEBHOOK_SECRET = "whsec_e2e_test_only_not_a_real_secret";
export const E2E_DASHBOARD_KEY = "e2e-dashboard-key";

/**
 * Default browser state for every test: variant A and a recorded consent
 * decision (declined), so the suite is deterministic and the banner does not
 * cover the page. Specs that test assignment or consent opt out with
 * `test.use({ storageState: { cookies: [], origins: [] } })`.
 */
const baseURL = `http://localhost:${PORT}`;
export const DEFAULT_STORAGE_STATE = {
  cookies: [
    {
      name: "ss_exp_hero_headline_v1",
      value: "A",
      domain: "localhost",
      path: "/",
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: "Lax" as const,
    },
  ],
  origins: [
    {
      origin: baseURL,
      localStorage: [{ name: "soulsync:consent", value: JSON.stringify({ v: 1, analytics: false, at: "2026-01-01T00:00:00.000Z" }) }],
    },
  ],
};

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    storageState: DEFAULT_STORAGE_STATE,
    trace: "on-first-retry",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions } },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      STRIPE_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET,
      SIMULATED_CHECKOUT_SECRET: "e2e-simulated-checkout-secret-not-for-production",
      DASHBOARD_ACCESS_KEY: E2E_DASHBOARD_KEY,
    },
  },
});
