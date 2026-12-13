"use client";

import { useSyncExternalStore } from "react";
import { CHAT_LIMITS, cleanText, type ChatRole } from "./conversation";

/**
 * The conversation lives in this browser only (localStorage), like the
 * onboarding answers. The server is stateless and keeps nothing.
 *
 * A conversation belongs to one companion: changing the companion's name,
 * personality or style starts a new one (the `companionKey`).
 */

const STORAGE_KEY = "soulsync:chat";
const VERSION = 1;

export interface StoredMessage {
  id: string;
  role: ChatRole;
  content: string;
  at: number;
}

export interface StoredChat {
  v: typeof VERSION;
  companionKey: string;
  messages: StoredMessage[];
}

const EMPTY: StoredChat = { v: VERSION, companionKey: "", messages: [] };

let cache: StoredChat | null = null;
const listeners = new Set<() => void>();

/** Parses untrusted storage: anything malformed is dropped. */
export function parseStoredChat(raw: unknown): StoredChat {
  if (!raw || typeof raw !== "object") return EMPTY;
  const data = raw as Record<string, unknown>;
  if (data.v !== VERSION || typeof data.companionKey !== "string" || !Array.isArray(data.messages)) return EMPTY;
  const messages: StoredMessage[] = [];
  for (const m of data.messages.slice(-CHAT_LIMITS.storedMessages)) {
    if (!m || typeof m !== "object") continue;
    const { id, role, content, at } = m as Record<string, unknown>;
    if (typeof id !== "string" || (role !== "user" && role !== "assistant") || typeof content !== "string") continue;
    const text = cleanText(content).slice(0, CHAT_LIMITS.assistantMessageChars);
    if (!text) continue;
    messages.push({ id, role, content: text, at: typeof at === "number" && Number.isFinite(at) ? at : 0 });
  }
  return { v: VERSION, companionKey: data.companionKey, messages };
}

function read(): StoredChat {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? parseStoredChat(JSON.parse(raw)) : EMPTY;
  } catch {
    return EMPTY;
  }
}

function write(next: StoredChat) {
  cache = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or disabled: the conversation keeps working in memory.
  }
  for (const listener of listeners) listener();
}

function getSnapshot(): StoredChat {
  cache ??= read();
  return cache;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cache = read();
      for (const l of listeners) l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function newMessageId(): string {
  return crypto.randomUUID();
}

/** Appends messages to the companion's conversation, starting a new one if the companion changed. */
export function appendMessages(companionKey: string, messages: StoredMessage[]): void {
  const current = getSnapshot();
  const base = current.companionKey === companionKey ? current.messages : [];
  write({ v: VERSION, companionKey, messages: [...base, ...messages].slice(-CHAT_LIMITS.storedMessages) });
}

export function clearChat(): void {
  write(EMPTY);
}

/** null until hydrated on the client. */
export function useStoredChat(): StoredChat | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
