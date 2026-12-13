-- SoulSync AI — Day 3 billing schema.
--
-- Written for Supabase Postgres. Apply with `supabase db push`, or paste into
-- the SQL editor. The app talks to these tables only from the server, with the
-- service-role key; RLS is enabled with no policies, so the public anon key
-- can neither read nor write them.

-- ---------------------------------------------------------------------------
-- Subscriptions: one row per completed checkout session.
-- ---------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id                      uuid primary key default gen_random_uuid(),
  -- Fulfillment is keyed on the checkout session, so running it twice
  -- (webhook + success page, or a webhook retry) updates the same row.
  checkout_session_id     text not null unique,
  plan_id                 text not null check (plan_id in ('monthly', 'annual')),
  mode                    text not null check (mode in ('stripe_test', 'simulated')),
  status                  text not null check (
                            status in ('active', 'trialing', 'past_due', 'unpaid',
                                       'canceled', 'incomplete', 'incomplete_expired', 'paused')
                          ),
  stripe_customer_id      text,
  stripe_subscription_id  text unique,
  current_period_end      timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists subscriptions_customer_idx
  on public.subscriptions (stripe_customer_id);

-- ---------------------------------------------------------------------------
-- Webhook idempotency: Stripe delivers events at least once, so every event
-- ID is claimed here before it is processed. A second delivery of the same
-- event hits the primary key and is acknowledged without being re-applied.
-- ---------------------------------------------------------------------------
create table if not exists public.stripe_webhook_events (
  id            text primary key,          -- Stripe event ID (evt_...)
  type          text not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz                -- null while processing
);

-- ---------------------------------------------------------------------------
-- Keep updated_at current.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: deny by default. Only the service role (server) has access.
-- ---------------------------------------------------------------------------
alter table public.subscriptions enable row level security;
alter table public.stripe_webhook_events enable row level security;
