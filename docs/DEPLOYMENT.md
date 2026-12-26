# Deploying to Vercel

The app is a standard Next.js 16 project: Vercel detects it with no extra configuration. Every integration has a labeled fallback, so a first deploy needs only one variable. Add the rest one service at a time.

## 1. Import the repository

1. Sign in at vercel.com with GitHub.
2. **Add New… → Project**, then pick `soulsync-ai`. If it isn't listed, grant Vercel access to the repository in the GitHub app settings.
3. Framework preset: **Next.js** (detected). Build command, output directory and install command stay at their defaults.
4. Add the environment variables below, then **Deploy**.

Node 22 or newer is required (`engines` in `package.json`); Vercel picks it up automatically.

## 2. Environment variables

Set them under **Project → Settings → Environment Variables**. `NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them.

### Minimum (first deploy)

| Variable | Value | Why |
| --- | --- | --- |
| `SIMULATED_CHECKOUT_SECRET` | 32+ random characters (`openssl rand -hex 32`) | Signs simulated checkout sessions. Production refuses simulated checkout without it: `/api/checkout` answers 503 and `/api/health` reports `degraded` |
| `NEXT_PUBLIC_SITE_URL` *(recommended)* | `https://<your-domain>` | Canonical URLs, sitemap, Open Graph, checkout redirects. On Vercel it falls back to `VERCEL_PROJECT_PRODUCTION_URL` (the production domain, set automatically), so it is required only for a custom domain you want to win over the `vercel.app` one |

With only these, the site runs fully in its labeled fallback modes:
- simulated checkout;
- scripted chat (demo mode);
- events and subscriptions in memory;
- a dashboard showing the synthetic dataset.

### Recommended

| Variable | Enables |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Persistent subscriptions, webhook idempotency and analytics events. Without Supabase these live in serverless memory and disappear between invocations |
| `OPENAI_API_KEY` (+ optional `OPENAI_MODEL`, default `gpt-6-luna`, and `OPENAI_REASONING_EFFORT`, default `none` for the default model) | Real AI replies in `/chat`. Set a monthly budget in the OpenAI dashboard too: the rate limits are per serverless instance |
| `DASHBOARD_ACCESS_KEY` | Live (collected) data on `/dashboard`, behind HTTP Basic auth: any username, this value as the password |

### Optional

| Variable | Enables |
| --- | --- |
| `STRIPE_SECRET_KEY` (`sk_test_…` only), `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_WEBHOOK_SECRET` | Stripe Checkout in test mode instead of the simulated payment page |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` | GA4, loaded only after consent |
| `NEXT_PUBLIC_AMPLITUDE_API_KEY` | Amplitude, loaded only after consent |

## 3. Supabase

1. Create a project at supabase.com. The free tier is enough.
2. Open the **SQL editor** and run the files in [`supabase/migrations`](../supabase/migrations) in name order. They are idempotent, so re-running them is safe.
3. **Project settings → API** gives you the URL, the anon key and the service-role key.
   - The service-role key bypasses Row Level Security. It is used only on the server and must never get a `NEXT_PUBLIC_` prefix.

All tables have RLS on and no policies: the browser cannot read or write them directly.

## 4. Stripe (test mode)

1. In the Stripe dashboard, switch to **Test mode**.
2. Create a product with two recurring prices: monthly $12.99 and yearly $69.99. Copy their `price_…` IDs.
3. **Developers → Webhooks → Add endpoint**:
   - URL: `https://<your-domain>/api/webhooks/stripe`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Copy the signing secret (`whsec_…`).
4. Pay with test card `4242 4242 4242 4242`. A live key (`sk_live_`) is refused at runtime.

## 5. After the first deploy

Check, in this order:

1. `https://<your-domain>/api/health` returns `"status": "ok"` and an empty `problems` list. It shows which mode every integration runs in (booleans only, never a key).
2. Run the smoke suite against the deployment:

   ```bash
   SMOKE_BASE_URL=https://<your-domain> npm run test:smoke
   ```

   It is read-only: it never completes a payment, declines analytics consent so it adds no events, and sends one chat message.

Then by hand:

1. `/` loads, and a fresh browser gets a variant. `/?variant=b` forces B.
2. The consent banner appears. After **Accept**, the Network panel shows `POST /api/events` returning 202.
3. `/onboarding` → plan → `/checkout` → payment → success page.
4. `/chat` answers, in demo mode or with AI.
5. `/dashboard` shows the synthetic notice. `/dashboard?data=live` asks for the access key.
6. Run PageSpeed Insights on the production URL, mobile and desktop, and record the numbers in `docs/ROADMAP.md`. Numbers from a real CDN beat the local measurements.

## Notes and limits

- **Rate limits are per serverless instance** (in memory). They blunt a single noisy client but are not a global quota. For a hard limit on OpenAI spend, also set a monthly budget in the OpenAI dashboard, or move the limiter to a shared store (Upstash Redis, Vercel KV).
- **Client IPs** come from `x-forwarded-for`, which Vercel sets at its edge. Behind another proxy, check that it overwrites the header.
- **Security headers** (`next.config.ts`): `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, HSTS.
  - A strict CSP is not set yet. It would need nonces for Next.js's inline scripts, the consent pre-paint script and GA4, which makes every page dynamic.
- **Preview deployments** get their own URLs. `NEXT_PUBLIC_SITE_URL` should point at production, otherwise previews redirect checkout back to production. You can set a separate value for the Preview environment.
