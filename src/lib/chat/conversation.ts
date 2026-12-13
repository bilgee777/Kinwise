import { INTERESTS, MAX_INTERESTS, PERSONALITIES, STYLES, type InterestId, type PersonalityId, type StyleId } from "@/config/onboarding";
import { validateCompanionName } from "@/lib/onboarding/validation";

/**
 * The chat request contract, shared by the browser and /api/chat.
 *
 * The server keeps no conversation state: the browser sends the companion
 * profile and the recent history with every message. So everything here is
 * untrusted input and is parsed, bounded and normalized before use.
 */

export const CHAT_LIMITS = {
  /** Characters per message the visitor can type. */
  userMessageChars: 800,
  /** Companion replies sent back as history can be longer. */
  assistantMessageChars: 4000,
  /** Most recent messages sent as context. Older ones stay on the device only. */
  historyMessages: 20,
  /** Messages kept on the device per conversation. */
  storedMessages: 200,
  maxBodyBytes: 48 * 1024,
} as const;

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface CompanionProfile {
  name: string;
  personality: PersonalityId;
  style: StyleId;
  interests: InterestId[];
}

export interface ChatRequest {
  companion: CompanionProfile;
  messages: ChatMessage[];
}

export type ParseResult = { ok: true; value: ChatRequest } | { ok: false; message: string };

const personalityIds = new Set<string>(PERSONALITIES.map((p) => p.id));
const styleIds = new Set<string>(STYLES.map((s) => s.id));
const interestIds = new Set<string>(INTERESTS.map((i) => i.id));

// C0/C1 control characters except tab and newline; also bidi overrides,
// which can make text display differently from what it contains.
const UNSAFE_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F‪-‮⁦-⁩]/g;

/** Strips control characters, normalizes newlines and trims. */
export function cleanText(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(UNSAFE_CHARS, "").replace(/\n{3,}/g, "\n\n").trim();
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseCompanion(raw: unknown): CompanionProfile | null {
  if (!isRecord(raw)) return null;
  const { name, personality, style, interests } = raw;
  if (typeof name !== "string" || validateCompanionName(name) !== null) return null;
  if (typeof personality !== "string" || !personalityIds.has(personality)) return null;
  if (typeof style !== "string" || !styleIds.has(style)) return null;
  if (!Array.isArray(interests) || interests.length > MAX_INTERESTS) return null;
  if (!interests.every((i) => typeof i === "string" && interestIds.has(i))) return null;
  return {
    name: name.trim(),
    personality: personality as PersonalityId,
    style: style as StyleId,
    interests: [...new Set(interests as InterestId[])],
  };
}

export function parseChatRequest(raw: unknown): ParseResult {
  if (!isRecord(raw)) return { ok: false, message: "Body must be a JSON object." };

  const companion = parseCompanion(raw.companion);
  if (!companion) return { ok: false, message: "Unknown or invalid companion." };

  const list = raw.messages;
  if (!Array.isArray(list) || list.length === 0) return { ok: false, message: "Send at least one message." };
  if (list.length > CHAT_LIMITS.historyMessages) {
    return { ok: false, message: `Send at most ${CHAT_LIMITS.historyMessages} messages of history.` };
  }

  const messages: ChatMessage[] = [];
  for (const item of list) {
    if (!isRecord(item)) return { ok: false, message: "Invalid message." };
    const { role, content } = item;
    if (role !== "user" && role !== "assistant") return { ok: false, message: "Invalid message role." };
    if (typeof content !== "string") return { ok: false, message: "Invalid message." };
    const text = cleanText(content);
    const max = role === "user" ? CHAT_LIMITS.userMessageChars : CHAT_LIMITS.assistantMessageChars;
    if (text.length === 0) return { ok: false, message: "Messages can't be empty." };
    if (text.length > max) return { ok: false, message: `Messages are limited to ${max} characters.` };
    messages.push({ role, content: text });
  }
  if (messages[messages.length - 1].role !== "user") return { ok: false, message: "The last message must be yours." };

  return { ok: true, value: { companion, messages } };
}

/** The slice of a stored conversation that is sent as context: the most recent messages. */
export function contextWindow(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.slice(-CHAT_LIMITS.historyMessages).map(({ role, content }) => ({ role, content }));
}
