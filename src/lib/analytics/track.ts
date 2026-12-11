"use client";

import type { AnalyticsEventMap, AnalyticsEventName } from "./events";

/**
 * Centralized tracking entry point.
 *
 * Components never talk to GA4 or Amplitude directly — they call `track()`.
 * Day 4 registers real providers (GA4, Amplitude, first-party event store)
 * behind consent checks. Until then, events are logged in development only.
 *
 * Tracking must never break the UI, so provider errors are swallowed.
 */

export interface AnalyticsProvider {
  name: string;
  track: <E extends AnalyticsEventName>(event: E, props: AnalyticsEventMap[E]) => void;
}

const providers: AnalyticsProvider[] = [];

export function registerProvider(provider: AnalyticsProvider): void {
  if (!providers.some((p) => p.name === provider.name)) providers.push(provider);
}

export function track<E extends AnalyticsEventName>(event: E, props: AnalyticsEventMap[E]): void {
  if (process.env.NODE_ENV === "development") {
    console.debug(`[analytics] ${event}`, props);
  }
  for (const provider of providers) {
    try {
      provider.track(event, props);
    } catch {
      // An unavailable analytics service must not affect the user experience.
    }
  }
}
