import { expect, test, type Page } from "@playwright/test";
import Stripe from "stripe";
import { E2E_WEBHOOK_SECRET } from "../../playwright.config";

/**
 * Day 3 checkout E2E. Runs against simulated mode (no Stripe keys), which
 * exercises the same server verification, fulfillment and analytics paths.
 */

interface CapturedEvent {
  name: string;
  props: Record<string, unknown>;
}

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

const events = (page: Page) => page.evaluate(() => (window as unknown as { __events: CapturedEvent[] }).__events);
const named = async (page: Page, name: string) => (await events(page)).filter((e) => e.name === name);

async function openSimulatedPayment(page: Page, plan: "monthly" | "annual") {
  await page.goto(`/checkout?plan=${plan}`);
  await expect(page.getByTestId("checkout-mode")).toHaveAttribute("data-mode", "simulated");
  await page.getByTestId("checkout-submit").click();
  await expect(page).toHaveURL(/\/checkout\/simulated\?session=/);
}

test.describe("Checkout", () => {
  test.beforeEach(async ({ page }) => {
    await captureAnalytics(page);
  });

  test("successful payment is verified on the server and tracked once", async ({ page }) => {
    await page.goto("/checkout?plan=annual");
    await expect(page.getByTestId("checkout-plan")).toContainText("Plus Annual");
    await expect(page.getByTestId("checkout-total")).toHaveText("$69.99");

    await page.getByTestId("checkout-submit").click();
    await expect(page).toHaveURL(/\/checkout\/simulated\?session=/);
    await expect(page.getByTestId("simulated-pay")).toHaveText("Pay $69.99 (simulated)");
    await page.getByTestId("simulated-pay").click();

    await expect(page).toHaveURL(/\/checkout\/success\?session_id=/);
    await expect(page.getByTestId("checkout-success")).toContainText("You're on Plus Annual.");
    await expect(page.getByTestId("checkout-mode")).toHaveAttribute("data-mode", "simulated");

    expect((await named(page, "checkout_started"))[0]?.props).toEqual({ plan_id: "annual", mode: "simulated" });
    await expect.poll(async () => (await named(page, "checkout_completed")).length).toBe(1);

    // Reloading the confirmation must not count a second purchase.
    await page.reload();
    await expect(page.getByTestId("checkout-success")).toBeVisible();
    await page.waitForTimeout(300);
    expect(await named(page, "checkout_completed")).toHaveLength(1);

    await page.getByTestId("start-chatting").click();
    await expect(page).toHaveURL(/\/chat$/);
  });

  test("declined card shows an error, keeps the user on the page, and can be retried", async ({ page }) => {
    await openSimulatedPayment(page, "monthly");

    await page.getByText("Card is declined").click();
    await page.getByTestId("simulated-pay").click();
    await expect(page.getByTestId("payment-error")).toContainText("declined");
    await expect(page).toHaveURL(/\/checkout\/simulated/);
    expect((await named(page, "checkout_failed"))[0]?.props).toEqual({ plan_id: "monthly", reason: "card_declined" });

    await page.getByText("Payment succeeds").click();
    await page.getByTestId("simulated-pay").click();
    await expect(page.getByTestId("checkout-success")).toContainText("Plus Monthly");
  });

  test("canceling returns to a no-charge page and back to checkout", async ({ page }) => {
    await openSimulatedPayment(page, "monthly");
    await page.getByTestId("simulated-cancel").click();

    await expect(page).toHaveURL(/\/checkout\/cancel\?plan=monthly$/);
    await expect(page.getByTestId("checkout-canceled")).toContainText("No charge was made.");
    await expect.poll(async () => (await named(page, "checkout_canceled"))[0]?.props).toEqual({
      plan_id: "monthly",
      mode: "simulated",
    });

    await page.getByTestId("cancel-retry").click();
    await expect(page).toHaveURL(/\/checkout\?plan=monthly$/);
  });

  test("success page refuses forged and unpaid sessions", async ({ page, request }) => {
    await page.goto("/checkout/success?session_id=cs_test_forged");
    await expect(page.getByTestId("checkout-unverified")).toContainText("couldn't confirm");

    await page.goto("/checkout/success?session_id=eyJpZCI6InNpbV8xIn0.not-a-signature");
    await expect(page.getByTestId("checkout-unverified")).toContainText("couldn't confirm");

    // A genuine but unpaid (open) session must not show as paid.
    const res = await request.post("/api/checkout", { data: { planId: "annual" } });
    const { url } = (await res.json()) as { url: string };
    const openToken = new URL(url, "http://x").searchParams.get("session") ?? "";
    await page.goto(`/checkout/success?session_id=${encodeURIComponent(openToken)}`);
    await expect(page.getByTestId("checkout-unverified")).toContainText("still processing");
    await expect(page.getByTestId("checkout-success")).toHaveCount(0);
  });

  test("misconfigured checkout explains itself and offers the free plan", async ({ page }) => {
    // What production showed before SIMULATED_CHECKOUT_SECRET was set.
    await page.route("**/api/checkout", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "checkout_unavailable", message: "Checkout is not configured correctly." }),
      }),
    );
    await page.goto("/checkout?plan=monthly");
    await page.getByTestId("checkout-submit").click();

    await expect(page.getByTestId("checkout-error")).toContainText("Payments are temporarily unavailable");
    await expect(page.getByTestId("checkout-submit")).toBeEnabled();
    expect((await named(page, "checkout_failed"))[0]?.props).toEqual({ plan_id: "monthly", reason: "unavailable" });

    await page.getByTestId("checkout-free-fallback").click();
    await expect(page).toHaveURL(/\/chat$/);
  });

  test("switch link moves between monthly and annual", async ({ page }) => {
    await page.goto("/checkout?plan=monthly");
    await page.getByTestId("switch-plan").click();
    await expect(page).toHaveURL(/\/checkout\?plan=annual$/);
    await expect(page.getByTestId("checkout-plan")).toContainText("Plus Annual");
  });

  test("checkout without a valid plan asks the user to choose one", async ({ page }) => {
    await page.goto("/checkout?plan=free");
    await expect(page.getByRole("heading", { name: "Choose a plan first" })).toBeVisible();
    await expect(page.getByTestId("checkout-submit")).toHaveCount(0);
  });
});

test.describe("Pricing page", () => {
  test.beforeEach(async ({ page }) => {
    await captureAnalytics(page);
  });

  test("shows the comparison and sends paid plans straight to checkout", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("compare-plans-link").click();
    await expect(page).toHaveURL(/\/pricing$/);

    const table = page.getByRole("table");
    await expect(table.getByRole("columnheader", { name: "Plus Annual" })).toBeVisible();
    await expect(table.getByRole("row", { name: /Companions/ })).toContainText("2");

    await page.getByTestId("pricing-cta-monthly").click();
    await expect(page).toHaveURL(/\/checkout\?plan=monthly$/);

    const all = await events(page);
    expect(all.find((e) => e.name === "paywall_viewed")?.props).toEqual({ source: "pricing_page" });
    expect(all.find((e) => e.name === "plan_selected")?.props).toEqual({
      plan_id: "monthly",
      source: "pricing_page",
      preselected: false,
    });
  });
});

test.describe("Billing API", () => {
  // API behaviour does not depend on the viewport: run once.
  test.skip(({ isMobile }) => isMobile, "API tests run in the desktop project only");

  test("POST /api/checkout validates input and rejects cross-site requests", async ({ request, baseURL }) => {
    expect((await request.post("/api/checkout", { data: { planId: "free" } })).status()).toBe(400);
    expect((await request.post("/api/checkout", { data: "not json" })).status()).toBe(400);

    const crossSite = await request.post("/api/checkout", {
      data: { planId: "annual" },
      headers: { Origin: "https://evil.example" },
    });
    expect(crossSite.status()).toBe(403);

    const ok = await request.post("/api/checkout", { data: { planId: "annual" }, headers: { Origin: baseURL ?? "" } });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toMatchObject({ mode: "simulated" });
  });

  test("simulated payment API rejects tampered sessions", async ({ request }) => {
    const res = await request.post("/api/checkout/simulated", { data: { session: "abc.def", outcome: "success" } });
    expect(res.status()).toBe(404);
  });

  test("Stripe webhook verifies signatures and is idempotent", async ({ request }) => {
    const eventId = `evt_e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const payload = JSON.stringify({
      id: eventId,
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: `cs_test_e2e_${eventId}`,
          object: "checkout.session",
          mode: "subscription",
          status: "complete",
          payment_status: "paid",
          customer: "cus_e2e",
          subscription: `sub_e2e_${eventId}`,
          metadata: { plan_id: "annual" },
        },
      },
    });
    const send = (signature: string | null, body = payload) =>
      request.post("/api/webhooks/stripe", {
        data: body,
        headers: { "Content-Type": "application/json", ...(signature ? { "Stripe-Signature": signature } : {}) },
      });

    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: E2E_WEBHOOK_SECRET });

    const first = await send(signature);
    expect(first.status()).toBe(200);
    expect(await first.json()).toEqual({ received: true, outcome: "processed" });

    const redelivery = await send(signature);
    expect(redelivery.status()).toBe(200);
    expect(await redelivery.json()).toEqual({ received: true, outcome: "duplicate" });

    expect((await send(null)).status()).toBe(400);
    expect((await send(signature, payload.replace("annual", "monthly"))).status()).toBe(400);
    const wrongSecret = Stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_wrong" });
    expect((await send(wrongSecret)).status()).toBe(400);
  });
});
