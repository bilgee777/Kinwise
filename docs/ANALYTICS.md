# Analytics events

Source of truth: [`src/lib/analytics/events.ts`](../src/lib/analytics/events.ts). Schema version: **3** (Day 3: checkout events finalized, `checkout_canceled` added, `subscription_created` removed — subscriptions are a server-side fact stored in Postgres, not a browser event).

## How tracking works

```
component ──track(name, props)──▶ sanitizeProps() ──▶ + EventContext ──▶ providers
                                                                         ├─ window bus (soulsync:analytics DOM event)
                                                                         ├─ console (development only)
                                                                         └─ GA4 · Amplitude · /api/events   (Day 4, behind consent)
```

- **Typed:** each event name maps to one property shape; wrong props fail at compile time.
- **Anonymous context** on every event: `event_id`, `session_id` (random, per browser tab, stored in `sessionStorage`), `timestamp`, `path`, `device_type`, `schema_version`. No user ID, no IP-derived data, no fingerprinting.
- **Privacy guard** (`sanitize.ts`): only numbers, booleans and lowercase identifier strings survive; denylisted keys (`name`, `message`, `interests`, …) are always dropped. Free text cannot pass even if mistyped.
- **Failure-safe:** a throwing provider never breaks the UI.

## What is never sent

Companion names, chat messages, chosen interests (only the **count**), free-text answers, payment details, emails. An E2E test (`never sends personal answers or names to analytics`) asserts this on the real event stream.

## Event catalogue

| Event | When | Properties |
| --- | --- | --- |
| `landing_page_viewed` | Landing mount | `variant` |
| `experiment_exposed` | Day 4 | `experiment_key`, `variant` |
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
