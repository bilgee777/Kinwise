"use client";

import { useEffect } from "react";
import type { AnalyticsEventMap, AnalyticsEventName } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";

/**
 * Emits an event once per `onceKey` in this tab, so reloading a success or
 * cancel page does not count the same checkout twice. Renders nothing.
 */
export function TrackOnce<E extends AnalyticsEventName>({
  event,
  props,
  onceKey,
}: {
  event: E;
  props: AnalyticsEventMap[E];
  onceKey?: string;
}) {
  const serialized = JSON.stringify(props);
  useEffect(() => {
    if (onceKey) {
      const key = `soulsync:once:${event}:${onceKey}`;
      try {
        if (window.sessionStorage.getItem(key)) return;
        window.sessionStorage.setItem(key, "1");
      } catch {
        /* storage unavailable: track anyway */
      }
    }
    track(event, JSON.parse(serialized) as AnalyticsEventMap[E]);
  }, [event, serialized, onceKey]);
  return null;
}
