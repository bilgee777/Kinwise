# Demo script (about 6 minutes)

A walkthrough for a live demo or a screen recording. Each step says **what to show** and **what to say**. Use a fresh private window so the consent banner and the A/B assignment appear as a new visitor sees them.

**Before you start**

- Open the deployed URL, or run `npm run build && npm start`.
- Open DevTools → Network, filtered to `events|chat`.
- Keep a second tab on `/dashboard`.

## 1. Landing and the A/B test (1 min)

- **Show:** `/` in a fresh private window, then the cookie `ss_exp_hero_headline_v1` in DevTools → Application. Open `/?variant=b` to show the other headline.
- **Say:** "Every new visitor is assigned A or B by the proxy before the page renders. Both versions are prerendered, so there is no flicker and the page still comes from the CDN. The cookie keeps the assignment for 90 days."

## 2. Consent (30 s)

- **Show:** the banner. Point out that Decline and Accept are the same size. Click **Accept**: a `POST /api/events` returns 202.
- **Say:** "Nothing leaves the browser before this choice. Events from before it are buffered, sent on accept and dropped on decline, so the experiment's denominator isn't lost."

## 3. Onboarding (1.5 min)

- **Show:** click the hero CTA. Pick interests, a personality (the name and colour update live), a style, then a name. The companion greets you in the preview. Press browser Back once, then reload.
- **Say:** "Six steps, each validated, all keyboard-operable. Progress survives a reload, and the URL can't skip ahead. Analytics only see IDs and counts: never the name or which interests you chose."

## 4. Paywall and checkout (1 min)

- **Show:** choose Plus Annual → order review → pay.
  - In simulated mode, click "succeeds".
  - With Stripe, use card `4242…`.
  - On the success page, reload it.
- **Say:** "The success page re-verifies the session on the server. A forged URL is rejected. Webhook and redirect share one idempotent fulfillment, so reloading doesn't create a second subscription."

## 5. Chat (1 min)

- **Show:** `/chat`. The companion you just made greets you. Send a suggested message and a typed one. Point out the mode label. Reload: the conversation is still there.
- **Say:**
  - "Replies stream from OpenAI when a key is set. Without one, it's a clearly labeled scripted demo. The server is stateless: the conversation stays in the browser.
  - There are per-client rate limits, and a fixed, reviewed reply with real crisis resources if someone signals self-harm. That one doesn't depend on the model."

## 6. Dashboard (1 min)

- **Show:** `/dashboard`. Read the synthetic-data notice aloud. Change the date range and the device filter. Hover a chart, then open "Show table". Point at the A/B verdict and the sample progress bar.
- **Say:**
  - "This is a seeded synthetic dataset, labeled as such. Real events are a separate source behind an access key.
  - The A/B panel runs a two-proportion z-test with a confidence interval and an SRM check. It won't declare a winner before the planned sample size, because peeking at p-values daily inflates false positives."

## Closing line

"Everything you saw has a test. The interesting bugs, like the variant silently missing from analytics and mobile pages being 600px wide, were caught by tests and measurement, not by users. The write-up is in the case study."
