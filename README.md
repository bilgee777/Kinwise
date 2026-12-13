# SoulSync AI

An AI companion web app built to demonstrate **conversion-focused web funnels**: landing page, personalized onboarding, subscription checkout, A/B testing, and growth analytics.

> **Portfolio project by Bilge Korkmaz.** Independent work — not affiliated with, endorsed by, or connected to Replika or Luka, Inc. Payments run in Stripe test mode only.

**Status:** Day 2 of 5 complete — see [docs/ROADMAP.md](docs/ROADMAP.md).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · Framer Motion (`motion`) · Playwright
Planned: Supabase/Postgres · Stripe (test mode) · GA4 · Amplitude · OpenAI · Recharts · Vercel

## Getting started

```bash
npm install
cp .env.example .env.local   # optional on Day 1 — everything has a fallback
npm run dev                  # http://localhost:3000
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Playwright (desktop + mobile). Run `npx playwright install chromium` once, or set `PW_CHROMIUM_PATH` to an existing Chrome. Requires `npm run build` first. |

## Documentation

- [Architecture & decisions](docs/ARCHITECTURE.md)
- [Roadmap & progress](docs/ROADMAP.md)
- [Analytics events & funnel metrics](docs/ANALYTICS.md)
