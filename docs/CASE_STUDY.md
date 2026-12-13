# Case study: SoulSync AI

*A subscription web funnel for an AI companion, built end to end in five days by Bilge Korkmaz as a portfolio project. Independent work, not affiliated with Replika or Luka, Inc.*

## The problem

Subscription apps live or die by their web funnel:

- a landing page that earns the first click;
- an onboarding flow that turns curiosity into commitment;
- a paywall at the moment of highest intent;
- a checkout that never loses a paying customer.

Each step has to be measurable, and changes have to be tested rather than argued about.

The goal was to build that whole loop as a real, deployable product, and to make the engineering decisions visible: what was measured, what was traded off, and what is still open.

## What was built

| Stage | What a visitor sees | What happens underneath |
| --- | --- | --- |
| Landing | One of two headlines (A/B test), product preview, pricing, FAQ | `proxy.ts` assigns a sticky 50/50 variant and rewrites `/` to a **prerendered** page per variant: no flicker, still served from the CDN |
| Onboarding | 6 steps: interests → personality → style → name & look → meet → plan | State in `localStorage` with tamper-safe parsing; URL-addressable steps; a guard that blocks skipping ahead; keyboard and screen-reader support |
| Paywall & checkout | Plan comparison, order review, Stripe test mode or a labeled simulated payment | Server-verified success page, signed idempotent webhook, one `fulfillCheckout()` shared by webhook and redirect |
| Chat | Your companion, with the personality you chose | Streaming replies from OpenAI (or a labeled scripted demo), stateless API, rate limits, a deterministic safety reply for crisis messages |
| Analytics | A consent banner, nothing else | Typed event catalogue → privacy guard → consent gate → GA4, Amplitude and a first-party collector |
| Dashboard | KPIs, funnel, A/B result with a decision, trends, breakdowns | Pure metrics functions over raw events; statistics verified against SciPy |

## Decisions worth discussing

**1. Assign variants at the edge, render them statically.**
Client-side A/B tools swap the headline after the page paints. That costs LCP and shows a flash of the wrong variant.
- Server-side rendering from a cookie would make the landing page dynamic.
- The proxy rewrite keeps both: the variant is decided before the first byte, and both variants are static files.

**2. One `track()` call, many providers, consent in one place.**
- Components never know whether GA4 exists.
- Providers declare `requiresConsent`. `track()` buffers their records until the visitor decides, flushes them on accept and drops them on decline. Without the buffer, the A/B exposure for people who accept a few seconds later would be lost from the denominator.

**3. Privacy enforced at runtime, not just by types.**
- The event catalogue makes the wrong property a compile error.
- `sanitizeProps` drops any free text at runtime.
- The collector validates every record against an exact schema.
- An E2E test reads the real event stream and asserts that names, answers and chat messages never appear.

**4. Fulfillment is idempotent because the network is not.**
- Stripe delivers webhooks at least once and in any order.
- The success page and the webhook race.
- Both call the same `fulfillCheckout()`, keyed on the checkout session and never overwriting a final state. A webhook claim table makes redeliveries no-ops.

**5. Statistics written out, with a decision rule.**
- Two-proportion z-test, Wald CI, sample size and an SRM check: about 150 lines, each checked against SciPy/statsmodels values in unit tests.
- The dashboard does not just show a p-value. It refuses to call a winner before the planned sample size ("Keep running") and flags a broken split ("Check the setup").

**6. Honest fallbacks.**
Every external service has a labeled fallback, so the whole funnel can be demoed with zero keys and nothing pretends to be what it isn't:
- simulated checkout;
- scripted chat;
- in-memory stores;
- a synthetic dataset.

## Bugs that testing caught

- **The variant was silently dropped from analytics since day 1.** The privacy guard only allowed lowercase identifiers, so `variant: "A"` never reached any provider. Unit tests passed because they used lowercase values. An E2E test on the real event stream caught it on day 4.
- **Mobile pages were secretly 600px wide.** In mobile Chrome, wide tables inside an `overflow-x: auto` wrapper widened the layout viewport, so the dashboard and pricing pages zoomed out on phones. Lighthouse surfaced it as a layout shift on a *fixed* element. The fix is `contain: paint` on the scroll wrapper.
- **The consent banner was the LCP element on most mobile pages.** Deferring it made LCP worse, not better. Rendering it on the server, and hiding it for returning visitors with a 1-line pre-paint script, made it paint with the page:
  - `/pricing` mobile: 91–93 → 95–98
  - `/onboarding` mobile: 87–91 → 95

## Results

The numbers below come from **local measurements on a production build**. There is no real traffic and no real experiment result to report.

- **Tests:** unit tests (Vitest) and E2E tests (Playwright, desktop and mobile) cover the funnel, checkout, webhook idempotency, assignment, consent, the collector, the dashboard and the chat. Current counts are in the [roadmap](ROADMAP.md).
- **Lighthouse:** see the [roadmap](ROADMAP.md) for per-page numbers.
  - Desktop is 100 for performance on every page measured.
  - Mobile performance ranges from the low 80s (landing) to the mid-90s (onboarding, pricing, chat) under simulated slow 4G.
- **The A/B result on the dashboard is synthetic.** Variant B was given an invented lift, so the charts have something to show. The dashboard says so on the page.

## What I would do next

1. **Run the experiment for real** and replace the synthetic dataset with live data after a week of traffic.
2. **Move rate limits to a shared store** (Redis/KV): today they are per serverless instance.
3. **Sequential testing** (always-valid p-values) so stakeholders can look at results daily without inflating false positives.
4. **Landing mobile LCP.** A small, unexplained regression from day 3 is open: the hydration task grew, and it is not the analytics, the banner or the rewrite (each was ruled out by experiment).
5. **Content-Security-Policy with nonces**, once the cost of making pages dynamic is acceptable.
6. **Server-side conversion events** (`checkout_completed` from the webhook) so revenue metrics don't depend on the browser.
