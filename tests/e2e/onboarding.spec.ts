import { expect, test, type Page } from "@playwright/test";

/**
 * Onboarding funnel E2E tests.
 * Analytics are captured by listening to the in-browser `soulsync:analytics`
 * event bus, so we assert on exactly what providers would receive.
 */

interface CapturedEvent {
  name: string;
  props: Record<string, unknown>;
  context: Record<string, unknown>;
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

const events = (page: Page) =>
  page.evaluate(() => (window as unknown as { __events: CapturedEvent[] }).__events);

const step = (page: Page, id: string) => page.getByTestId(`step-${id}`);
const continueBtn = (page: Page) => page.getByTestId("onboarding-continue");

/** Selects a card-style radio by clicking its visible label, like a real user. */
async function choose(page: Page, name: RegExp | string) {
  const input = page.getByRole("radio", { name });
  await page.locator("label").filter({ has: input }).click();
  await expect(input).toBeChecked();
}

async function completeInterests(page: Page) {
  await step(page, "interests").getByText("Music", { exact: true }).click();
  await step(page, "interests").getByText("Travel", { exact: true }).click();
  await continueBtn(page).click();
}
async function completePersonality(page: Page, label = "Playful") {
  await choose(page, new RegExp(`^${label}`));
  await continueBtn(page).click();
}
async function completeStyle(page: Page) {
  await choose(page, /^Balanced/);
  await continueBtn(page).click();
}

test.describe("Onboarding funnel", () => {
  test.beforeEach(async ({ page }) => {
    await captureAnalytics(page);
  });

  test("landing CTA → full onboarding → checkout, with funnel events", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("hero-cta").click();
    await expect(page).toHaveURL(/\/onboarding\?step=interests$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("What do you love");

    await completeInterests(page);
    await expect(page).toHaveURL(/step=personality/);
    await completePersonality(page, "Playful");
    await completeStyle(page);

    // Personality suggested a name; customize it.
    const nameInput = page.getByLabel("Companion name");
    await expect(nameInput).toHaveValue("Pip");
    await nameInput.fill("Luma");
    await choose(page, "Aqua");
    await continueBtn(page).click();

    // Personalized preview: companion greets by name, then answers an interest prompt.
    const log = page.getByRole("log");
    await expect(log).toContainText("Luma here", { timeout: 5000 });
    await page.getByRole("button", { name: "Let's talk about music" }).click();
    await expect(log).toContainText("What song has been stuck in your head lately?");
    await continueBtn(page).click();

    // Paywall: annual is preselected by default.
    await expect(step(page, "plan")).toBeVisible();
    await expect(page.getByRole("radio", { name: /^Plus Annual/ })).toBeChecked();
    await continueBtn(page).click();
    await expect(page).toHaveURL(/\/checkout\?plan=annual$/);
    await expect(page.getByTestId("checkout-plan")).toContainText("Plus Annual");

    const names = (await events(page)).map((e) => e.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "cta_clicked",
        "onboarding_started",
        "onboarding_step_viewed",
        "onboarding_step_completed",
        "onboarding_completed",
        "companion_created",
        "paywall_viewed",
        "plan_selected",
      ]),
    );

    const all = await events(page);
    const started = all.find((e) => e.name === "onboarding_started");
    expect(started?.props).toMatchObject({ entry_point: "hero", resumed: false });

    const completedSteps = all.filter((e) => e.name === "onboarding_step_completed").map((e) => e.props.step_id);
    expect(completedSteps).toEqual(["interests", "personality", "style", "customize", "preview", "plan"]);

    expect(all.find((e) => e.name === "companion_created")?.props).toEqual({
      personality: "playful",
      communication_style: "balanced",
      palette: "aqua",
      interest_count: 2,
    });
    expect(all.find((e) => e.name === "plan_selected")?.props).toMatchObject({ plan_id: "annual", preselected: true });

    // Every event carries the same anonymous session and schema context.
    const sessions = new Set(all.map((e) => e.context.session_id));
    expect(sessions.size).toBe(1);
  });

  test("never sends personal answers or names to analytics", async ({ page }) => {
    await page.goto("/onboarding");
    await completeInterests(page);
    await completePersonality(page);
    await completeStyle(page);
    await page.getByLabel("Companion name").fill("Secretname");
    await continueBtn(page).click();
    await expect(page.getByRole("log")).toContainText("Secretname", { timeout: 5000 });
    await continueBtn(page).click();
    await expect(step(page, "plan")).toBeVisible();

    const serialized = JSON.stringify(await events(page)).toLowerCase();
    expect(serialized).not.toContain("secretname");
    expect(serialized).not.toContain("music");
    expect(serialized).not.toContain("travel");
  });

  test("validates each step before continuing", async ({ page }) => {
    await page.goto("/onboarding");
    await continueBtn(page).click();
    await expect(page.getByTestId("onboarding-error")).toHaveText("Pick at least one thing you enjoy talking about.");
    await expect(page).toHaveURL(/step=interests/);

    await completeInterests(page);
    await completePersonality(page);
    await completeStyle(page);

    const nameInput = page.getByLabel("Companion name");
    await nameInput.fill("R2-D2");
    await continueBtn(page).click();
    await expect(page.getByTestId("onboarding-error")).toHaveText("Use letters, spaces, hyphens, or apostrophes only.");
    await expect(nameInput).toHaveAttribute("aria-invalid", "true");

    await nameInput.fill("Kai");
    await expect(page.getByTestId("onboarding-error")).toBeEmpty();
    await continueBtn(page).click();
    await expect(step(page, "preview")).toBeVisible();

    const failed = (await events(page)).filter((e) => e.name === "onboarding_validation_failed");
    expect(failed.map((e) => e.props.step_id)).toEqual(["interests", "customize"]);
  });

  test("persists progress across reloads", async ({ page }) => {
    await page.goto("/onboarding");
    await completeInterests(page);
    await choose(page, /^Thoughtful/);

    await page.reload();
    await expect(page).toHaveURL(/step=personality/);
    await expect(page.getByRole("radio", { name: /^Thoughtful/ })).toBeChecked();

    // Visiting /onboarding with no step resumes at the furthest unlocked step.
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/step=personality/);

    // A reload in the same session is not counted as a second start.
    const starts = (await events(page)).filter((e) => e.name === "onboarding_started");
    expect(starts).toHaveLength(1);
  });

  test("supports Back button, browser back, and progress jumps", async ({ page }) => {
    await page.goto("/onboarding");
    await completeInterests(page);
    await completePersonality(page);
    await expect(page).toHaveURL(/step=style/);

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(/step=personality/);
    await expect(page.getByRole("radio", { name: /^Playful/ })).toBeChecked();

    await page.goBack();
    await expect(page).toHaveURL(/step=style/);

    await page.getByRole("button", { name: "Go back to step 1: Interests" }).click();
    await expect(page).toHaveURL(/step=interests/);
    await expect(step(page, "interests").getByRole("checkbox", { name: "Music" })).toBeChecked();

    const backs = (await events(page)).filter((e) => e.name === "onboarding_step_back");
    expect(backs.length).toBe(2);
  });

  test("blocks skipping ahead through the URL", async ({ page }) => {
    await page.goto("/onboarding?step=plan");
    await expect(page).toHaveURL(/step=interests$/);
    await expect(step(page, "interests")).toBeVisible();
  });

  test("is fully keyboard operable", async ({ page }) => {
    await page.goto("/onboarding");
    // Focus the first interest checkbox, toggle with Space, submit with Enter.
    await step(page, "interests").getByRole("checkbox", { name: "Books" }).focus();
    await page.keyboard.press("Space");
    await expect(step(page, "interests").getByRole("checkbox", { name: "Books" })).toBeChecked();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/step=personality/);

    // Focus moves to the new step heading for screen-reader users.
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

    // Arrow keys move between radio options in a group.
    await page.getByRole("radio", { name: /^Warm/ }).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: /^Playful/ })).toBeChecked();
  });

  test("pricing CTA preselects the chosen plan and free plan routes to chat", async ({ page }) => {
    await page.goto("/");
    await page.locator("#pricing").getByRole("link", { name: "Choose Plus Monthly" }).click();
    await expect(page).toHaveURL(/\/onboarding\?step=interests$/);

    await completeInterests(page);
    await completePersonality(page);
    await completeStyle(page);
    await continueBtn(page).click();
    await expect(page.getByRole("log")).toContainText("Pip", { timeout: 5000 });
    await continueBtn(page).click();

    await expect(page.getByRole("radio", { name: /^Plus Monthly/ })).toBeChecked();
    await choose(page, /^Free/);
    await expect(continueBtn(page)).toContainText("Start free with Pip");
    await continueBtn(page).click();
    await expect(page).toHaveURL(/\/chat$/);
    // The companion made in onboarding is the one you chat with.
    await expect(page.getByTestId("chat-companion-name")).toHaveText("Pip");

    const all = await events(page);
    expect(all.find((e) => e.name === "onboarding_started")?.props).toMatchObject({
      entry_point: "pricing",
      intended_plan_id: "monthly",
    });
    expect(all.find((e) => e.name === "plan_selected")?.props).toMatchObject({ plan_id: "free", preselected: false });
  });
});
