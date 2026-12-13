import { expect, test } from "@playwright/test";

/**
 * Day 5 regressions:
 *  - wide tables made mobile Chrome widen the layout viewport (pages zoomed out);
 *  - the consent banner is server-rendered, so it must be visible for new
 *    visitors and hidden for returning ones before any JavaScript runs.
 */

test.describe("Layout", () => {
  for (const path of ["/", "/pricing", "/dashboard", "/onboarding", "/chat", "/checkout?plan=monthly"]) {
    test(`${path} fits the viewport`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const { layout, visual } = await page.evaluate(() => ({ layout: window.innerWidth, visual: window.visualViewport?.width ?? 0 }));
      expect(layout).toBe(page.viewportSize()?.width);
      expect(Math.round(visual)).toBe(page.viewportSize()?.width);
    });
  }
});

test.describe("Consent banner before JavaScript", () => {
  // Block the app's JS so only the HTML and the inline pre-paint script run.
  test.beforeEach(async ({ page }) => {
    await page.route("**/_next/static/chunks/*.js", (route) => route.abort());
  });

  test("is visible for a new visitor", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.route("**/_next/static/chunks/*.js", (route) => route.abort());
    await page.goto("/pricing");
    await expect(page.getByTestId("consent-banner")).toBeVisible();
    await context.close();
  });

  test("is hidden for a returning visitor", async ({ page }) => {
    // Default storage state has a stored decision (declined).
    await page.goto("/pricing");
    await expect(page.locator("html")).toHaveAttribute("data-consent", "decided");
    await expect(page.getByTestId("consent-banner")).toBeHidden();
  });
});
