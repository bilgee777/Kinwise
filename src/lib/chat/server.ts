import "server-only";

import OpenAI from "openai";
import type { ChatMode } from "@/lib/analytics/events";
import type { ChatMessage } from "./conversation";

/**
 * Server-side reply generation. With OPENAI_API_KEY the reply streams from
 * the OpenAI Responses API; without it the app runs in a labeled demo mode.
 *
 * Nothing is persisted here: `store: false` asks OpenAI not to keep the
 * response, and this server logs no message text.
 */

export const DEFAULT_OPENAI_MODEL = "gpt-6-luna";
const MAX_OUTPUT_TOKENS = 800;
const TIMEOUT_MS = 30_000;

type ReasoningEffort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: readonly ReasoningEffort[] = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];

/**
 * How much the model thinks before answering. A companion chat needs a fast,
 * natural reply, not multi-step reasoning: reasoning tokens add latency and
 * count against max_output_tokens, so a long think can end before any visible
 * text. The default model supports "none"; other models may require at least
 * "low", so a custom OPENAI_MODEL gets "low" unless OPENAI_REASONING_EFFORT says otherwise.
 */
export function reasoningEffort(model: string): ReasoningEffort {
  const configured = process.env.OPENAI_REASONING_EFFORT?.trim() as ReasoningEffort | undefined;
  if (configured && EFFORTS.includes(configured)) return configured;
  return model === DEFAULT_OPENAI_MODEL ? "none" : "low";
}

export function chatMode(): ChatMode {
  return process.env.OPENAI_API_KEY?.trim() ? "openai" : "demo";
}

let client: OpenAI | null = null;
function openai(): OpenAI {
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY?.trim(), timeout: TIMEOUT_MS, maxRetries: 1 });
  return client;
}

const encoder = new TextEncoder();

/**
 * Starts a streamed completion. Resolves once OpenAI accepted the request,
 * so auth, quota and validation errors surface as a rejected promise (and
 * become a clean HTTP error) instead of a half-written reply.
 */
export async function openAiReplyStream(
  instructions: string,
  messages: readonly ChatMessage[],
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  const stream = await openai().responses.create(
    {
      model,
      reasoning: { effort: reasoningEffort(model) },
      instructions,
      input: messages.map((m) => ({ role: m.role, content: m.content })),
      max_output_tokens: MAX_OUTPUT_TOKENS,
      store: false,
      stream: true,
    },
    { signal },
  );

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let wroteText = false;
      try {
        for await (const event of stream) {
          if (event.type === "response.output_text.delta") {
            if (event.delta) wroteText = true;
            controller.enqueue(encoder.encode(event.delta));
          } else if (event.type === "error" || event.type === "response.failed") throw new Error("upstream_stream_error");
        }
        // e.g. "incomplete" after spending the token budget: an error beats an empty bubble.
        if (!wroteText) throw new Error("upstream_empty_reply");
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
    cancel() {
      stream.controller.abort();
    },
  });
}

/** Streams a fixed text in small chunks, so demo and safety replies behave like model output. */
export function textStream(text: string, chunkDelayMs = 18): ReadableStream<Uint8Array> {
  const parts = text.match(/\S+\s*/g) ?? [text];
  let i = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (i >= parts.length) {
        controller.close();
        return;
      }
      if (chunkDelayMs > 0 && i > 0) await new Promise((resolve) => setTimeout(resolve, chunkDelayMs));
      controller.enqueue(encoder.encode(parts[i++]));
    },
  });
}
