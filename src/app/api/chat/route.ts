import OpenAI from "openai";
import { CHAT_LIMITS, parseChatRequest } from "@/lib/chat/conversation";
import { demoReply } from "@/lib/chat/demo";
import { buildInstructions } from "@/lib/chat/persona";
import { crisisReply, signalsCrisis } from "@/lib/chat/safety";
import { chatMode, openAiReplyStream, textStream } from "@/lib/chat/server";
import { isSameOrigin, jsonError } from "@/lib/http/request";
import { clientKey, createRateLimiter } from "@/lib/http/rate-limit";

/**
 * POST /api/chat  { companion, messages }  →  text/plain stream (the reply)
 *
 * Stateless: the browser sends the companion profile and recent history.
 * Response headers say how the reply was produced (`X-Chat-Mode`, and
 * `X-Chat-Safety: crisis` for the fixed safety reply).
 *
 * Two limits per client: a burst limit and an hourly budget, so one visitor
 * can't run up the OpenAI bill. In memory, per instance (see rate-limit.ts).
 */

export const maxDuration = 60;

const perMinute = createRateLimiter({ limit: 8, windowMs: 60_000 });
const perHour = createRateLimiter({ limit: 60, windowMs: 3_600_000 });

function streamResponse(body: ReadableStream<Uint8Array>, headers: Record<string, string>): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function rateLimited(retryAfterSeconds: number): Response {
  return Response.json(
    { error: "rate_limited", message: "You're sending messages quickly. Take a breath and try again in a moment." },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds), "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "forbidden", "Cross-site request rejected.");

  const text = await request.text();
  if (text.length > CHAT_LIMITS.maxBodyBytes) return jsonError(413, "payload_too_large", "Conversation too long to send.");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return jsonError(400, "invalid_json", "Body must be JSON.");
  }
  const parsed = parseChatRequest(body);
  if (!parsed.ok) return jsonError(400, "invalid_request", parsed.message);

  const key = clientKey(request);
  const burst = perMinute(key);
  if (!burst.ok) return rateLimited(burst.retryAfterSeconds);
  const hourly = perHour(key);
  if (!hourly.ok) return rateLimited(hourly.retryAfterSeconds);

  const { companion, messages } = parsed.value;
  const mode = chatMode();
  const last = messages[messages.length - 1].content;

  if (signalsCrisis(last)) {
    return streamResponse(textStream(crisisReply(companion.name)), { "X-Chat-Mode": mode, "X-Chat-Safety": "crisis" });
  }

  if (mode === "demo") {
    return streamResponse(textStream(demoReply(companion, messages)), { "X-Chat-Mode": "demo" });
  }

  try {
    const stream = await openAiReplyStream(buildInstructions(companion), messages, request.signal);
    return streamResponse(stream, { "X-Chat-Mode": "openai" });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    // Log the kind of failure, never the conversation.
    const status = error instanceof OpenAI.APIError ? error.status : undefined;
    console.error("[chat] OpenAI request failed", { status, name: error instanceof Error ? error.name : "unknown" });
    if (status === 429) return jsonError(503, "busy", "Your companion is very busy right now. Try again in a minute.");
    return jsonError(502, "upstream_error", "Your companion couldn't reply just now. Try again.");
  }
}
