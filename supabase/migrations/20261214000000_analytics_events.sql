-- SoulSync AI — Day 4 first-party analytics.
--
-- Raw, anonymous events from /api/events (only after the visitor accepted
-- analytics). No user ID, no IP address, no free text: props are validated
-- against the event catalogue before insert. RLS on, no policies: only the
-- server (service role) can read or write.

create table if not exists public.analytics_events (
  event_id        text primary key,            -- client-generated; makes retries idempotent
  name            text not null,
  props           jsonb not null default '{}'::jsonb,
  session_id      text not null,               -- random per browser tab
  occurred_at     timestamptz not null,
  received_at     timestamptz not null default now(),
  path            text not null,
  device_type     text not null check (device_type in ('mobile', 'tablet', 'desktop')),
  hero_variant    text check (hero_variant in ('A', 'B')),
  schema_version  integer not null
);

-- Dashboard queries filter by time, then group by event/session/variant.
create index if not exists analytics_events_occurred_idx on public.analytics_events (occurred_at desc);
create index if not exists analytics_events_name_occurred_idx on public.analytics_events (name, occurred_at desc);
create index if not exists analytics_events_session_idx on public.analytics_events (session_id);

alter table public.analytics_events enable row level security;

-- Retention: anonymous events older than 13 months are not needed for this demo.
-- Schedule with pg_cron if available:
--   select cron.schedule('purge-analytics', '0 3 * * *',
--     $$delete from public.analytics_events where occurred_at < now() - interval '13 months'$$);
