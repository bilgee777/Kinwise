# SoulSync AI

An AI companion web app built to demonstrate **conversion-focused web funnels**: landing page, personalized onboarding, subscription checkout, A/B testing, and growth analytics.

> **Portfolio project by Bilge Korkmaz.** Independent work — not affiliated with, endorsed by, or connected to Replika or Luka, Inc. Payments run in Stripe test mode only.

**Status:** All 5 build days complete — see [docs/ROADMAP.md](docs/ROADMAP.md). Start with the [case study](docs/CASE_STUDY.md).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · Framer Motion (`motion`) · Stripe (test mode) · Supabase/Postgres · OpenAI (Responses API) · GA4 · Amplitude · Vitest · Playwright · Vercel-ready

## Getting started

```bash
npm install
cp .env.example .env.local   # optional — every integration has a labeled fallback
npm run dev                  # http://localhost:3000
```

### Payments: three ways to run

| Setup | Checkout | Subscriptions stored in |
| --- | --- | --- |
| Nothing configured | **Simulated** (labeled; pick "succeeds" or "declined") | Memory (lost on restart) |
| `STRIPE_SECRET_KEY` (`sk_test_`) + price IDs | Stripe Checkout, test mode | Memory, or Supabase if configured |
| + `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | as above | Supabase Postgres ([migration](supabase/migrations)) |

Live Stripe keys are refused at runtime. To receive webhooks locally: `stripe listen --forward-to localhost:3000/api/webhooks/stripe` and put the printed `whsec_…` in `STRIPE_WEBHOOK_SECRET`.

### Experiments & analytics

- Visitors to `/` get variant A or B of the landing headline (50/50, sticky cookie). Preview one with `/?variant=a` or `/?variant=b`.
- A consent banner gates all analytics. With consent, events go to `/api/events` (Supabase or memory), plus GA4 / Amplitude if their IDs are set.
- `/dashboard` shows a **labeled synthetic dataset** by default. Choose "Live events" to see collected data: open in development, and protected by `DASHBOARD_ACCESS_KEY` (HTTP Basic auth, any username) in production.

### Chat

`/chat` talks as the companion you built in onboarding. With `OPENAI_API_KEY`, replies stream from OpenAI (`OPENAI_MODEL`, default `gpt-6-luna`). Without a key, a labeled demo mode gives scripted replies. The conversation stays in your browser; the API stores nothing.

## Deploy

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). On Vercel, the minimum is `NEXT_PUBLIC_SITE_URL` and `SIMULATED_CHECKOUT_SECRET`; everything else falls back to a labeled demo mode.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates Next route types, then `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Playwright (desktop + mobile). Run `npx playwright install chromium` once, or set `PW_CHROMIUM_PATH` to an existing Chrome. Requires `npm run build` first. |

## Documentation

- [Architecture & decisions](docs/ARCHITECTURE.md)
- [Roadmap & progress](docs/ROADMAP.md)
- [Analytics events & funnel metrics](docs/ANALYTICS.md)
- [A/B testing methodology](docs/AB_TESTING.md)
- [Case study](docs/CASE_STUDY.md) · [Demo script](docs/DEMO_SCRIPT.md) · [Interview Q&A](docs/INTERVIEW_QA.md)
- [Deployment (Vercel)](docs/DEPLOYMENT.md)
