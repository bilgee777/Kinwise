"use client";

import { useSyncExternalStore } from "react";
import { setAnalyticsConsent, type ConsentState } from "@/lib/analytics/track";

/**
 * Analytics consent, stored on this device only (localStorage).
 * Same external-store pattern as the onboarding state: no hydration
 * mismatch, and other tabs follow a decision through the `storage` event.
 *
 * Versioned: bumping CONSENT_VERSION (e.g. when a new analytics vendor is
 * added) asks everyone again.
 */

const STORAGE_KEY = "soulsync:consent";
export const CONSENT_VERSION = 1;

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

function getSnapshot(): ConsentState {
  if (cache === null) {
    cache = read();
    setAnalyticsConsent(cache);
  }
  return cache;
}

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    cache = read();
    setAnalyticsConsent(cache);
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
  cache = analytics ? "granted" : "denied";
  setAnalyticsConsent(cache);
  emit();
}

/** Re-opens the banner (footer "Privacy settings"). */
export function resetConsent(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  cache = "unknown";
  setAnalyticsConsent(cache);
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
