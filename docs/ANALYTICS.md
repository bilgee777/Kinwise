# Analytics events

Source of truth: [`src/lib/analytics/events.ts`](../src/lib/analytics/events.ts). Schema version: **5** (Day 5: chat events added; the collector still accepts v4 records, whose shapes did not change. Day 4: `hero_variant` added to the context. Day 3: checkout events finalized, `checkout_canceled` added, `subscription_created` removed — subscriptions are a server-side fact stored in Postgres, not a browser event).

## How tracking works

```
component ──track(name, props)──▶ sanitizeProps() ──▶ + EventContext ──▶ providers
                                                                         ├─ window bus (soulsync:analytics DOM event)
                                                                         ├─ console (development only)
                                                                         └─ consent granted? ─┬─ /api/events → Postgres
                                                                                              ├─ GA4 (if configured)
                                                                                              └─ Amplitude (if configured)
```

- **Typed:** each event name maps to one property shape; wrong props fail at compile time.
- **Anonymous context** on every event: `event_id`, `session_id` (random, per browser tab, stored in `sessionStorage`), `timestamp`, `path`, `device_type`, `hero_variant` (`A`, `B` or `null`, read from the experiment cookie), `schema_version`. No user ID, no IP-derived data, no fingerprinting.
- **Privacy guard** (`sanitize.ts`): only numbers, booleans, lowercase identifier strings and single uppercase letters (variant IDs) survive; denylisted keys (`name`, `message`, `interests`, …) are always dropped. Free text cannot pass even if mistyped.
  - *Fixed on Day 4:* single uppercase letters were rejected before, which silently removed `variant: "A"/"B"` from landing events since Day 1.
- **Failure-safe:** a throwing provider never breaks the UI.

## Consent

- The banner is server-rendered and appears on first visit. A pre-paint script in `<head>` marks `<html data-consent="decided">` for returning visitors, so CSS hides it before React loads (no flash, and no waiting for JS: on mobile it is often the LCP element). It is non-modal, and Accept and Decline carry equal weight. The choice is stored in `localStorage` (`soulsync:consent`, versioned) and can be changed from the footer ("Privacy settings").
- Providers that send data off the device are marked `requiresConsent`. Until the visitor chooses, their records wait in a bounded buffer (200). Accept flushes the buffer, so the session that accepted is complete. Decline drops it.
- The window bus and the development console stay local and always run (tests rely on the bus).
- GA4's script is injected only after consent, with `send_page_view: false` (page views are our own events). Amplitude is lazy-loaded with autocapture, IP tracking and remote config off, and uses `session_id` as its device ID.

## First-party collector: `POST /api/events`

| Check | Response |
| --- | --- |
| Cross-origin request | 403 |
| Body over 64 KB | 413 |
| Not `{ events: [...] }` with 1–50 items | 400 |
| Over 300 events per minute per client | 429 |
| Store unavailable | 503 |
| Otherwise | 202 `{ accepted, rejected, stored }` |

Each record is validated on its own against an exact per-event property schema (`schema.ts`): required and optional keys, enums, ranges, ID and path formats, a supported `schema_version` (4 or 5), and a timestamp no more than 24 h old or 5 min in the future. Invalid records are counted as `rejected` and never stored. The context is rebuilt field by field, so unknown keys can't ride along. `event_id` is the primary key, so a retried batch is stored once.

Storage is the `analytics_events` table ([migration](../supabase/migrations/20261214000000_analytics_events.sql), RLS on, service role only) when Supabase is configured, otherwise an in-memory store capped at 50,000 records.

## What is never sent

Companion names, chat messages, chosen interests (only the **count**), free-text answers, payment details, emails. An E2E test (`never sends personal answers or names to analytics`) asserts this on the real event stream.

## Event catalogue

| Event | When | Properties |
| --- | --- | --- |
| `landing_page_viewed` | Landing mount | `variant` |
| `experiment_exposed` | Landing rendered — once per session | `experiment_key`, `variant` |
| `cta_clicked` | Any landing CTA | `location`, `variant`, `plan_id?` |
| `onboarding_started` | First onboarding load in a session | `entry_point` (`hero`, `nav`, `pricing`, `final_cta`, `mobile_nav`, `direct`), `resumed`, `intended_plan_id?` |
| `onboarding_step_viewed` | Each step shown | `step_id`, `step_index`, `total_steps` |
| `onboarding_step_completed` | Valid Continue on a step | `step_id`, `step_index`, `total_steps`, `time_on_step_ms`, `selection_count?` (interests only) |
| `onboarding_step_back` | Back button or progress jump | `from_step_id`, `to_step_id` |
| `onboarding_validation_failed` | Continue blocked by validation | `step_id` |
| `onboarding_completed` | Preview step completed (companion fully defined) — once | `duration_ms`, `total_steps` |
| `companion_created` | Same moment as above | `personality`, `communication_style`, `palette`, `interest_count` |
| `paywall_viewed` | Plan step shown, or `/pricing` loaded | `source` (`onboarding`, `pricing_page`) |
| `plan_selected` | Plan step confirmed, or a plan chosen on `/pricing` | `plan_id`, `source`, `preselected` |
| `checkout_started` | Server created a checkout and the browser is redirected | `plan_id`, `mode` (`stripe_test`, `simulated`) |
| `checkout_failed` | Checkout could not start, or the payment failed | `plan_id`, `reason` (`card_declined`, `session_expired`, `unavailable`, `server_error`, `network_error`) |
| `checkout_canceled` | Cancel page reached (user left Stripe / the simulated page) | `plan_id`, `mode` |
| `checkout_completed` | Success page, **after the server verified the payment** — once per checkout session, reloads don't count | `plan_id`, `mode` |
| `chat_viewed` | `/chat` loaded | `mode` (`openai`, `demo`), `has_companion` |
| `chat_message_sent` | Visitor sent a message | `mode`, `turn_index` (1 = first message of the conversation), `suggested` (a suggestion chip was used) |
| `chat_reply_received` | Reply finished streaming | `mode`, `turn_index`, `latency_ms` |
| `chat_reply_failed` | No reply | `mode`, `reason` (`rate_limited`, `invalid`, `upstream_error`, `network_error`) |

Chat events never carry message text, its length or the companion's name. An E2E test asserts that a typed message never appears in the event stream.

`checkout_failed.reason` is a bounded enum on purpose: raw error messages can contain anything (including payment details) and never reach analytics.

Personality, style and palette are bounded product-configuration enums (properties of the companion, not of the person), so they are safe to aggregate. Which interests someone picked is treated as a personal answer.

## Funnel metrics

`computeOnboardingFunnel(records)` in `src/lib/analytics/funnel.ts` (unit-tested) counts **unique sessions**:

| Metric | Formula |
| --- | --- |
| Reached step | sessions with `onboarding_step_viewed` for the step |
| Completed step | sessions with `onboarding_step_completed` for the step |
| Drop-off (abandonment) | reached − completed |
| Step completion rate | completed ÷ reached |
| Step abandonment rate | drop-off ÷ reached |
| Conversion from start | completed ÷ sessions with `onboarding_started` |
| Onboarding completion rate | sessions with `onboarding_completed` ÷ started |

Ratios with a zero denominator return `0`, never `NaN`. `biggestDropOff` names the step losing the most sessions.

Known limitation: a session that reloads mid-step and continues later in a *new tab* counts as a new session (and `resumed: true` on its start event lets the dashboard separate those).
