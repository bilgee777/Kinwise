import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Verifies what actually leaves the browser through GA4, Amplitude and the
 * first-party collector — in a minimal fake DOM, with the vendor SDKs stubbed.
 *
 * Proves three things an interviewer will ask about:
 *  1. nothing is loaded or sent before consent;
 *  2. after consent, buffered events reach every provider with the right payload;
 *  3. no PII (free text, emails, names) reaches any provider.
 */

const amplitude = { init: vi.fn(), track: vi.fn() };
vi.mock("@amplitude/analytics-browser", () => amplitude);

const GA4_ID = "G-TEST123";
const AMPLITUDE_KEY = "amp-test-key";

interface FakeDom {
  scripts: { src: string }[];
  fetches: { url: string; body: string }[];
  dataLayer: () => unknown[][];
}

function installFakeDom(): FakeDom {
  const scripts: { src: string }[] = [];
  const fetches: { url: string; body: string }[] = [];
  const bus = new EventTarget();
  const win = {
    innerWidth: 1280,
    location: { pathname: "/onboarding" },
    sessionStorage: new Map<string, string>(),
    addEventListener: bus.addEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
  } as unknown as Record<string, unknown>;
  // sessionStorage API on top of a Map
  const store = win.sessionStorage as Map<string, string>;
  win.sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };

  vi.stubGlobal("window", win);
  vi.stubGlobal("document", {
    cookie: "kw_exp_hero_headline_v1=B",
    visibilityState: "visible",
    head: { appendChild: (el: { src: string }) => scripts.push(el) },
    createElement: () => ({ src: "", async: false }),
    addEventListener: () => undefined,
  });
  vi.stubGlobal("navigator", { sendBeacon: undefined });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { body: string }) => {
      fetches.push({ url, body: init.body });
      return new Response(null, { status: 202 });
    }),
  );
  return { scripts, fetches, dataLayer: () => ((win.dataLayer as IArguments[] | undefined) ?? []).map((a) => [...a]) };
}

async function load() {
  vi.resetModules();
  const track = await import("./track");
  await import("./providers");
  return track;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_GA4_MEASUREMENT_ID", GA4_ID);
  vi.stubEnv("NEXT_PUBLIC_AMPLITUDE_API_KEY", AMPLITUDE_KEY);
  amplitude.init.mockClear();
  amplitude.track.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("analytics providers", () => {
  it("loads and sends nothing before consent", async () => {
    const dom = installFakeDom();
    const { track } = await load();
    track("plan_selected", { plan_id: "annual", step_id: "plan" } as never);
    await vi.runAllTimersAsync();

    expect(dom.scripts).toEqual([]);
    expect(dom.dataLayer()).toEqual([]);
    expect(dom.fetches).toEqual([]);
    expect(amplitude.init).not.toHaveBeenCalled();
  });

  it("delivers buffered events to GA4, Amplitude and the collector after consent", async () => {
    const dom = installFakeDom();
    const { track, setAnalyticsConsent } = await load();
    track("plan_selected", { plan_id: "annual", step_id: "plan" } as never);
    setAnalyticsConsent("granted");
    await vi.runAllTimersAsync();

    // GA4: gtag.js from Google with our ID, no automatic page views, our event.
    expect(dom.scripts.map((s) => s.src)).toEqual([`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`]);
    const layer = dom.dataLayer();
    expect(layer).toContainEqual(["config", GA4_ID, { send_page_view: false }]);
    expect(layer).toContainEqual(["event", "plan_selected", { plan_id: "annual", step_id: "plan", hero_variant: "B", device_type: "desktop" }]);

    // Amplitude: anonymous device ID, no IP, no autocapture.
    expect(amplitude.init).toHaveBeenCalledTimes(1);
    const [key, options] = amplitude.init.mock.calls[0];
    expect(key).toBe(AMPLITUDE_KEY);
    expect(options).toMatchObject({ autocapture: false, trackingOptions: { ipAddress: false } });
    expect(options.deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(amplitude.track).toHaveBeenCalledWith("plan_selected", {
      plan_id: "annual",
      step_id: "plan",
      hero_variant: "B",
      device_type: "desktop",
    });

    // First-party collector: one batch with the full record and schema version.
    expect(dom.fetches).toHaveLength(1);
    expect(dom.fetches[0].url).toBe("/api/events");
    const { events } = JSON.parse(dom.fetches[0].body);
    expect(events[0]).toMatchObject({
      name: "plan_selected",
      context: { path: "/onboarding", hero_variant: "B", device_type: "desktop", schema_version: expect.any(Number) },
    });
  });

  it("never lets PII reach a provider", async () => {
    const dom = installFakeDom();
    const { track, setAnalyticsConsent } = await load();
    setAnalyticsConsent("granted");
    track("chat_message_sent", {
      length_bucket: "short",
      email: "person@example.com",
      message: "My name is Ada and I feel lonely",
      companion_name: "Ada",
    } as never);
    await vi.runAllTimersAsync();

    const everything = JSON.stringify([dom.dataLayer(), amplitude.track.mock.calls, dom.fetches]);
    for (const pii of ["person@example.com", "Ada", "lonely"]) expect(everything).not.toContain(pii);
    expect(everything).toContain("chat_message_sent");
  });

  it("drops the buffer and sends nothing when consent is declined", async () => {
    const dom = installFakeDom();
    const { track, setAnalyticsConsent } = await load();
    track("plan_selected", { plan_id: "annual", step_id: "plan" } as never);
    setAnalyticsConsent("denied");
    track("plan_selected", { plan_id: "monthly", step_id: "plan" } as never);
    await vi.runAllTimersAsync();

    expect(dom.scripts).toEqual([]);
    expect(dom.fetches).toEqual([]);
    expect(amplitude.init).not.toHaveBeenCalled();
  });
});
