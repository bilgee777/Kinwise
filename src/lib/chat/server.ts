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
  const stream = await openai().responses.create(
    {
      model: process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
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
      try {
        for await (const event of stream) {
          if (event.type === "response.output_text.delta") controller.enqueue(encoder.encode(event.delta));
          else if (event.type === "error" || event.type === "response.failed") throw new Error("upstream_stream_error");
        }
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
