import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { AnalyticsRecord } from "../events";

/**
 * Storage for first-party analytics events: Supabase when configured,
 * otherwise a bounded in-memory buffer (development, tests, keyless demo).
 */
export interface EventStore {
  readonly kind: "supabase" | "memory";
  /** Inserts records; duplicates (same event_id) are ignored. Returns how many were new. */
  insert(records: readonly AnalyticsRecord[]): Promise<number>;
  /** Records that occurred at or after `since`, oldest first. */
  list(since: Date): Promise<AnalyticsRecord[]>;
}

const MEMORY_LIMIT = 50_000;

function createMemoryStore(): EventStore {
  const byId = new Map<string, AnalyticsRecord>();
  return {
    kind: "memory",
    async insert(records) {
      let inserted = 0;
      for (const r of records) {
        if (byId.has(r.context.event_id)) continue;
        byId.set(r.context.event_id, r);
        inserted++;
        // Drop the oldest entries first (Map keeps insertion order).
        if (byId.size > MEMORY_LIMIT) byId.delete(byId.keys().next().value as string);
      }
      return inserted;
    },
    async list(since) {
      const t = since.getTime();
      return [...byId.values()]
        .filter((r) => Date.parse(r.context.timestamp) >= t)
        .sort((a, b) => a.context.timestamp.localeCompare(b.context.timestamp));
    },
  };
}

interface EventRow {
  event_id: string;
  name: string;
  props: Record<string, unknown>;
  session_id: string;
  occurred_at: string;
  path: string;
  device_type: AnalyticsRecord["context"]["device_type"];
  hero_variant: AnalyticsRecord["context"]["hero_variant"];
  schema_version: number;
}

function createSupabaseStore(url: string, key: string): EventStore {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    kind: "supabase",
    async insert(records) {
      if (records.length === 0) return 0;
      const rows: EventRow[] = records.map((r) => ({
        event_id: r.context.event_id,
        name: r.name,
        props: r.props as Record<string, unknown>,
        session_id: r.context.session_id,
        occurred_at: r.context.timestamp,
        path: r.context.path,
        device_type: r.context.device_type,
        hero_variant: r.context.hero_variant,
        schema_version: r.context.schema_version,
      }));
      const { data, error } = await db
        .from("analytics_events")
        .upsert(rows, { onConflict: "event_id", ignoreDuplicates: true })
        .select("event_id");
      if (error) throw new Error(`Supabase insert failed: ${error.message}`);
      return data?.length ?? 0;
    },
    async list(since) {
      const out: AnalyticsRecord[] = [];
      const PAGE = 1000;
      // Paged read; the dashboard caps its window, so this stays bounded.
      for (let from = 0; from < 200_000; from += PAGE) {
        const { data, error } = await db
          .from("analytics_events")
          .select("event_id, name, props, session_id, occurred_at, path, device_type, hero_variant, schema_version")
          .gte("occurred_at", since.toISOString())
          .order("occurred_at", { ascending: true })
          .range(from, from + PAGE - 1)
          .returns<EventRow[]>();
        if (error) throw new Error(`Supabase read failed: ${error.message}`);
        for (const row of data ?? []) {
          out.push({
            name: row.name,
            props: row.props,
            context: {
              event_id: row.event_id,
              session_id: row.session_id,
              timestamp: row.occurred_at,
              path: row.path,
              device_type: row.device_type,
              hero_variant: row.hero_variant,
              schema_version: row.schema_version,
            },
          } as AnalyticsRecord);
        }
        if (!data || data.length < PAGE) break;
      }
      return out;
    },
  };
}

const g = globalThis as typeof globalThis & { __soulsyncEventStore?: EventStore };

export function getEventStore(): EventStore {
  if (!g.__soulsyncEventStore) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    g.__soulsyncEventStore = url && key ? createSupabaseStore(url, key) : createMemoryStore();
  }
  return g.__soulsyncEventStore;
}
