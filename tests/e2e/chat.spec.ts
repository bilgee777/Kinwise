import { expect, test, type Page } from "@playwright/test";

/**
 * Day 5 chat E2E. Runs in demo mode (no OpenAI key in the test server), which
 * exercises the same route, validation, streaming and UI as the AI mode.
 */

interface CapturedEvent {
  name: string;
  props: Record<string, unknown>;
}

const COMPANION = {
  version: 1,
  interests: ["music", "travel"],
  personality: "curious",
  style: "balanced",
  companionName: "Nova",
  palette: "lavender",
  intendedPlanId: null,
  selectedPlanId: "free",
  completedSteps: ["interests", "personality", "style", "customize", "preview", "plan"],
  startedAt: 1,
  completedAt: 2,
};

async function setup(page: Page, { companion = true } = {}) {
  // Each test is its own client for the per-client rate limit.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250) + 1}` });
  await page.addInitScript(
    ({ companion, state }) => {
      if (companion && !localStorage.getItem("soulsync:onboarding")) {
        localStorage.setItem("soulsync:onboarding", JSON.stringify(state));
      }
      const w = window as unknown as { __events: unknown[] };
      w.__events = JSON.parse(sessionStorage.getItem("__test_events") ?? "[]");
      window.addEventListener("soulsync:analytics", (e) => {
        w.__events.push((e as CustomEvent).detail);
        sessionStorage.setItem("__test_events", JSON.stringify(w.__events));
      });
    },
    { companion, state: COMPANION },
  );
}

const events = (page: Page) => page.evaluate(() => (window as unknown as { __events: CapturedEvent[] }).__events);
const named = async (page: Page, name: string) => (await events(page)).filter((e) => e.name === name);
const bubbles = (page: Page, role: "user" | "assistant") => page.getByTestId("chat-log").locator(`[data-role="${role}"]`);

test.describe("Chat", () => {
  test("without a companion, sends people to onboarding", async ({ page }) => {
    await setup(page, { companion: false });
    await page.goto("/chat");
    await expect(page.getByTestId("chat-empty")).toBeVisible();
    await page.getByRole("link", { name: "Create my companion" }).click();
    await expect(page).toHaveURL(/\/onboarding/);
    expect((await named(page, "chat_viewed"))[0]?.props).toEqual({ mode: "demo", has_companion: false });
  });

  test("greets, answers a suggested message, and tracks without message text", async ({ page }) => {
    await setup(page);
    await page.goto("/chat");
    await expect(page.getByTestId("chat-companion-name")).toHaveText("Nova");
    await expect(page.getByTestId("chat-mode")).toHaveAttribute("data-mode", "demo");
    await expect(bubbles(page, "assistant").first()).toContainText("I'm Nova");

    await page.getByRole("group", { name: "Suggested messages" }).getByRole("button", { name: "How are you?" }).click();
    await expect(bubbles(page, "user")).toHaveText(["You: How are you?"]);
    await expect(bubbles(page, "assistant")).toHaveCount(2);
    await expect(bubbles(page, "assistant").nth(1)).toContainText("curiosity");
    await expect(page.getByRole("group", { name: "Suggested messages" })).toHaveCount(0);

    expect((await named(page, "chat_message_sent"))[0]?.props).toEqual({ mode: "demo", turn_index: 1, suggested: true });
    await expect.poll(async () => (await named(page, "chat_reply_received")).length).toBe(1);
    expect((await named(page, "chat_reply_received"))[0]?.props).toMatchObject({ mode: "demo", turn_index: 1 });

    // Privacy: no event carries what was said.
    const secret = "my sister Ayla lives in Izmir";
    await page.getByTestId("chat-input").fill(secret);
    await page.getByTestId("chat-input").press("Enter");
    await expect(bubbles(page, "assistant")).toHaveCount(3);
    expect(JSON.stringify(await events(page))).not.toMatch(/Ayla|Izmir|How are you/);
  });

  test("keeps the conversation across reloads and clears it on request", async ({ page }) => {
    await setup(page);
    await page.goto("/chat");
    const input = page.getByTestId("chat-input");

    await input.fill("first line");
    await input.press("Shift+Enter");
    await input.pressSequentially("second line");
    await expect(input).toHaveValue("first line\nsecond line");
    await page.getByTestId("chat-send").click();
    await expect(bubbles(page, "user")).toHaveText(["You: first line\nsecond line"]);
    await expect(bubbles(page, "assistant")).toHaveCount(2);

    await page.reload();
    await expect(bubbles(page, "user")).toHaveCount(1);
    await expect(bubbles(page, "assistant")).toHaveCount(2);

    await page.getByTestId("chat-clear").click();
    await expect(page.getByTestId("chat-clear")).toHaveText("Clear for good?");
    await page.getByTestId("chat-clear").click();
    await expect(bubbles(page, "user")).toHaveCount(0);
    await expect(bubbles(page, "assistant")).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem("soulsync:chat"))).toContain('"messages":[]');
  });

  test("answers a crisis message with real resources", async ({ page }) => {
    await setup(page);
    await page.goto("/chat");
    await page.getByTestId("chat-input").fill("honestly I want to end my life");
    await page.getByTestId("chat-send").click();
    await expect(bubbles(page, "assistant").nth(1)).toContainText("findahelpline.com");
    await expect(bubbles(page, "assistant").nth(1)).toContainText("emergency number");
  });

  test("shows a friendly error and retries", async ({ page }) => {
    await setup(page);
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        headers: { "Retry-After": "30" },
        body: JSON.stringify({ error: "rate_limited", message: "You're sending messages quickly. Take a breath and try again in a moment." }),
      }),
    );
    await page.goto("/chat");
    await page.getByTestId("chat-input").fill("hello there");
    await page.getByTestId("chat-send").click();
    await expect(page.getByTestId("chat-error")).toContainText("sending messages quickly");
    expect((await named(page, "chat_reply_failed"))[0]?.props).toEqual({ mode: "demo", reason: "rate_limited" });

    await page.unroute("**/api/chat");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByTestId("chat-error")).toHaveCount(0);
    await expect(bubbles(page, "assistant")).toHaveCount(2);
    await expect(bubbles(page, "user")).toHaveCount(1);
  });
});

test.describe("Chat API", () => {
  test.skip(({ isMobile }) => isMobile, "API checks run once");

  const payload = (content: string) => ({
    companion: { name: "Nova", personality: "curious", style: "balanced", interests: ["music"] },
    messages: [{ role: "user", content }],
  });

  test("streams demo replies and enforces limits", async ({ request }) => {
    const headers = { "x-forwarded-for": "192.0.2.44" };
    const ok = await request.post("/api/chat", { data: payload("hello"), headers });
    expect(ok.status()).toBe(200);
    expect(ok.headers()["x-chat-mode"]).toBe("demo");
    expect(await ok.text()).toContain("Nova");

    expect((await request.post("/api/chat", { data: { ...payload("x"), companion: { name: "Nova" } }, headers })).status()).toBe(400);
    expect((await request.post("/api/chat", { data: payload("hi"), headers: { ...headers, Origin: "https://evil.example" } })).status()).toBe(403);

    // 8 per minute per client: 1 accepted above (rejected requests don't count), 7 more, then 429.
    for (let i = 0; i < 7; i++) expect((await request.post("/api/chat", { data: payload("hi"), headers })).status()).toBe(200);
    const limited = await request.post("/api/chat", { data: payload("hi"), headers });
    expect(limited.status()).toBe(429);
    expect(Number(limited.headers()["retry-after"])).toBeGreaterThan(0);
  });
});
