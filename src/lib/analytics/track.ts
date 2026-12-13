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

/**
 * Centralized tracking entry point.
 *
 * Components never talk to GA4 or Amplitude directly — they call `track()`.
 * track() adds an anonymous context, strips anything that is not an
 * enum/number/boolean, then fans the record out to registered providers.
 *
 * Providers today:
 *  - console (development only)
 *  - window event bus: dispatches `soulsync:analytics` DOM events. Stays in
 *    the browser; used by tests and, on Day 4, by the first-party collector.
 * Day 4 adds GA4 + Amplitude providers behind consent.
 *
 * Tracking must never break the UI, so provider errors are swallowed.
 */

export const ANALYTICS_DOM_EVENT = "soulsync:analytics";

export interface AnalyticsProvider {
  name: string;
  send: (record: AnalyticsRecord) => void;
}

const providers: AnalyticsProvider[] = [];

export function registerProvider(provider: AnalyticsProvider): void {
  if (!providers.some((p) => p.name === provider.name)) providers.push(provider);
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
    try {
      provider.send(record);
    } catch {
      // An unavailable analytics service must not affect the user experience.
    }
  }
}
