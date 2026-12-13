"use client";

import { useSyncExternalStore } from "react";
import { setAnalyticsConsent, type ConsentState } from "@/lib/analytics/track";
import { CONSENT_DECIDED_ATTRIBUTE, CONSENT_STORAGE_KEY, CONSENT_VERSION } from "./constants";

/**
 * Analytics consent, stored on this device only (localStorage).
 * Same external-store pattern as the onboarding state: no hydration
 * mismatch, and other tabs follow a decision through the `storage` event.
 *
 * Versioned: bumping CONSENT_VERSION (e.g. when a new analytics vendor is
 * added) asks everyone again.
 *
 * The banner is server-rendered. A pre-paint script (constants.ts) marks
 * <html data-consent="decided"> for returning visitors so CSS hides it before
 * React loads; `apply()` keeps that attribute in sync afterwards.
 */

const STORAGE_KEY = CONSENT_STORAGE_KEY;
export { CONSENT_VERSION };

interface StoredConsent {
  v: number;
  analytics: boolean;
  /** ISO timestamp of the decision, for the record. */
  at: string;
}

let cache: ConsentState | null = null;
const listeners = new Set<() => void>();

function read(): ConsentState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return "unknown";
    const parsed = JSON.parse(raw) as Partial<StoredConsent>;
    if (parsed.v !== CONSENT_VERSION || typeof parsed.analytics !== "boolean") return "unknown";
    return parsed.analytics ? "granted" : "denied";
  } catch {
    return "unknown";
  }
}

/** Applies a state to the tracking gate and the pre-paint marker on <html>. */
function apply(state: ConsentState) {
  cache = state;
  setAnalyticsConsent(state);
  if (state === "unknown") document.documentElement.removeAttribute(CONSENT_DECIDED_ATTRIBUTE);
  else document.documentElement.setAttribute(CONSENT_DECIDED_ATTRIBUTE, "decided");
}

function getSnapshot(): ConsentState {
  if (cache === null) apply(read());
  return cache as ConsentState;
}

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    apply(read());
    emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function setConsent(analytics: boolean): void {
  const value: StoredConsent = { v: CONSENT_VERSION, analytics, at: new Date().toISOString() };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable: the decision still applies to this page view */
  }
  apply(analytics ? "granted" : "denied");
  emit();
}

/** Re-opens the banner (footer "Privacy settings"). */
export function resetConsent(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  apply("unknown");
  emit();
}

/** null until hydrated. */
export function useConsent(): ConsentState | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** Initializes the tracking gate as early as possible, before any component subscribes. */
export function initConsent(): void {
  getSnapshot();
}
