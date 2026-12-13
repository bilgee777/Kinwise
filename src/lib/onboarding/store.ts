"use client";

import { useSyncExternalStore } from "react";
import { initialOnboardingState, parseOnboardingState, type OnboardingState } from "./state";

/**
 * A tiny localStorage-backed external store, read through useSyncExternalStore.
 *
 * Why not useState + useEffect? The server has no localStorage, so the first
 * client render must match the server (null = "not hydrated yet"). With
 * useSyncExternalStore React handles that hand-off for us, with no
 * hydration mismatch and no setState-in-effect flicker. It also lets two
 * tabs stay in sync through the `storage` event.
 *
 * Data stays on this device only. Nothing here is sent to any server.
 */

const STORAGE_KEY = "soulsync:onboarding";

let cache: OnboardingState | null = null;
const listeners = new Set<() => void>();

function readFromStorage(): OnboardingState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? parseOnboardingState(JSON.parse(raw)) : initialOnboardingState;
  } catch {
    // Corrupt JSON or storage disabled (e.g. some private modes): start fresh.
    return initialOnboardingState;
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function getSnapshot(): OnboardingState {
  if (cache === null) cache = readFromStorage();
  return cache;
}

function getServerSnapshot(): OnboardingState | null {
  return null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cache = readFromStorage();
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function updateOnboarding(updater: (state: OnboardingState) => OnboardingState): void {
  const current = getSnapshot();
  const next = updater(current);
  if (next === current) return;
  cache = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable: keep working in memory.
  }
  emit();
}

export function resetOnboarding(): void {
  cache = initialOnboardingState;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  emit();
}

/** Returns null until hydrated on the client, then the persisted state. */
export function useOnboardingState(): OnboardingState | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
