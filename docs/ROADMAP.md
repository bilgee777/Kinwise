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
| 8 | AI companion chat | Not started | Scripted previews only (labeled) |
| 9 | Engineering quality | Partial | Strict TS, lint, SEO, a11y, measured Lighthouse; monitoring later |
| 10 | Testing | Partial | Landing, onboarding, checkout, webhook, assignment, consent, collector API, dashboard (unit + E2E); load and visual regression not covered |
| 11 | Portfolio deliverables | Partial | README, architecture, roadmap, analytics docs; rest on Day 5 |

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
  - Open item for Day 5: mobile LCP render delay (display font swap on the hero `h1`)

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
- [ ] Lighthouse re-measured for `/onboarding` (planned for Day 5 performance pass)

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
- [ ] Chat page: OpenAI server route, rate limit, demo mode
- [ ] Lighthouse measured (report real numbers)
- [ ] README, A/B methodology, case study, demo script, interview Q&A
- [ ] Vercel deployment
