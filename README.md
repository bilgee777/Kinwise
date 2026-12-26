# Kinwise

[![Live demo](https://img.shields.io/badge/live-soulsync--ai--lilac.vercel.app-8b5cf6)](https://soulsync-ai-lilac.vercel.app)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Tests](https://img.shields.io/badge/tests-124%20unit%20%C2%B7%2096%20e2e%20%C2%B7%2026%20smoke-22c55e)
![Lighthouse desktop 100](https://img.shields.io/badge/Lighthouse%20desktop-100-22c55e)

**A subscription web funnel for an AI companion app, built to show production-grade funnel engineering.** It has:
- an A/B-tested landing page;
- a 6-step personalized onboarding;
- a paywall and server-verified checkout;
- consent-gated analytics;
- a growth dashboard with real experiment statistics.

**Live:** https://soulsync-ai-lilac.vercel.app · **Health:** [/api/health](https://soulsync-ai-lilac.vercel.app/api/health) · **Audit:** [docs/AUDIT.md](docs/AUDIT.md)

**The name:** *kin* (someone close to you) + *wise*. My name, Bilge, means "wise" in Turkish, so Kinwise is a wise companion.

> Portfolio project by **Bilge Korkmaz**. Independent work: not affiliated with, endorsed by, or connected to Replika or Luka, Inc. Payments are simulated or Stripe test mode only; live keys are refused in code.

![Landing page, variant A](docs/screenshots/landing.png)

## What it does

| Step | Screen | Engineering inside |
| --- | --- | --- |
| 1. Land | `/` (variant A or B) | A/B assignment at the edge, with a sticky cookie and a rewrite to two **prerendered** variants: no flicker, and the CDN cache still works |
| 2. Consent | banner | Server-rendered, and hidden before paint for returning visitors. Events are buffered until the visitor decides, then sent or dropped |
| 3. Onboard | `/onboarding` | 6 steps in the URL (`?step=`): safe on Back/Forward and reload, persisted, validated, keyboard accessible |
| 4. Try it | preview step | The companion greets you by the name you chose, in the personality and style you picked |
| 5. Pay | paywall → `/checkout` | Stripe Checkout (test mode) or a labeled simulated checkout. The server verifies every session. Webhook and success page share one idempotent fulfilment |
| 6. Talk | `/chat` | Streaming replies from OpenAI (Responses API), or a labeled demo mode. A crisis-safety reply runs before any model call. Rate limited |
| 7. Measure | `/dashboard` | Funnel, KPIs, and the A/B test: uplift with a 95% CI, z-test, sample-ratio-mismatch check, sample-size progress |

## Screenshots

The funnel in order, from the first onboarding step to the growth dashboard.

| 1. Onboarding | 2. Meet your companion | 3. Paywall |
| --- | --- | --- |
| ![Onboarding: pick interests](docs/screenshots/onboarding.png) | ![Companion preview greets you by name](docs/screenshots/preview.png) | ![Paywall with annual preselected](docs/screenshots/paywall.png) |

| 4. Checkout (simulated) | 5. Verified purchase | 6. Chat |
| --- | --- | --- |
| ![Simulated checkout with test outcomes](docs/screenshots/checkout.png) | ![Success page, verified on the server](docs/screenshots/success.png) | ![Chat with the companion](docs/screenshots/chat.png) |

| 7. Growth dashboard: KPIs and A/B test | 8. Trends and conversion funnel |
| --- | --- |
| ![Dashboard KPIs and A/B test statistics](docs/screenshots/dashboard.png) | ![Dashboard charts and funnel](docs/screenshots/dashboard-funnel.png) |

### Mobile

<p>
  <img src="docs/screenshots/landing-mobile.png" alt="Landing page on mobile, variant B" width="260">
  <img src="docs/screenshots/mobile-onboarding.png" alt="Onboarding on mobile" width="260">
  <img src="docs/screenshots/mobile-chat.png" alt="Chat on mobile" width="260">
</p>

## Real vs simulated: what runs in production today

Every integration has a **labeled** fallback, so the site works with no third-party accounts and nothing pretends to be real. `GET /api/health` returns the current mode of each one.

| Integration | Production now | With credentials |
| --- | --- | --- |
| A/B assignment, consent, onboarding, validation | **Real** | — |
| First-party analytics collector (`/api/events`) | **Real**: stored in Supabase Postgres, idempotent on `event_id` | — |
| GA4 / Amplitude | Off (no IDs); the code is verified by tests | Loaded only after consent |
| Checkout | **Simulated**, labeled on the page | Stripe Checkout, test mode |
| Subscriptions, webhook idempotency | **Real**: Supabase Postgres (RLS on, server-only access) | — |
| Chat | **Demo mode**, scripted and labeled | OpenAI, streaming |
| Dashboard | **Synthetic dataset** by default, labeled. **Live events** from Supabase at `?data=live`, behind HTTP Basic auth | — |
| Accounts / sign-in | Not implemented: the funnel is anonymous up to payment by design ([why](docs/AUDIT.md#5-authentication-decision-and-recommendation)) | — |

## Architecture

```mermaid
flowchart LR
  V[Visitor] --> P[proxy.ts<br/>A/B cookie + rewrite]
  P --> L[Landing /lp/a or /lp/b<br/>prerendered]
  L --> O[Onboarding<br/>client state + localStorage]
  O --> PW[Paywall]
  PW --> C[/api/checkout/]
  C --> S[(Stripe test<br/>or simulated)]
  S -- signed webhook --> W[/api/webhooks/stripe/]
  W --> DB[(Supabase<br/>or memory)]
  O --> CH[/api/chat<br/>OpenAI or demo/]
  L & O & PW & CH --> T[track&#40;&#41;]
  T -- after consent --> E[/api/events/] & GA[GA4] & AM[Amplitude]
  E --> DB --> D[Dashboard]
```

```
src/
  app/            routes: landing variants, onboarding, pricing, checkout, chat, dashboard, API
  components/     UI by feature (landing, onboarding, billing, chat, dashboard, analytics, ui)
  config/         typed content: plans, experiment copy, onboarding options, FAQ
  lib/
    analytics/    typed event catalogue, track(), providers, sanitizer, schema validation
    experiments/  assignment, statistics (z-test, CI, SRM, sample size)
    billing/      checkout, simulated sessions (HMAC), Stripe mapping, fulfilment, webhook
    chat/         request parsing, persona, safety, demo replies, OpenAI streaming
    consent/      consent store and pre-paint script
    health/       deployment self-check
  proxy.ts        A/B assignment, dashboard auth
supabase/         SQL migrations
tests/e2e/        Playwright against a local production build
tests/smoke/      Playwright against any deployed URL
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technical decisions

The short version. [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [INTERVIEW_QA.md](docs/INTERVIEW_QA.md) give the full reasoning.

- **Static-first A/B testing.** The proxy assigns the variant and rewrites to one of two prerendered pages. Reading the cookie during render would make the landing page dynamic and slower.
- **One `track()` entry point, typed events.** Each event name has one property shape, checked at compile time. At runtime, `sanitizeProps` drops free text and denylisted keys, so PII cannot reach GA4, Amplitude or the database by accident.
- **Consent first, without losing the denominator.** Events wait in a bounded buffer until the visitor decides: Accept sends them, Decline drops them. So the A/B exposure of a visitor who accepts five seconds later still counts.
- **Never trust the browser about payment.** The success page re-verifies the session on the server. Webhook and success page share one idempotent `fulfillCheckout()`, because either can arrive first.
- **Fallbacks are labeled, never silent.** Demo chat, simulated checkout and synthetic dashboard data each say so in the UI. `/api/health` says so to machines.
- **Statistics a PM can act on.** A two-proportion z-test, a 95% CI on the absolute difference, an SRM check, and a planned sample size with a "don't act on interim p-values" warning.
- **Performance as a constraint.** Server Components by default, self-hosted fonts, LazyMotion, and no animation on the LCP headline.
  - Lighthouse on production: 100 on desktop.
  - On mobile, 94–100 on every page except the landing page (87–88; see the audit).

## Getting started

Requirements: Node 22+.

```bash
npm install
cp .env.example .env.local   # optional: every integration has a labeled fallback
npm run dev                  # http://localhost:3000
```

Useful URLs in development:
- `/?variant=a` or `/?variant=b` forces a landing variant;
- `/dashboard?data=live` shows collected events;
- `/api/health` shows each integration's mode.

To receive Stripe webhooks locally:
1. Run `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.
2. Put the printed `whsec_…` in `STRIPE_WEBHOOK_SECRET`.

### Environment variables

All of them are optional locally. See [.env.example](.env.example) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

| Variable | Enables |
| --- | --- |
| `SIMULATED_CHECKOUT_SECRET` | Simulated checkout. **Required in production**, 32+ characters |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL. On Vercel it falls back to the production domain |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Persistent subscriptions and events |
| `STRIPE_SECRET_KEY` (`sk_test_` only), `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_WEBHOOK_SECRET` | Stripe Checkout in test mode |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | AI chat |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID`, `NEXT_PUBLIC_AMPLITUDE_API_KEY` | GA4 and Amplitude, loaded only after consent |
| `DASHBOARD_ACCESS_KEY` | Live dashboard data in production (the Basic auth password) |

## Testing

| Command | Suite | Runs against |
| --- | --- | --- |
| `npm test` | Vitest: state, validation, statistics, webhook idempotency, chat route, health report, analytics provider payloads | Node |
| `npm run test:e2e` | Playwright, desktop and mobile: every journey, the analytics event stream, privacy, API contracts, layout | A local production build (run `npm run build` first) |
| `npm run test:smoke` | Playwright: health, A/B, consent, funnel to the payment page, chat, dashboard labeling, SEO URLs, security headers, no secrets in bundles | Any URL: `SMOKE_BASE_URL=https://… npm run test:smoke` |
| `npm run typecheck` / `npm run lint` | TypeScript (strict), ESLint | — |

Playwright needs Chromium: run `npx playwright install chromium` once, or set `PW_CHROMIUM_PATH` to an existing Chrome.

The smoke suite is safe to run against production:
- it never completes a payment;
- it declines analytics consent, so it adds no events;
- it sends a single chat message.

## Documentation

- [Technical audit](docs/AUDIT.md): feature status, findings, fixes, performance
- [Architecture & decisions](docs/ARCHITECTURE.md)
- [Analytics events & funnel metrics](docs/ANALYTICS.md) · [A/B testing methodology](docs/AB_TESTING.md)
- [Case study](docs/CASE_STUDY.md) · [Demo script](docs/DEMO_SCRIPT.md) · [Interview Q&A](docs/INTERVIEW_QA.md)
- [Deployment (Vercel)](docs/DEPLOYMENT.md) · [Roadmap](docs/ROADMAP.md)

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript (strict) · Tailwind CSS v4 · Motion · Stripe · Supabase/Postgres · OpenAI Responses API · GA4 · Amplitude · Vitest · Playwright · Vercel
