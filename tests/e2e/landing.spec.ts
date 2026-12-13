import { expect, test } from "@playwright/test";

test.describe("Landing page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("renders the hero with a headline and primary CTA", async ({ page }) => {
    await expect(page.getByTestId("hero-headline")).toBeVisible();
    const cta = page.getByTestId("hero-cta");
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", "/onboarding?from=hero");
  });

  test("primary CTA navigates to onboarding", async ({ page }) => {
    await page.getByTestId("hero-cta").click();
    await expect(page).toHaveURL(/\/onboarding\?step=interests$/);
  });

  test("interactive preview responds in the selected personality", async ({ page }) => {
    await page.getByText("Playful", { exact: true }).click();
    await page.getByRole("button", { name: "I can't sleep." }).click();
    const log = page.getByRole("log");
    await expect(log).toContainText("I can't sleep.");
    await expect(log).toContainText("Fellow night owl!");
  });

  test("shows all three plans with transparent prices", async ({ page }) => {
    const pricing = page.locator("#pricing");
    await expect(pricing.getByRole("heading", { name: "Free", exact: true })).toBeVisible();
    await expect(pricing.getByRole("heading", { name: "Plus Monthly" })).toBeVisible();
    await expect(pricing.getByRole("heading", { name: "Plus Annual" })).toBeVisible();
    await expect(pricing).toContainText("Billed $69.99 once a year");
  });

  test("FAQ items expand", async ({ page }) => {
    const item = page.getByText("Is my companion a real person?");
    await item.click();
    await expect(page.getByText("No. Your companion is an AI.")).toBeVisible();
  });

  test("has no horizontal overflow", async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("Mobile navigation", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("menu opens, links to sections, and closes", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Open menu" });
    await toggle.click();
    const menu = page.getByRole("navigation", { name: "Mobile" });
    await expect(menu).toBeVisible();
    await menu.getByRole("link", { name: "Pricing" }).click();
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL(/#pricing$/);
  });
});
