"use client";

import {
  EVENT_SCHEMA_VERSION,
  type AnalyticsEventMap,
  type AnalyticsEventName,
  type AnalyticsRecord,
  type DeviceType,
  type EventContext,
} from "./events";
import { sanitizeProps } from "./sanitize";
import { HERO_VARIANT_COOKIE } from "@/config/experiments";
import { readVariantCookie } from "@/lib/experiments/assignment";

/**
 * Centralized tracking entry point.
 *
 * Components never talk to GA4 or Amplitude directly — they call `track()`.
 * track() adds an anonymous context, strips anything that is not an
 * enum/number/boolean, then fans the record out to registered providers.
 *
 * Providers:
 *  - window event bus: dispatches `soulsync:analytics` DOM events. Stays in
 *    the browser (tests, debugging). No consent needed: nothing leaves the page.
 *  - console (development only)
 *  - first-party collector, GA4, Amplitude (lib/analytics/providers.ts):
 *    `requiresConsent`. Nothing is sent before the visitor accepts analytics.
 *    Events tracked before a decision wait in a small in-memory buffer, then
 *    are flushed on accept or dropped on decline — so the A/B denominator
 *    (landing exposure) is not lost for people who accept a few seconds later.
 *
 * Tracking must never break the UI, so provider errors are swallowed.
 */

export const ANALYTICS_DOM_EVENT = "soulsync:analytics";

export interface AnalyticsProvider {
  name: string;
  /** Sends data off the device: only runs after the visitor granted analytics consent. */
  requiresConsent?: boolean;
  send: (record: AnalyticsRecord) => void;
}

export type ConsentState = "unknown" | "granted" | "denied";

const providers: AnalyticsProvider[] = [];
let consent: ConsentState = "unknown";
/** Records waiting for a consent decision. Bounded so it can't grow without limit. */
const pending: AnalyticsRecord[] = [];
const MAX_PENDING = 200;

function deliver(provider: AnalyticsProvider, record: AnalyticsRecord) {
  try {
    provider.send(record);
  } catch {
    // An unavailable analytics service must not affect the user experience.
  }
}

export function registerProvider(provider: AnalyticsProvider): void {
  if (providers.some((p) => p.name === provider.name)) return;
  providers.push(provider);
  // A provider registered after consent still receives what was waiting.
  if (provider.requiresConsent && consent === "granted") {
    for (const record of pending) deliver(provider, record);
  }
}

/** Called by the consent store. Flushes the buffer on grant, discards it on deny. */
export function setAnalyticsConsent(next: ConsentState): void {
  consent = next;
  if (next === "unknown") return;
  if (next === "granted") {
    for (const record of pending) {
      for (const provider of providers) if (provider.requiresConsent) deliver(provider, record);
    }
  }
  pending.length = 0;
}

// ---------- Context ----------

const SESSION_KEY = "soulsync:sid";
let memorySessionId: string | null = null;

function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Anonymous per-tab session ID. Survives reloads, resets when the tab closes. */
export function getSessionId(): string {
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = randomId();
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    memorySessionId ??= randomId();
    return memorySessionId;
  }
}

function getDeviceType(): DeviceType {
  const width = window.innerWidth;
  if (width < 768) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

function buildContext(): EventContext {
  return {
    event_id: randomId(),
    session_id: getSessionId(),
    timestamp: new Date().toISOString(),
    path: window.location.pathname,
    device_type: getDeviceType(),
    hero_variant: readVariantCookie(HERO_VARIANT_COOKIE),
    schema_version: EVENT_SCHEMA_VERSION,
  };
}

// ---------- Built-in providers ----------

registerProvider({
  name: "window-bus",
  send: (record) => window.dispatchEvent(new CustomEvent(ANALYTICS_DOM_EVENT, { detail: record })),
});

if (process.env.NODE_ENV === "development") {
  registerProvider({
    name: "console",
    send: (record) => console.debug(`[analytics] ${record.name}`, record.props),
  });
}

// ---------- Public API ----------

export function track<E extends AnalyticsEventName>(event: E, props: AnalyticsEventMap[E]): void {
  if (typeof window === "undefined") return;

  const { safe, dropped } = sanitizeProps(props);
  if (dropped.length > 0 && process.env.NODE_ENV !== "production") {
    console.warn(`[analytics] dropped unsafe properties from "${event}":`, dropped);
  }

  const record = { name: event, props: safe as AnalyticsEventMap[E], context: buildContext() } satisfies AnalyticsRecord<E>;

  for (const provider of providers) {
    if (!provider.requiresConsent || consent === "granted") deliver(provider, record);
  }
  if (consent === "unknown" && pending.length < MAX_PENDING) pending.push(record);
}
