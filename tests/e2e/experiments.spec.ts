import { expect, test, type Page } from "@playwright/test";
import { E2E_DASHBOARD_KEY } from "../../playwright.config";

/**
 * Day 4: A/B assignment, exposure, consent-gated analytics, the first-party
 * collector, and the growth dashboard.
 */

const COOKIE = "ss_exp_hero_headline_v1";
const HEADLINE = { A: "glad you're here.", B: "fit the way you think." };
const fresh = { storageState: { cookies: [], origins: [] } };

async function captureAnalytics(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __events: unknown[] };
    w.__events = JSON.parse(sessionStorage.getItem("__test_events") ?? "[]");
    window.addEventListener("soulsync:analytics", (e) => {
      w.__events.push((e as CustomEvent).detail);
      sessionStorage.setItem("__test_events", JSON.stringify(w.__events));
    });
  });
}
const events = (page: Page) =>
  page.evaluate(() => (window as unknown as { __events: { name: string; props: Record<string, unknown>; context: Record<string, unknown> }[] }).__events);

test.describe("A/B assignment", () => {
  test.use(fresh);

  test("first visit gets a persistent variant without changing the URL", async ({ page, context }) => {
    await page.goto("/");
    const cookie = (await context.cookies()).find((c) => c.name === COOKIE);
    expect(cookie?.value).toMatch(/^[AB]$/);
    const variant = cookie!.value as "A" | "B";

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("hero-headline")).toContainText(HEADLINE[variant]);

    await page.reload();
    await expect(page.getByTestId("hero-headline")).toContainText(HEADLINE[variant]);
    expect((await context.cookies()).find((c) => c.name === COOKIE)?.value).toBe(variant);
  });

  test("?variant= forces and persists a variant; /lp/* cannot be visited directly", async ({ page, context }) => {
    await page.goto("/?variant=b");
    await expect(page.getByTestId("hero-headline")).toContainText(HEADLINE.B);
    expect((await context.cookies()).find((c) => c.name === COOKIE)?.value).toBe("B");

    await page.goto("/");
    await expect(page.getByTestId("hero-headline")).toContainText(HEADLINE.B);

    await page.goto("/lp/a");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("hero-headline")).toContainText(HEADLINE.B);
  });

  test("the server's first byte already contains the assigned variant (no flicker)", async ({ request }) => {
    const html = await (await request.get("/?variant=b")).text();
    expect(html).toContain("fit the way you think.");
    expect(html).not.toContain("glad you&#x27;re here.");
  });
});

test.describe("Exposure and attribution", () => {
  test.beforeEach(async ({ page }) => captureAnalytics(page));

  test("exposure is counted once per session and every later event carries the variant", async ({ page }) => {
    await page.goto("/");
    await expect.poll(async () => (await events(page)).filter((e) => e.name === "experiment_exposed").length).toBe(1);
    await page.reload();
    await expect.poll(async () => (await events(page)).filter((e) => e.name === "landing_page_viewed").length).toBe(2);
    expect((await events(page)).filter((e) => e.name === "experiment_exposed")).toHaveLength(1);

    await page.getByTestId("hero-cta").click();
    await expect(page).toHaveURL(/\/onboarding/);
    await expect.poll(async () => (await events(page)).some((e) => e.name === "onboarding_started")).toBe(true);
    const all = await events(page);
    expect(all.find((e) => e.name === "experiment_exposed")?.props).toEqual({ experiment_key: "hero_headline_v1", variant: "A" });
    expect(all.find((e) => e.name === "onboarding_started")?.context.hero_variant).toBe("A");
  });
});

test.describe("Consent", () => {
  test.use(fresh);

  test("nothing leaves the browser until the visitor accepts; earlier events are then delivered", async ({ page }) => {
    const posts: { events: { name: string }[] }[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/events") && r.method() === "POST") posts.push(r.postDataJSON());
    });

    await page.goto("/?variant=a");
    await expect(page.getByTestId("consent-banner")).toBeVisible();
    await page.waitForTimeout(2500); // longer than the collector's flush interval
    expect(posts).toHaveLength(0);

    const accepted = page.waitForResponse((r) => r.url().endsWith("/api/events") && r.status() === 202);
    await page.getByTestId("consent-accept").click();
    await expect(page.getByTestId("consent-banner")).toBeHidden();
    await accepted;

    const names = posts.flatMap((p) => p.events.map((e) => e.name));
    expect(names).toContain("landing_page_viewed");
    expect(names).toContain("experiment_exposed");
  });

  test("declining sends nothing, and the choice can be changed from the footer", async ({ page }) => {
    let sent = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/api/events")) sent++;
    });
    await page.goto("/");
    await page.getByTestId("consent-decline").click();
    await expect(page.getByTestId("consent-banner")).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("consent-banner")).toHaveCount(0);
    await page.waitForTimeout(2500);
    expect(sent).toBe(0);

    await page.getByTestId("privacy-settings").click();
    await expect(page.getByTestId("consent-banner")).toBeVisible();
  });
});

test.describe("Event collector API", () => {
  test.skip(({ isMobile }) => isMobile, "API tests run in the desktop project only");

  const record = (overrides: Record<string, unknown> = {}, ctx: Record<string, unknown> = {}) => ({
    name: "paywall_viewed",
    props: { source: "pricing_page" },
    context: {
      event_id: `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      session_id: "e2e-session-0001",
      timestamp: new Date().toISOString(),
      path: "/pricing",
      device_type: "desktop",
      hero_variant: "A",
      schema_version: 4,
      ...ctx,
    },
    ...overrides,
  });

  test("stores valid records, drops invalid ones, deduplicates by event_id", async ({ request }) => {
    const good = record();
    const res = await request.post("/api/events", {
      data: {
        events: [
          good,
          good, // duplicate
          record({ props: { source: "pricing_page", name: "Pip" } }), // free text smuggled in
          record({ name: "unknown_event" }),
          record({}, { timestamp: "2001-01-01T00:00:00Z" }),
          record({}, { schema_version: 1 }),
        ],
      },
    });
    expect(res.status()).toBe(202);
    expect(await res.json()).toEqual({ accepted: 2, rejected: 4, stored: 1 });
  });

  test("rejects malformed, oversized and cross-site requests", async ({ request }) => {
    expect((await request.post("/api/events", { data: "nope" })).status()).toBe(400);
    expect((await request.post("/api/events", { data: { events: [] } })).status()).toBe(400);
    const big = { events: Array.from({ length: 51 }, () => record()) };
    expect((await request.post("/api/events", { data: big })).status()).toBe(400);
    expect((await request.post("/api/events", { data: { events: [record()] }, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
  });
});

test.describe("Growth dashboard", () => {
  test("shows labeled synthetic data with KPIs, the A/B test and charts; filters rescope everything", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByTestId("synthetic-notice")).toContainText("Synthetic demo data");
    await expect(page.getByTestId("kpi-sessions")).toBeVisible();
    await expect(page.getByTestId("experiment-verdict")).toBeVisible();
    await expect(page.getByTestId("ab-row-onboarding_start")).toContainText("primary");
    await expect(page.getByRole("heading", { name: "Conversion funnel" })).toBeVisible();

    const before = await page.getByTestId("kpi-sessions").locator("p").nth(1).textContent();
    await page.getByTestId("filter-days").selectOption("7");
    await expect(page).toHaveURL(/days=7/);
    await expect(page.getByTestId("kpi-sessions").locator("p").nth(1)).not.toHaveText(before ?? "");

    await page.getByTestId("filter-device").selectOption("mobile");
    await expect(page).toHaveURL(/device=mobile/);
    await expect(page.getByRole("list", { name: "Paid conversion by device" }).getByRole("listitem")).toHaveCount(1);
  });

  test("tables are available without hovering", async ({ page }) => {
    await page.goto("/dashboard?days=14");
    const funnel = page.locator("section", { has: page.getByRole("heading", { name: "Conversion funnel" }) });
    await funnel.getByText("Show table").click();
    await expect(funnel.getByRole("rowheader", { name: "Paid" })).toBeVisible();
  });
});

test.describe("Live dashboard data", () => {
  test.skip(({ isMobile }) => isMobile, "runs once");

  test("requires the access key", async ({ request }) => {
    expect((await request.get("/dashboard?data=live")).status()).toBe(401);
    const wrong = Buffer.from("x:wrong").toString("base64");
    expect((await request.get("/dashboard?data=live", { headers: { Authorization: `Basic ${wrong}` } })).status()).toBe(401);
  });

  test("a consenting visit shows up in the live view", async ({ browser, baseURL }) => {
    const visitor = await browser.newContext({ storageState: fresh.storageState });
    const page = await visitor.newPage();
    await page.goto(`${baseURL}/?variant=b`);
    const stored = page.waitForResponse((r) => r.url().endsWith("/api/events") && r.status() === 202);
    await page.getByTestId("consent-accept").click();
    await stored;
    await visitor.close();

    const admin = await browser.newContext({ httpCredentials: { username: "admin", password: E2E_DASHBOARD_KEY } });
    const dash = await admin.newPage();
    await dash.goto(`${baseURL}/dashboard?data=live&days=7`);
    await expect(dash.getByTestId("live-notice")).toBeVisible();
    await expect(dash.getByTestId("synthetic-notice")).toHaveCount(0);
    const sessions = Number((await dash.getByTestId("kpi-sessions").locator("p").nth(1).textContent())?.replace(/,/g, ""));
    expect(sessions).toBeGreaterThanOrEqual(1);
    await admin.close();
  });
});
