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

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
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
    },
  },
});
