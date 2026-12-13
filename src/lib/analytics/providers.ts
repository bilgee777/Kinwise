"use client";

import type { AnalyticsRecord } from "./events";
import { registerProvider } from "./track";

/**
 * Off-device analytics providers. All of them `requiresConsent`: track()
 * only hands them records after the visitor accepted analytics.
 *
 * Registered on module load (imported by AnalyticsBootstrap in the root
 * layout), so they exist before any component tracks or reads consent.
 */

const GA4_ID = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID?.trim();
const AMPLITUDE_KEY = process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY?.trim();

// ---------- First-party collector (/api/events) ----------

const ENDPOINT = "/api/events";
const BATCH_SIZE = 20;
const FLUSH_MS = 2000;
const queue: AnalyticsRecord[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function flush(useBeacon = false) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (queue.length === 0) return;
  const body = JSON.stringify({ events: queue.splice(0, 50) });

  // sendBeacon survives page unload; fetch keepalive is the fallback.
  if (useBeacon && navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
  void fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(
    () => undefined,
  );
  if (queue.length > 0) schedule();
}

function schedule() {
  timer ??= setTimeout(() => flush(), FLUSH_MS);
}

// ---------- GA4 (gtag.js), loaded only after consent ----------

type Gtag = (...args: unknown[]) => void;
let gtag: Gtag | null = null;

function loadGa4(id: string): Gtag {
  const w = window as unknown as { dataLayer: unknown[]; gtag?: Gtag };
  w.dataLayer = w.dataLayer || [];
  const fn: Gtag = function gtagShim() {
    // gtag.js expects the `arguments` object itself.
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  w.gtag = fn;
  fn("js", new Date());
  // Our own events replace automatic page views; IP anonymization is GA4's default.
  fn("config", id, { send_page_view: false });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(script);
  return fn;
}

// ---------- Amplitude, SDK imported only after consent ----------

type AmplitudeModule = typeof import("@amplitude/analytics-browser");
let amplitude: Promise<AmplitudeModule> | null = null;

function loadAmplitude(key: string, deviceId: string): Promise<AmplitudeModule> {
  return import("@amplitude/analytics-browser").then((mod) => {
    mod.init(key, {
      deviceId,
      autocapture: false,
      trackingOptions: { ipAddress: false },
      fetchRemoteConfig: false,
    });
    return mod;
  });
}

// ---------- Registration ----------

if (typeof window !== "undefined") {
  registerProvider({
    name: "first-party",
    requiresConsent: true,
    send(record) {
      queue.push(record);
      if (queue.length >= BATCH_SIZE) flush();
      else schedule();
    },
  });
  window.addEventListener("pagehide", () => flush(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush(true);
  });

  if (GA4_ID) {
    registerProvider({
      name: "ga4",
      requiresConsent: true,
      send({ name, props, context }) {
        gtag ??= loadGa4(GA4_ID);
        gtag("event", name, { ...props, hero_variant: context.hero_variant ?? undefined, device_type: context.device_type });
      },
    });
  }

  if (AMPLITUDE_KEY) {
    registerProvider({
      name: "amplitude",
      requiresConsent: true,
      send({ name, props, context }) {
        // The anonymous per-tab session ID doubles as Amplitude's device ID: no extra identifier.
        amplitude ??= loadAmplitude(AMPLITUDE_KEY, context.session_id);
        void amplitude.then((a) =>
          a.track(name, { ...props, hero_variant: context.hero_variant, device_type: context.device_type }),
        );
      },
    });
  }
}

export const configuredProviders = {
  firstParty: true,
  ga4: Boolean(GA4_ID),
  amplitude: Boolean(AMPLITUDE_KEY),
};
