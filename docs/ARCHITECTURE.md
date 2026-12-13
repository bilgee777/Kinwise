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
| **Experiment variant passed as props** | The Hero stays presentational. Day 4 moves assignment into `proxy.ts` (Next 16's replacement for middleware) so the variant is decided before render — no flicker. |

## Folder structure

```
src/
  app/                 Routes (App Router). layout.tsx, page.tsx, robots, sitemap, icon
    onboarding/        Onboarding funnel page (Suspense shell)
    checkout/, chat/   Labeled placeholders until Day 3 / Day 5
    fonts/             Self-hosted woff2 + OFL licenses
  components/
    ui/                Design-system primitives (Button, Container, Section, Reveal)
    brand/             Logo, CompanionOrb (original code-drawn avatar)
    landing/           Landing page sections
    onboarding/        Flow controller, steps, companion stage, progress, preview chat
  config/              Typed content: site, plans, experiments, faq, preview script, onboarding options
  lib/
    analytics/         Event catalogue, track(), privacy guard, funnel math (+ tests)
    onboarding/        State model, validation, localStorage store, preview replies (+ tests)
    utils.ts           cn(), formatPrice()
tests/e2e/             Playwright specs (desktop + mobile projects)
docs/                  Architecture, roadmap, analytics events (A/B methodology on Day 4)

## Onboarding flow

```mermaid
flowchart LR
  I[Interests 1–5] --> P[Personality] --> S[Style] --> C[Name & color] --> V[Preview] --> PL[Plan]
  PL -- free --> CH[/chat/]
  PL -- paid --> CO[/checkout?plan=/]
```

`onboarding_completed` fires when the preview step is completed (the companion is fully defined). The plan step is the paywall, measured separately with `paywall_viewed` and `plan_selected`.
```

## Design system

Tokens are defined once in `src/app/globals.css` under `@theme` (Tailwind v4) and used by semantic name (`bg-surface`, `text-muted`, `border-line`).

- **Palette:** midnight (`night`, `surface`), violet/lavender brand, a warm `glow` accent.
- **Type:** Instrument Serif for display headlines (with italic emphasis), Geist for UI and body.
- **Restraint:** one page-level aurora glow; sections separated by hairlines instead of stacked cards. Cards are used only where comparison matters (pricing).
