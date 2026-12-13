# A/B testing methodology

How SoulSync runs, measures and decides its landing-page experiment. Code:
[`src/proxy.ts`](../src/proxy.ts) (assignment),
[`src/lib/experiments/stats.ts`](../src/lib/experiments/stats.ts) (statistics),
[`src/lib/dashboard/metrics.ts`](../src/lib/dashboard/metrics.ts) (what is counted),
[`src/components/dashboard/experiment-panel.tsx`](../src/components/dashboard/experiment-panel.tsx) (verdict).

## The experiment: `hero_headline_v1`

| | |
| --- | --- |
| **Hypothesis** | A headline about *fit* ("Conversations that fit the way you think.") makes more visitors start onboarding than a headline about *presence* ("Someone who's always glad you're here."). |
| **Variants** | A (control): "Someone who's always glad you're here." · B: "Conversations that fit the way you think." Copy lives in [`src/config/experiments.ts`](../src/config/experiments.ts). |
| **Unit** | Browser session (`session_id`, anonymous, per tab). The assignment itself is per browser (cookie), so a returning visitor keeps their variant. |
| **Split** | 50 / 50 |
| **Primary metric** | Onboarding start rate = exposed sessions with `onboarding_started` ÷ exposed sessions |
| **Secondary (descriptive only)** | CTA click rate, onboarding completion, paid conversion |
| **Planned effect (MDE)** | 10 % relative lift |
| **α / power** | 0.05 two-sided / 80 % |

Only the primary metric decides. Secondary metrics are shown for context. Testing four metrics and acting on whichever crosses p < 0.05 would inflate the false-positive rate.

## Assignment

```
GET /  ──▶ proxy.ts ──▶ cookie ss_exp_hero_headline_v1 = A|B ?
                         ├─ yes → keep it
                         ├─ ?variant=a|b → force it (QA, shareable previews), store it
                         └─ no → crypto.getRandomValues() → 50/50, store it (90 days)
                       rewrite "/" → /lp/a or /lp/b  (both statically prerendered)
```

- **No flicker.** The variant is decided before rendering, so the first HTML byte already holds the right headline. There is no client-side swap.
- **Still static.** Both variants are prerendered pages. The proxy only rewrites, so the landing keeps its CDN caching and Lighthouse scores.
- **One URL.** `/lp/*` redirects to `/`, and both variants declare `/` as canonical, so search engines see a single page.
- **Sticky.** A plain cookie, not httpOnly, so `track()` can attach the variant to every event as `hero_variant`. It contains no personal data.

## Exposure

`experiment_exposed` fires once per session when the landing renders (sessionStorage flag). The denominator is **exposed sessions**, not assigned cookies: a cookie set by a bot or a prefetch that never renders counts for nothing.

Downstream events (onboarding, checkout) are attributed through the `hero_variant` context field. Each session belongs to the variant it was exposed to.

## Statistics

For conversions *x* out of *n* in each arm, with *p̂ = x / n*:

**Two-proportion z-test (pooled), two-sided**

```
p̄  = (x_A + x_B) / (n_A + n_B)
SE₀ = √( p̄(1 − p̄) (1/n_A + 1/n_B) )
z   = (p̂_B − p̂_A) / SE₀
p   = 2 · (1 − Φ(|z|))
```

**95 % confidence interval for the difference (Wald, unpooled)**

```
SE = √( p̂_A(1 − p̂_A)/n_A + p̂_B(1 − p̂_B)/n_B )
CI = (p̂_B − p̂_A) ± 1.96 · SE
```

**Relative uplift** = (p̂_B − p̂_A) / p̂_A. It is undefined when A's rate is 0, and the dashboard then shows "—".

**Required sample per variant** for a relative lift *δ* over baseline *p₁*:

```
p₂ = p₁(1 + δ)
n  = ( z₁₋α/₂ · √(2p̄(1 − p̄)) + z₁₋β · √(p₁(1 − p₁) + p₂(1 − p₂)) )² / (p₂ − p₁)²
```

The dashboard uses A's observed primary rate as *p₁*.

**Sample-ratio mismatch (SRM):** a χ² goodness-of-fit test of exposed counts against the planned 50/50. If p < 0.001, the split itself is broken (caching, bot traffic, a redirect bug). The dashboard then shows "Check the setup" and no winner.

The normal CDF uses a Numerical Recipes `erfc` approximation, and the quantile uses Acklam's algorithm. Unit tests check every function against SciPy/statsmodels reference values, for example 120/2400 vs 150/2400 → z = 1.87936, p = 0.06019.

The normal approximation needs at least 5 successes and 5 failures in each arm. When that fails, `approximationValid` is false and the verdict stays "Keep running".

## Decision rule (no peeking)

The verdict on the dashboard follows this order:

1. **SRM detected** → "Check the setup". Fix assignment before reading any result.
2. **Planned sample not reached** in both arms, or the normal approximation not yet valid → "Keep running". The p-value is shown but explicitly labeled interim. A fixed-horizon test checked daily and stopped at the first p < 0.05 has a false-positive rate far above 5 %.
3. **Sample reached, p ≥ 0.05** → "No significant difference". Keep A, the simpler and current option.
4. **Sample reached, p < 0.05** → the variant with the higher rate wins. The CI shows the plausible size of the effect, not only its sign.

## Synthetic demo data

The public dashboard shows a **seeded synthetic dataset** by default (`src/lib/dashboard/synthetic.ts`). It is labeled on the page and never mixed with real events.

- IDs are prefixed `demo-`. The generator is deterministic (seed `20261214`, 180 days).
- Its rates are invented assumptions. Variant B has a built-in lift, so the charts have something to show.
- It demonstrates the pipeline and the statistics. It is **not** evidence that either headline works.

Real events (`?data=live`) come from `/api/events`. In production they are only visible with `DASHBOARD_ACCESS_KEY`.

## Known limitations

- **Session-level unit.** One person on two tabs or two devices counts as two sessions, which breaks independence slightly. A logged-in user ID would fix this, but the app avoids identifiers on purpose.
- **Consent bias.** Only visitors who accept analytics send events. If acceptance differs by variant, the comparison is biased. Consent is asked identically for both arms, so this should be balanced, and SRM would flag a strong imbalance.
- **Fixed horizon.** No sequential testing (e.g. mSPRT or always-valid p-values) and no multiple-testing correction across secondary metrics. Both are deliberate simplifications, documented rather than hidden.
- **Novelty effects** and day-of-week patterns are not modelled. Run at least one full week, even when the sample is reached sooner.
