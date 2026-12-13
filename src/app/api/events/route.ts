import type { AnalyticsRecord } from "@/lib/analytics/events";
import { validateRecord } from "@/lib/analytics/schema";
import { getEventStore } from "@/lib/analytics/server/event-store";
import { isSameOrigin, jsonError } from "@/lib/http/request";
import { clientKey, createRateLimiter } from "@/lib/http/rate-limit";

/**
 * POST /api/events  { events: AnalyticsRecord[] }   (max 50 per request, 64 KB)
 *
 * First-party analytics collector. The browser only calls it after the
 * visitor accepted analytics. Each record is validated against the event
 * catalogue; invalid ones are dropped and counted, valid ones stored.
 * Responds 202 so a beacon never waits on storage.
 */

const MAX_BYTES = 64 * 1024;
const MAX_EVENTS = 50;
const limiter = createRateLimiter({ limit: 300, windowMs: 60_000 });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError(403, "forbidden", "Cross-site request rejected.");

  const text = await request.text();
  if (text.length > MAX_BYTES) return jsonError(413, "payload_too_large", "Too many events in one request.");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return jsonError(400, "invalid_json", "Body must be JSON.");
  }
  const events = (body as { events?: unknown } | null)?.events;
  if (!Array.isArray(events) || events.length === 0 || events.length > MAX_EVENTS) {
    return jsonError(400, "invalid_batch", `Send 1–${MAX_EVENTS} events.`);
  }

  const limit = limiter(clientKey(request), events.length);
  if (!limit.ok) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const now = Date.now();
  const valid: AnalyticsRecord[] = [];
  for (const event of events) {
    const record = validateRecord(event, now);
    if (record) valid.push(record);
  }

  try {
    const stored = await getEventStore().insert(valid);
    return Response.json({ accepted: valid.length, rejected: events.length - valid.length, stored }, { status: 202 });
  } catch (error) {
    console.error("[events] store failed:", error);
    return jsonError(503, "store_unavailable", "Events could not be stored.");
  }
}
