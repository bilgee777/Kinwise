import { expect, test, type Page, type Response } from "@playwright/test";

/**
 * Production smoke tests. Every request goes through the browser (page
 * navigation or a click), never Node's HTTP client, so the suite behaves like
 * a visitor and works behind corporate proxies too.
 */

const EXPERIMENT_COOKIE = "ss_exp_hero_headline_v1";

const desktopOnly = (isMobile: boolean) => test.skip(isMobile, "runs once, in the desktop project");

async function json<T>(response: Response | null): Promise<T> {
  expect(response, "navigation returned no response").not.toBeNull();
  return (await response!.json()) as T;
}

async function choose(page: Page, name: RegExp) {
  const input = page.getByRole("radio", { name });
  await page.locator("label").filter({ has: input }).click();
  await expect(input).toBeChecked();
}

test.describe("Deployment health", () => {
  test("/api/health reports every integration ready", async ({ page, isMobile }) => {
    desktopOnly(isMobile);
    const response = await page.goto("/api/health");
    expect(response?.headers()["content-type"], "/api/health must exist and return JSON").toContain("application/json");
    const report = await json<{ status: string; problems: string[]; siteUrl: { isLocalhost: boolean }; checkout: { ready: boolean } }>(response);
    expect(report.problems, "health problems").toEqual([]);
    expect(report.status).toBe("ok");
    expect(report.checkout.ready).toBe(true);
    expect(response!.headers()["cache-control"]).toContain("no-store");
  });

  test("security headers are set", async ({ page, isMobile }) => {
    desktopOnly(isMobile);
    const headers = (await page.goto("/pricing"))!.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("canonical URL, sitemap and robots point at this deployment's real origin", async ({ page, isMobile, baseURL }) => {
    desktopOnly(isMobile);
    await page.goto("/pricing");
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    const ogUrl = await page.locator('meta[property="og:url"]').getAttribute("content");
    const sitemap = await (await page.goto("/sitemap.xml"))!.text();
    const robots = await (await page.goto("/robots.txt"))!.text();
    expect(canonical, "canonical").toBeTruthy();
    expect(ogUrl, "og:url").toBeTruthy();
    // A local server legitimately uses localhost; a deployment never should.
    if (!new URL(baseURL!).hostname.includes("localhost")) {
      for (const text of [canonical!, ogUrl!, sitemap, robots]) expect(text).not.toContain("localhost");
    }
    expect(sitemap).toContain("<loc>");
    expect(robots).toMatch(/Sitemap: https?:\/\//);
  });

  test("no secrets in client JavaScript", async ({ page, isMobile }) => {
    desktopOnly(isMobile);
    const scripts = new Map<string, Promise<string>>();
    page.on("response", (r) => {
      if (r.request().resourceType() === "script" && !scripts.has(r.url())) scripts.set(r.url(), r.text().catch(() => ""));
    });
    for (const path of ["/", "/onboarding", "/checkout?plan=monthly", "/chat", "/dashboard"]) {
      await page.goto(path, { waitUntil: "networkidle" });
    }
    const bodies = await Promise.all(scripts.values());
    expect(bodies.length).toBeGreaterThan(3);
    const all = bodies.join("\n");
    // Key formats and server-only variable names that must never ship to the browser.
    for (const pattern of [/sk_(live|test)_[A-Za-z0-9]{8,}/, /sk-(proj-)?[A-Za-z0-9_-]{20,}/, /whsec_[A-Za-z0-9]{8,}/, /rk_(live|test)_/, /SUPABASE_SERVICE_ROLE_KEY/, /OPENAI_API_KEY/, /SIMULATED_CHECKOUT_SECRET/, /DASHBOARD_ACCESS_KEY/]) {
      expect(all, `client JS matches ${pattern}`).not.toMatch(pattern);
    }
  });
});

test.describe("A/B experiment", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a new visitor is assigned and served the matching variant", async ({ page, context }) => {
    await page.goto("/");
    const cookie = (await context.cookies()).find((c) => c.name === EXPERIMENT_COOKIE);
    expect(cookie?.value).toMatch(/^[AB]$/);
    await expect(page.locator("[data-variant]").first()).toHaveAttribute("data-variant", cookie!.value);
  });

  test("a returning visitor keeps their variant", async ({ page, context, baseURL, isMobile }) => {
    desktopOnly(isMobile);
    await context.addCookies([{ name: EXPERIMENT_COOKIE, value: "B", url: baseURL! }]);
    for (let i = 0; i < 2; i++) {
      await page.goto("/");
      await expect(page.locator("[data-variant]").first()).toHaveAttribute("data-variant", "B");
    }
  });
});

test.describe("Consent", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("new visitors see the banner; declining hides it for good and sends nothing", async ({ page }) => {
    const collected: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/events") || /google-analytics|googletagmanager|amplitude/.test(r.url())) collected.push(r.url());
    });
    await page.goto("/pricing");
    await expect(page.getByTestId("consent-banner")).toBeVisible();
    await page.getByTestId("consent-decline").click();
    await expect(page.getByTestId("consent-banner")).toBeHidden();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-consent", "decided");
    await expect(page.getByTestId("consent-banner")).toBeHidden();
    await page.waitForLoadState("networkidle");
    expect(collected, "analytics requests after declining").toEqual([]);
  });
});

test.describe("Critical journeys", () => {
  test("landing → onboarding → paywall → checkout opens a payment page", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("hero-cta").click();
    await expect(page).toHaveURL(/\/onboarding\?step=interests/);

    const step = (id: string) => page.getByTestId(`step-${id}`);
    const next = () => page.getByTestId("onboarding-continue").click();
    await step("interests").getByText("Music", { exact: true }).click();
    await next();
    await choose(page, /^Playful/);
    await next();
    await choose(page, /^Balanced/);
    await next();
    await expect(page.getByLabel("Companion name")).toHaveValue("Pip");
    await next();
    await expect(page.getByRole("log")).toContainText("Pip", { timeout: 10_000 });
    await next();
    await expect(step("plan")).toBeVisible();
    await choose(page, /^Plus Monthly/);
    await next();

    await expect(page).toHaveURL(/\/checkout\?plan=monthly$/);
    await expect(page.getByTestId("checkout-total")).toBeVisible();
    const [started] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/checkout") && r.request().method() === "POST"),
      page.getByTestId("checkout-submit").click(),
    ]);
    // On success the page navigates away and the body is gone, so read it only on failure.
    const detail = started.ok() ? "" : await started.text().catch(() => "");
    expect(started.status(), `POST /api/checkout → ${detail}`).toBe(200);
    // Simulated mode opens our labeled payment page; Stripe test mode opens Stripe.
    // We stop here: the smoke suite never completes a payment.
    await expect(page).toHaveURL(/\/checkout\/simulated\?session=|checkout\.stripe\.com/, { timeout: 15_000 });
    await expect(page.getByTestId("checkout-error")).toHaveCount(0);
  });

  test("chat answers a message", async ({ page, isMobile }) => {
    desktopOnly(isMobile); // one model call per run
    // A companion as onboarding leaves it (the funnel itself is tested above).
    await page.addInitScript(() => {
      localStorage.setItem(
        "soulsync:onboarding",
        JSON.stringify({
          version: 1,
          interests: ["music"],
          personality: "playful",
          style: "balanced",
          companionName: "Smoke",
          palette: "aqua",
          intendedPlanId: null,
          selectedPlanId: "free",
          completedSteps: ["interests", "personality", "style", "customize", "preview", "plan"],
          startedAt: 1,
          completedAt: 2,
        }),
      );
    });
    await page.goto("/chat");
    await expect(page.getByTestId("chat-companion-name")).toHaveText("Smoke");
    await expect(page.getByTestId("chat-mode")).toHaveAttribute("data-mode", /^(openai|demo)$/);
    await page.getByTestId("chat-input").fill("Hi! Recommend one song for a rainy evening.");
    await page.getByTestId("chat-send").click();
    const reply = page.getByTestId("chat-log").locator('[data-role="assistant"]').last();
    await expect(reply).not.toBeEmpty({ timeout: 30_000 });
    await expect(page.getByTestId("chat-error")).toHaveCount(0);
  });

  test("dashboard labels synthetic data", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByTestId("synthetic-notice")).toBeVisible();
  });
});

test.describe("Responsive layout", () => {
  for (const path of ["/", "/pricing", "/onboarding", "/chat", "/dashboard", "/checkout?plan=annual"]) {
    test(`${path} fits the viewport`, async ({ page }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      const width = await page.evaluate(() => window.innerWidth);
      expect(width).toBe(page.viewportSize()?.width);
    });
  }
});
