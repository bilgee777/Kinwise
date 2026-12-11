# Roadmap & progress checklist

Legend: `[x]` done and verified · `[ ]` not started · `[~]` in progress

## Day 1 — Architecture, design system, landing page
- [x] Next.js 16 App Router, TypeScript strict, Tailwind v4, ESLint
- [x] Folder structure and architecture doc
- [x] Design tokens, self-hosted fonts, UI primitives
- [x] Original brand: logo mark, CompanionOrb avatar
- [x] Landing: header + mobile menu, hero, interactive preview, how it works, features, privacy, pricing, FAQ, final CTA, footer
- [x] SEO: metadata, Open Graph, robots, sitemap, icon
- [x] Typed analytics event catalogue + `track()` (dev logging only)
- [x] Experiment copy for variants A/B (assignment comes Day 4)
- [x] Playwright e2e: 7 landing tests × desktop + mobile (14 passing)
- [x] `tsc`, `eslint`, `next build` passing
- [x] Lighthouse measured locally (Lighthouse 12, production build, 2 runs each):
  - Desktop: Performance 100 · Accessibility 100 · Best Practices 100 · SEO 100 (LCP 0.7 s, CLS 0)
  - Mobile (simulated slow 4G): Performance 88–90 · Accessibility 100 · Best Practices 100 · SEO 100 (LCP 2.9–3.2 s, TBT 280 ms, CLS 0)
  - Optimization applied: `LazyMotion` + `m` components (mobile TBT 600 ms → 280 ms)
  - Open item for Day 5: mobile LCP render delay (display font swap on the hero `h1`)

## Day 2 — Onboarding + companion preview
- [ ] Steps: interests → personality → communication style → customize → preview → plans
- [ ] Progress bar, back navigation, validation, transitions
- [ ] Persistent state (localStorage, versioned schema)
- [ ] `onboarding_*` and `companion_created` events with step IDs
- [ ] E2E: complete onboarding, back navigation, persistence on reload

## Day 3 — Plans, checkout, backend
- [ ] Supabase schema + migrations
- [ ] Paywall page, plan comparison
- [ ] `/api/checkout` (Stripe test mode) with simulated fallback when keys are missing
- [ ] Success/cancel pages with server-side session verification
- [ ] Webhook: signature verification + idempotency table
- [ ] E2E: checkout success and failure (simulated mode)

## Day 4 — Experiments, analytics, dashboard
- [ ] `proxy.ts` 50/50 assignment, persistent cookie
- [ ] `experiment_exposed` + conversion events
- [ ] Consent banner; GA4 + Amplitude providers; first-party `/api/events`
- [ ] Dashboard: KPIs, funnel, A/B comparison (uplift, two-proportion z-test, sample size), device, source, date filters
- [ ] Clearly labeled synthetic demo dataset, separated from real events

## Day 5 — Quality, docs, deploy
- [ ] Chat page: OpenAI server route, rate limit, demo mode
- [ ] Lighthouse measured (report real numbers)
- [ ] README, analytics docs, A/B methodology, case study, demo script, interview Q&A
- [ ] Vercel deployment
