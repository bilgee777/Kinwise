# Interview Q&A

Likely questions about SoulSync, with answers grounded in the code. File references point to where each answer can be checked.

## Experimentation

**How do you assign variants, and why there?**
In `src/proxy.ts`, before rendering. It reads or sets a 90-day cookie and rewrites `/` to `/lp/a` or `/lp/b`, which are both prerendered.
- Client-side assignment would flash the wrong headline and hurt LCP.
- Reading the cookie inside the page would make the landing page dynamic.
- The rewrite gets both: a decision at request time, with static output.

**What is your unit of analysis, and what's wrong with it?**
The browser session, counted on exposure (`experiment_exposed`, once per session), not on assignment.
- One person on two devices counts twice. A logged-in ID would fix that, but the app avoids identifiers on purpose.
- Assignment is per browser (cookie), so sessions from the same browser stay in the same arm.

**How do you decide when a test is done?**
Fixed horizon:
- The sample size comes from the baseline rate, a 10% relative MDE, α = 0.05 and 80% power (`sampleSizePerVariant`).
- Before that sample is reached, the dashboard says "Keep running", whatever the p-value.
- After it, p < 0.05 on the primary metric decides. Secondary metrics are descriptive only.

See `docs/AB_TESTING.md`.

**What's SRM and why check it?**
Sample-ratio mismatch: a χ² test of the observed split against 50/50. A broken split (caching, bots, a redirect bug) biases everything downstream, so at p < 0.001 the dashboard refuses to read the result.

**Why not just use a library for the statistics?**
- It's about 150 lines.
- Every formula is reviewable.
- The unit tests pin the outputs to SciPy/statsmodels reference values.
- It adds no client or server dependency.

## Analytics and privacy

**How do you stop personal data from reaching analytics?**
Three layers:
1. A typed catalogue (`events.ts`), so a wrong property is a compile error.
2. A runtime guard (`sanitize.ts`) that drops strings that aren't identifiers, plus denylisted keys.
3. A collector schema (`schema.ts`) that rejects unknown keys and values.

An E2E test reads the real event stream and asserts that typed names and messages never appear in it.

**How does consent work without losing data?**
- Providers that send data off the device are marked `requiresConsent`.
- Until a decision, `track()` buffers their records (bounded at 200). Accept flushes the buffer; decline drops it.
- The banner is server-rendered. A pre-paint script hides it for returning visitors, so it never flashes.

**Why a first-party collector if you have GA4 and Amplitude?**
The dashboard needs raw per-session events it can trust. Third-party tools sample, delay and are often ad-blocked. The collector:
- validates every record;
- deduplicates by `event_id`;
- is rate-limited and size-capped.

## Payments

**What happens if the webhook arrives before the redirect, or twice?**
- Both paths call `fulfillCheckout()`, which is keyed on the checkout session and never overwrites a final status.
- Each webhook event ID is claimed in `stripe_webhook_events` before processing.
- A redelivery is acknowledged without being applied. A failure releases the claim and returns 500, so Stripe retries.

**How do you trust the success page?**
You don't trust the URL.
- Stripe sessions are re-fetched from Stripe.
- Simulated sessions must carry a valid HMAC signature and a `paid` status.
- Forged, unpaid and expired sessions are rejected, and E2E tests cover that.

**How do you make sure the demo can't take real money?**
`sk_live_` keys are refused at runtime (`lib/billing`).

## Chat

**Where does conversation state live?**
In the browser (`localStorage`). The API is stateless: each request carries the companion profile and the last 20 messages, and both are validated and bounded. OpenAI is called with `store: false`, and the server logs no message text.

**How do you prevent prompt injection through the companion name?**
- The name must pass the onboarding name rule: letters, spaces, hyphens, apostrophes, at most 20 characters.
- Personality, style and interests are enums.
- So nothing the client sends can add instructions to the system prompt.
- The visitor's own messages can still try to override it. The instructions say to stay in character, and the model's own safety handles the rest.

**What about someone in crisis?**
A deterministic check (`safety.ts`) returns a fixed reply with emergency and helpline guidance. It runs before any model call, in both modes. The patterns are deliberately narrow, and tests check that phrases like "this meeting is killing me" don't trigger it.

**How do you control cost?**
- Per-client limits: 8 messages per minute and 60 per hour.
- A 48 KB body cap and a 20-message context window.
- `max_output_tokens`.
- The limiter is per instance, so a provider-side budget is the real cap. A shared Redis limiter is the next step.

## Performance and quality

**Tell me about a performance problem you found.**
On mobile, Lighthouse showed the consent banner as the LCP element on most pages.
- Deferring it made LCP worse, because the largest element then painted later.
- Server-rendering it with a pre-paint hide script made it paint with the page: `/pricing` mobile went from 91–93 to 95–98.
- The same investigation found that wide tables made mobile pages 600px wide. The fix is `contain: paint` on the scroll wrapper.

**What's still not good enough?**
The landing page on mobile scores 78–85 (median 83), against 93 (median) on the day-3 build on the same machine. Experiments ruled out the analytics, the banner and the A/B rewrite. The remaining difference is a longer hydration task, which is still open. Real-CPU profiling shows only about 70 ms more JavaScript, so Lighthouse's simulation amplifies it.

**How do you test it?**
- **Vitest** for pure logic: state machines, validation, statistics, webhook processing, schema validation, chat parsing and the chat API route with a mocked OpenAI SDK.
- **Playwright** on desktop and mobile for real user flows, the API contracts and the analytics stream itself.
- **A smoke suite** (`npm run test:smoke`) for the deployed site. It is the same Playwright, but it points at a real URL, is read-only, and declines consent so it never pollutes analytics.

**Did you audit the live site? What did you find?**
Yes, see [AUDIT.md](AUDIT.md). The two critical issues were configuration, not code:
- checkout answered 503 because a production secret was missing;
- every canonical URL pointed to localhost because the site URL variable was missing.

The lesson: tests against a local build can't catch a deployment's configuration. So I added three things:
- `/api/health`, which reports each integration's mode, and degrades when a visitor would hit a broken step;
- a Vercel system-variable fallback for the site URL;
- the smoke suite. Run against production before the fixes, it failed on exactly those two issues and passed everything else.

**How do you know GA4 and Amplitude work without accounts?**
Unit tests with the vendor SDKs stubbed in a minimal fake DOM. They check four things:
- nothing loads before consent;
- after consent, the buffered events arrive with the expected payload (`send_page_view: false`, `ipAddress: false`, anonymous device ID);
- free text and emails never reach a provider;
- nothing is sent after Decline.

I checked that the tests have teeth: switching off consent gating makes them fail. What they can't prove is that Google and Amplitude accept the data. That needs real IDs and a look at their debug views.

## Product

**Why is the onboarding six steps? Isn't that a lot?**
Each step is one decision, and the companion visibly changes with each one. The investment is the point: people value what they helped make. The funnel metrics on the dashboard (step completion and drop-off) are there to prove or disprove that, step by step.

**Why put the paywall at the end of onboarding?**
That's the moment of highest intent: the companion exists, has a name and has just said hello. The plan step preselects the plan the visitor clicked on the landing page, and the free plan is always one click away.
