# Roadmap & progress checklist

Legend: `[x]` done and verified · `[~]` partial · `[ ]` not started

## Specification status (audited at the start of Day 2)

| # | Spec area | Status | Notes |
| --- | --- | --- | --- |
| 1 | Design system | Done | Tokens, self-hosted fonts, original logo + avatar, reduced-motion support |
| 2 | Landing page | Done | All sections; no fabricated reviews or user counts |
| 3 | Onboarding funnel | **Done (Day 2)** | 6 steps, persistence, validation, transitions, keyboard support |
| 4 | Subscription & checkout | **Done (Day 3)** | `/pricing` comparison, checkout review, Stripe test mode + simulated fallback, verified success/cancel, signed idempotent webhook, Supabase schema |
| 5 | A/B testing engine | **Done (Day 4)** | `proxy.ts` 50/50 cookie assignment (no flicker, static variants), exposure tracking, z-test / CI / sample size / SRM, documented decision rule |
| 6 | Analytics integration | **Done (Day 4)** | Consent banner gates GA4, Amplitude and the first-party `/api/events` collector (validated, deduplicated, rate-limited, Postgres) |
| 7 | Growth dashboard | **Done (Day 4)** | `/dashboard`: KPIs, funnel, A/B comparison, trends, device and entry-point breakdowns, filters; labeled synthetic demo data, live data behind an access key |
| 8 | AI companion chat | **Done (Day 5)** | `/chat` with the onboarding companion; OpenAI streaming or labeled demo mode; stateless API, rate limits, safety reply |
| 9 | Engineering quality | Partial | Strict TS, lint, SEO, a11y, security headers, Lighthouse measured per page; no error monitoring or CSP yet |
| 10 | Testing | Done | Landing, onboarding, checkout, webhook, assignment, consent, collector, dashboard, chat (unit + E2E, desktop + mobile); load and visual regression not covered |
| 11 | Portfolio deliverables | Partial | README, architecture, analytics, A/B methodology, case study, demo script, interview Q&A, deployment guide; the Vercel deploy itself is done by the owner (see below) |

## Day 1 — Architecture, design system, landing page
- [x] Next.js 16 App Router, TypeScript strict, Tailwind v4, ESLint
- [x] Folder structure and architecture doc
- [x] Design tokens, self-hosted fonts, UI primitives
- [x] Original brand: logo mark, CompanionOrb avatar
- [x] Landing: header + mobile menu, hero, interactive preview, how it works, features, privacy, pricing, FAQ, final CTA, footer
- [x] SEO: metadata, Open Graph, robots, sitemap, icon
- [x] Typed analytics event catalogue + `track()`
- [x] Experiment copy for variants A/B (assignment comes Day 4)
- [x] Playwright e2e: landing tests × desktop + mobile
- [x] `tsc`, `eslint`, `next build` passing
- [x] Lighthouse measured locally (Lighthouse 12, production build, 2 runs each):
  - Desktop: Performance 100 · Accessibility 100 · Best Practices 100 · SEO 100 (LCP 0.7 s, CLS 0)
  - Mobile (simulated slow 4G): Performance 88–90 · Accessibility 100 · Best Practices 100 · SEO 100 (LCP 2.9–3.2 s, TBT 280 ms, CLS 0)
  - Optimization applied: `LazyMotion` + `m` components (mobile TBT 600 ms → 280 ms)
  - Open item for Day 5: mobile LCP render delay (display font swap on the hero `h1`). Day 5: Lighthouse reports the hero LCP as text with no load delay, so the font is not what delays it; see the Day 5 measurements

## Day 2 — Personalized onboarding funnel
- [x] Baseline check before changes: build, lint, typecheck all clean — no blocking issues
- [x] Steps: interests (1–5) → personality → communication style → name & color → personalized preview → plan
- [x] Live companion "stage" that reacts to every choice (desktop side panel, mobile compact strip)
- [x] Personalized scripted preview: greets by name, personality × style replies, uses first interest
- [x] Segmented progress indicator with jump-back to completed steps
- [x] Back button, browser back/forward (`?step=` via native `history.pushState`)
- [x] Step guard: URL cannot skip ahead; `/onboarding` resumes at furthest unlocked step
- [x] Persistent state: versioned localStorage store via `useSyncExternalStore`, tamper-safe parsing, cross-tab sync
- [x] Validation per step (pure functions, shared by UI and guard); errors shown only after a continue attempt
- [x] Accessibility: native radios/checkboxes, arrow keys, Enter submits, focus moves to each step heading, `role="alert"` errors
- [x] Direction-aware transitions, reduced-motion respected
- [x] Subscription entry point: plan step preselects landing choice (or annual), routes to `/checkout?plan=` or `/chat`
- [x] Landing CTAs carry attribution (`?from=hero|nav|pricing|…`) and plan preselection
- [x] Analytics: anonymous session context, runtime privacy guard, onboarding events, `computeOnboardingFunnel()`
- [x] Unit tests (Vitest): 23 passing — state transitions, validation, parsing, privacy guard, funnel math
- [x] E2E (Playwright): 30 passing — 7 landing + 8 onboarding scenarios, each on desktop + mobile
- [x] Lighthouse re-measured for `/onboarding` (Day 5: mobile 94–96, desktop 100)

## Day 3 — Plans, checkout, backend
- [x] Baseline before changes: Day 2 fix verified — full E2E suite 3× green, the previously flaky pricing → onboarding test 50/50
- [x] Supabase schema + migration (`subscriptions`, `stripe_webhook_events`, `updated_at` trigger, RLS deny-by-default) — applied twice on local Postgres 16 to check idempotency and constraints
- [x] Full paywall/comparison page `/pricing`: plan cards, accessible comparison `<table>`, billing FAQ; linked from the landing pricing section and sitemap
- [x] Checkout review `/checkout?plan=`: order summary, monthly ↔ annual switch with savings, companion personalization (name stays in the browser), mode notice
- [x] `/api/checkout`: Stripe Checkout (subscription, test keys only) or simulated fallback; input validation, same-origin check, bounded errors
- [x] Simulated payment page: no card fields, "succeeds" / "declined" outcomes, HMAC-signed sessions with expiry; disabled when Stripe is configured
- [x] Success page with server-side verification (Stripe re-fetch / signature check); forged, unpaid and expired sessions rejected; cancel page with no-charge message
- [x] One idempotent `fulfillCheckout()` shared by webhook and success page; reloads can't revive canceled plans
- [x] Webhook: raw-body signature verification, claim table for idempotency, claim release + 500 on failure, retry for out-of-order subscription events
- [x] Analytics: `checkout_started`, `checkout_failed` (bounded reasons), `checkout_canceled`, `checkout_completed` (once per session); schema v3
- [x] Unit tests: 41 passing (18 new: signed sessions, fulfillment, webhook processing, Stripe signature checks)
- [x] E2E: 47 passing (+ 3 API-only tests skipped on mobile) — checkout success, decline + retry, cancel, forged/unpaid sessions, plan switch, pricing page, API validation, webhook signature + idempotency
- [ ] Not verified here: a real Stripe test-mode payment and a live Supabase project (no keys/network in the build environment). Code paths are typed against the official SDKs; the simulated mode exercises the same verification and fulfillment logic.

## Day 4 — Experiments, analytics, dashboard
- [x] `proxy.ts` 50/50 assignment with a persistent 90-day cookie; `/` is rewritten to the statically prerendered `/lp/a` or `/lp/b`, so the first HTML byte already has the right headline (no flicker). `?variant=` forces a variant for QA; `/lp/*` redirects to `/`
- [x] `experiment_exposed` once per session; every event carries `hero_variant` in its context (schema v4), so onboarding and checkout conversions are attributed per variant
- [x] Consent banner (non-modal, Accept and Decline equally weighted, reopenable from the footer). Nothing leaves the browser before consent; events from before the choice are buffered and sent on accept, dropped on decline
- [x] Providers: GA4 (gtag loaded only after consent), Amplitude (lazy-loaded, no IP, no autocapture), first-party collector (batched, `sendBeacon` on page hide)
- [x] `/api/events`: same-origin, 64 KB / 50-event caps, per-client rate limit, strict per-event schema validation, deduplication by `event_id`; Supabase table + migration (memory store without keys)
- [x] Statistics module: two-proportion z-test, Wald CI, relative uplift, sample size, SRM χ² — unit-tested against SciPy/statsmodels values
- [x] `/dashboard`: 5 KPI tiles vs previous period, A/B panel with verdict and CI marks, cumulative rate per variant, sessions per day, 10-stage funnel, paid conversion by device, starts by entry point; date / device / entry point / data source filters in one row; every chart has a tooltip and a table view
- [x] Synthetic demo dataset: seeded and deterministic, `demo-` IDs, labeled on the page, never mixed with real events. Live data (`?data=live`) needs `DASHBOARD_ACCESS_KEY` in production (HTTP Basic auth in the proxy)
- [x] Methodology written up: [AB_TESTING.md](AB_TESTING.md)
- [x] Bug found and fixed: the Day 1 privacy guard dropped uppercase strings, so the `variant` prop (`"A"`/`"B"`) was silently removed from `landing_page_viewed` and `cta_clicked` since Day 1. Single uppercase letters are now allowed; a unit test and an E2E test cover it
- [x] Unit tests: 69 passing (stats, assignment, schema validation, metrics, synthetic data, rate limiter, access)
- [x] E2E: 67 passing (+ 7 API-only tests skipped on mobile) — assignment, persistence, forced variant, exposure, consent accept / decline / reopen, collector API, dashboard filters, live data access
- [ ] Not verified here: real GA4, Amplitude and Supabase projects (no keys or network in the build environment). Providers follow the official SDK APIs; the first-party collector is tested end to end with the memory store

## Day 5 — Quality, docs, deploy
- [x] Chat `/chat`: talks as the companion built in onboarding (name, personality, style, interests); empty state that links to onboarding when there is none
- [x] `/api/chat`: stateless (profile + last 20 messages per request), strict validation, same-origin, 48 KB cap, 8/min + 60/h per client; streams plain text
- [x] OpenAI Responses API (streaming, `store: false`, model via `OPENAI_MODEL`, default `gpt-6-luna`); upstream errors become clean 502/503 without logging message text
- [x] Demo mode without a key: scripted, personality- and style-aware replies, labeled in the UI and honest about being scripted
- [x] Safety: a fixed reply with emergency and helpline guidance for messages that clearly signal self-harm, in both modes, before any model call
- [x] Conversation stored in the browser only, with a two-step clear; stop button, retry on failure, Enter to send, Shift+Enter for a new line
- [x] Analytics schema v5: `chat_viewed`, `chat_message_sent`, `chat_reply_received`, `chat_reply_failed`: counts and timings only (v4 records still accepted)
- [x] Consent banner: server-rendered and hidden for returning visitors by a pre-paint script. It is the mobile LCP element on most pages, so it now paints with the page instead of waiting for JS
- [x] Bug fixed: wide tables (pricing comparison, dashboard) made mobile Chrome widen the layout viewport to ~540–600 px. Fixed with `contain: paint` on the scroll wrappers; CLS on `/dashboard` mobile 0.15 → 0
- [x] Accessibility: low-contrast price note on `/pricing` fixed (a11y 96 → 100); scrollable tables are focusable labeled regions
- [x] Security headers (`nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, HSTS), `X-Powered-By` removed
- [x] Unit tests: 109 passing (40 new: chat request parsing, persona, safety patterns incl. false positives, demo replies, stored-chat parsing, chat events, `/api/chat` route with a mocked OpenAI SDK, rate limit)
- [x] E2E: 94 passing (+ 8 API-only tests skipped on mobile), 2 full runs: chat (empty state, suggested + typed messages, privacy of the event stream, persistence + clear, crisis reply, error + retry, API limits), mobile viewport width on 6 pages (verified to fail without the fix), consent banner before JavaScript, onboarding → chat with the same companion
- [x] Docs: [case study](CASE_STUDY.md), [demo script](DEMO_SCRIPT.md), [interview Q&A](INTERVIEW_QA.md), [deployment guide](DEPLOYMENT.md)
- [x] Lighthouse 12.8, production build, local, simulated throttling. Mobile: 3 runs per page; desktop: 1 run (2 for `/`). Scores are Performance / Accessibility / Best Practices / SEO:

  | Page | Mobile performance (median, range) | Mobile LCP | Desktop | Other scores |
  | --- | --- | --- | --- | --- |
  | `/` | 83 (78–85) | 3.2–3.4 s | 100 (LCP 0.6 s) | 100 / 100 / 100 |
  | `/onboarding` | 96 (94–96) | 2.3–2.9 s | 100 | 100 / 100 / 63* |
  | `/pricing` | 96 (95–98) | 2.3–2.8 s | 100 | 100 / 100 / 100 |
  | `/chat` (new visitor: empty state) | 95 (95–96) | 1.5–2.9 s | 100 | 100 / 100 / 63* |
  | `/dashboard` | 93 (93) | 3.1 s | 100 | 100 / 100 / 63* |

  \* SEO 63 only because these pages are `noindex` on purpose (personal flow, app pages); every other SEO audit passes. CLS is 0 on every page.
- [ ] **Open: landing mobile performance regressed** from 93 (median, Day 3 build measured on the same machine today) to 83. Ruled out by experiment: the A/B rewrite, the analytics bootstrap, the consent banner and the view tracker (removing each left the score unchanged). The hydration long task is longer (~170 ms → ~300–400 ms simulated), but a real 4× CPU profile shows only +70 ms of JavaScript, so Lighthouse's simulation amplifies it. Next step: measure on the real deployment with PageSpeed Insights and profile hydration
- [ ] **Vercel deployment: to be done by the owner.** This build environment has no Vercel account or network access to it. Steps and environment variables are in [DEPLOYMENT.md](DEPLOYMENT.md)
- [ ] Not verified here: real OpenAI replies (no key or network access). The route is tested against a mocked SDK that follows the official streaming event types

## Audit follow-up

See [AUDIT.md](AUDIT.md).

- [x] Live audit of the production deployment: routes, A/B behind the CDN, consent, funnel, chat, security headers, secrets, Lighthouse.
- [x] Site URL falls back to `VERCEL_PROJECT_PRODUCTION_URL`. There are no localhost canonicals in production anymore.
- [x] `/api/health`: integration modes, and 503 when degraded.
- [x] Checkout misconfiguration UX: an honest message and a free-plan fallback.
- [x] `npm run test:smoke` against any deployed URL (26 tests).
- [x] GA4 / Amplitude payload and consent tests.
- [x] Owner: set `SIMULATED_CHECKOUT_SECRET` on Vercel and redeploy. Production health is `ok`, and the smoke suite passes 26/26.
- [x] Owner: set `DASHBOARD_ACCESS_KEY`. `/dashboard?data=live` now shows real events from Supabase behind Basic auth, and answers 401 without the key.
- [x] Owner: connect Supabase. Production events and subscriptions are now stored in Postgres, and writes were verified live, including idempotency.
- [ ] Auth: email at the paywall, then a Supabase magic link after payment.

