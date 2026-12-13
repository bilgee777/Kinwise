# SoulSync AI — Architecture

> Independent portfolio project. Not affiliated with Replika or Luka, Inc.

## Goals

SoulSync demonstrates **web funnel engineering**: a landing page and onboarding flow that turn visitors into subscribers, measured by a typed analytics layer and an A/B testing engine. The AI chat exists to make the funnel real, not as the main focus.

## High-level diagram

```mermaid
flowchart LR
  V[Visitor] --> P[proxy.ts<br/>A/B assignment cookie]
  P --> L[Landing page<br/>Server Components]
  L --> O[Onboarding funnel<br/>client state + localStorage]
  O --> PW[Paywall / plans]
  PW --> C[/api/checkout<br/>Stripe test mode/]
  C --> S[(Stripe)]
  S -- webhook --> W[/api/webhooks/stripe<br/>signature + idempotency/]
  W --> DB[(Supabase Postgres)]
  O --> CH[/api/chat<br/>OpenAI or demo mode/]
  subgraph Analytics
    T[track&#40;&#41;] --> GA[GA4]
    T --> AM[Amplitude]
    T --> E[/api/events → Postgres/]
  end
  L & O & PW --> T
  DB --> D[Growth dashboard]
```

## Key decisions

| Decision | Why |
| --- | --- |
| **Server Components by default** | Landing sections ship no JS. Only interactive leaves (`TrackedCta`, `CompanionPreview`, `SiteHeader`) are client components. Better LCP and Lighthouse scores. |
| **Config-driven content** (`src/config`) | Plans, FAQ, experiment copy, and preview script live in typed config. Pricing is a single source of truth for landing, paywall, and checkout. |
| **Prices in cents** | Avoids floating-point rounding; matches Stripe's API. |
| **Typed event catalogue** (`lib/analytics/events.ts`) | Each event name maps to one property shape. Wrong or missing properties fail at compile time, and sensitive fields cannot be added by accident. |
| **Provider pattern for analytics** | Components call `track()`. GA4, Amplitude, and the first-party store are pluggable providers behind consent; a failing provider never breaks the UI. |
| **Self-hosted fonts** (`next/font/local`) | No build-time dependency on Google Fonts, no layout shift, no third-party request on page load. |
| **Native `<details>` for FAQ** | Accessible and works without JavaScript. |
| **Scripted hero preview** | Instant, free per visitor, works without an API key. Clearly labeled. |
| **Hero text not animated** | The headline is the LCP element; fading it in from opacity 0 would delay LCP. |
| **`MotionConfig reducedMotion="user"`** | All Framer Motion animations respect the OS reduced-motion setting. |
| **Onboarding step in the URL (`?step=`) via native `history.pushState`** | One page keeps exit/enter animations working, while browser Back/Forward, reloads and deep links still behave. Next 16 syncs `pushState` with `useSearchParams`. |
| **`useSyncExternalStore` for persisted onboarding state** | Server render sees `null`, client reads localStorage after hydration — no mismatch, no setState-in-effect flicker, cross-tab sync via the `storage` event. |
| **Pure state + validation modules** (`lib/onboarding`) | Transitions, validation and the step guard are framework-free and unit-tested; UI and URL guard share one rule set. |
| **Persisted data is parsed, never trusted** | localStorage can be edited or stale; `parseOnboardingState` drops unknown values and resets on schema version change. |
| **Native inputs for every choice** | Radios/checkboxes give arrow-key navigation, Space/Enter, and correct roles for free; cards are styled labels. |
| **Runtime analytics privacy guard** | Types prevent honest mistakes; `sanitizeProps` drops free text and denylisted keys before any provider sees an event. |
| **One idempotent `fulfillCheckout()`** (`lib/billing`) | Called by the webhook *and* the success page, because either may arrive first. Keyed on the checkout session ID and never overwrites a stored status, so retries, reloads and races converge on one row — and a reload can't revive a canceled plan. |
| **Webhook claim table** (`stripe_webhook_events`) | Stripe delivers at least once. Each event ID is claimed before processing; a redelivery is acknowledged without being applied. If processing fails the claim is released and a 500 makes Stripe retry. Out-of-order subscription events are retried until their checkout is recorded. |
| **Webhook reads the signed payload, not the API** | Signature verification on the raw body (`request.text()`) proves authenticity, so the handler needs no extra Stripe round trip and is fully unit-testable offline. |
| **Success page verifies on the server** | `?session_id=` is never trusted: Stripe sessions are re-fetched from Stripe; simulated ones must carry a valid HMAC signature and `paid` status. Forged, unpaid and expired sessions are rejected (E2E-tested). |
| **Simulated checkout as signed tokens** | With no Stripe keys, the flow still runs end to end with the same verification and fulfillment path. Sessions are HMAC-signed, so it works across serverless instances without a database. It is disabled whenever Stripe is configured, so it can't be used to skip a real (test) payment. No card fields: the tester picks "succeeds" or "declined", mirroring Stripe's test cards. |
| **Test keys only** | `sk_live_` keys are refused at runtime — this demo can't move real money even if misconfigured. |
| **Repository interface for billing storage** | Supabase (service role, RLS on, no policies) in production; an in-memory store for development, tests and the keyless demo. Business logic depends on the interface only. |
| **Same-origin check on POST APIs** | Browsers always send `Origin` on POST; cross-site requests are rejected (CSRF). Webhooks are authenticated by signature instead. |
| **Experiment variant passed as props** | The Hero stays presentational; the variant arrives from the route. |
| **A/B assignment in `proxy.ts` + rewrite to static variants** | The proxy (Next 16's replacement for middleware) reads or sets the cookie and rewrites `/` to `/lp/a` or `/lp/b`. Both are prerendered, so there is no flicker and no loss of static caching. Rendering the variant from `cookies()` instead would make the landing dynamic. See [AB_TESTING.md](AB_TESTING.md). |
| **`/api/health` reports modes, not secrets** | One public answer to "which integrations are real on this deployment?". Booleans and mode names only; 503 when a visitor would hit a broken step. It reuses the checks the real code paths run, so it cannot drift from them. |
| **Site URL falls back to `VERCEL_PROJECT_PRODUCTION_URL`** | A missing variable must not silently publish `localhost` canonicals. Vercel sets the production domain at build and run time; previews also point canonicals at production, which is what search engines should see. |
| **Separate smoke suite for deployed URLs** | E2E tests a local build with test secrets; smoke tests the real deployment with whatever it has. Read-only and consent-declined, so it is safe to run against production after every deploy. |
| **Consent gate inside `track()`** | Components never check consent. Providers declare `requiresConsent`, and `track()` buffers their records until the visitor chooses. One rule in one place, unit-tested. |
| **First-party collector next to GA4/Amplitude** | The dashboard needs raw, per-session events it can trust; third-party tools sample, delay and can be ad-blocked. The collector validates every record with an exact schema and deduplicates by `event_id`. |
| **Synthetic demo data, labeled and separate** | A portfolio dashboard with no traffic shows nothing. A seeded generator feeds the public view; real events are a separate source (`?data=live`), protected by an access key in production. They are never mixed. |
| **Dashboard computed on the server from raw events** | `computeDashboard()` is a pure function (unit-tested); the page passes it records from either source. Charts are small hand-written SVG components: no chart library, no client JS for the data itself, only for tooltips. |
| **Stateless chat API, conversation in the browser** | Each request carries the companion profile and the last 20 messages; the server stores nothing and OpenAI is called with `store: false`. No database or account needed, and nothing personal to breach. The profile is validated against the onboarding enums and name rule, so it cannot inject instructions into the system prompt. |
| **Streaming plain text, not a protocol** | `/api/chat` returns `text/plain` chunks. The client reads them with `ReadableStream`, with no SDK in the browser. OpenAI, demo and safety replies all stream the same way, so the UI has one code path. |
| **Deterministic safety reply** | Messages that clearly signal self-harm get a fixed, reviewed reply with real resources before any model call, in both modes. Narrow patterns, with tests for false positives. |
| **Consent banner server-rendered + pre-paint script** | On mobile the banner is often the LCP element. Rendering it only after hydration (or deferring it) delays LCP. A 1-line script in `<head>` marks `<html data-consent="decided">` for returning visitors, and CSS hides it before first paint. |
| **`contain: paint` on table scrollers** | Without it, mobile Chrome widened the layout viewport to fit wide tables, even inside `overflow-x: auto`, and pages zoomed out. Found through a Lighthouse layout shift on a fixed element. |
| **Statistics written out, not imported** | z-test, CI, sample size and SRM are about 150 lines, checked against SciPy/statsmodels. No dependency, and every formula is readable in review. |

## Folder structure

```
src/
  app/                 Routes (App Router). layout.tsx, page.tsx, robots, sitemap, icon
    onboarding/        Onboarding funnel page (Suspense shell)
    pricing/           Full paywall: plan cards, comparison table, billing FAQ (static)
    checkout/          Review → (Stripe | simulated payment) → success / cancel
    api/checkout/      POST: create checkout (+ /simulated for the keyless payment step)
    api/webhooks/stripe/  Signed, idempotent Stripe webhook
    api/events/        First-party analytics collector (validated, deduplicated, rate-limited)
    lp/[variant]/      Statically prerendered landing variants (reached via proxy rewrite)
    dashboard/         Growth dashboard (synthetic demo or live data)
    chat/              Companion chat (client app; mode decided on the server)
    api/chat/          Streams replies: OpenAI, demo or safety
    fonts/             Self-hosted woff2 + OFL licenses
  components/
    ui/                Design-system primitives (Button, Container, Section, Reveal)
    brand/             Logo, CompanionOrb (original code-drawn avatar)
    landing/           Landing page sections + LandingPage (one variant) + view/exposure tracker
    analytics/         Consent banner, analytics bootstrap
    dashboard/         KPI tiles, experiment panel, SVG charts, filters, tooltip
    chat/              Chat app: conversation, composer, streaming, errors
    onboarding/        Flow controller, steps, companion stage, progress, preview chat
    billing/, pricing/ Checkout button, order summary, simulated payment form, comparison table
  config/              Typed content: site, plans, experiments, faq, preview script, onboarding options
  lib/
    analytics/         Event catalogue, track() + consent gate, providers, privacy guard, record schema, funnel math, server event store (+ tests)
    consent/           Consent store (localStorage, useSyncExternalStore)
    experiments/       Variant assignment, statistics (+ tests)
    dashboard/         Metrics, synthetic dataset, formatting, access control (+ tests)
    chat/              Request contract, persona prompt, safety, demo replies, OpenAI streaming, browser store (+ tests)
    http/              Same-origin check, JSON helpers, rate limiter
    onboarding/        State model, validation, localStorage store, preview replies (+ tests)
    billing/           Checkout, simulated sessions, fulfillment, webhook processing, storage (+ tests)
    utils.ts           cn(), formatPrice()
  proxy.ts             A/B assignment + rewrite, dashboard access (Basic auth)
tests/e2e/             Playwright specs (desktop + mobile projects)
supabase/migrations/   SQL schema (subscriptions, webhook idempotency, analytics events, RLS)
docs/                  Architecture, roadmap, analytics, A/B methodology, case study, demo script, interview Q&A, deployment
```

## Onboarding flow

```mermaid
flowchart LR
  I[Interests 1–5] --> P[Personality] --> S[Style] --> C[Name & color] --> V[Preview] --> PL[Plan]
  PL -- free --> CH[/chat/]
  PL -- paid --> CO[/checkout?plan=/]
```

`onboarding_completed` fires when the preview step is completed (the companion is fully defined). The plan step is the paywall, measured separately with `paywall_viewed` and `plan_selected`.

## Checkout flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as /api/checkout
  participant S as Stripe (or simulated page)
  participant W as /api/webhooks/stripe
  participant DB as Postgres
  B->>A: POST { planId }
  A->>S: create Checkout Session (test mode)
  A-->>B: { url, mode }
  B->>S: pay (test card) / cancel
  S-->>W: checkout.session.completed (signed)
  W->>DB: claim event ID, fulfillCheckout()
  S-->>B: redirect /checkout/success?session_id=…
  B->>B: server re-verifies the session, fulfillCheckout() (idempotent)
```

## Design system

Tokens are defined once in `src/app/globals.css` under `@theme` (Tailwind v4) and used by semantic name (`bg-surface`, `text-muted`, `border-line`).

- **Palette:** midnight (`night`, `surface`), violet/lavender brand, a warm `glow` accent.
- **Type:** Instrument Serif for display headlines (with italic emphasis), Geist for UI and body.
- **Restraint:** one page-level aurora glow; sections separated by hairlines instead of stacked cards. Cards are used only where comparison matters (pricing).
