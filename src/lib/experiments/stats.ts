/**
 * A/B test statistics for conversion rates (frequentist, two-sided).
 * Pure functions, no dependencies; verified against SciPy/statsmodels in
 * stats.test.ts. Methodology: docs/AB_TESTING.md.
 */

// ---------- Normal distribution ----------

/** Complementary error function (Numerical Recipes erfcc, |relative error| < 1.2e-7). */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 +
        t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}

/** Standard normal CDF Φ(z). */
export function normalCdf(z: number): number {
  return 0.5 * erfc(-z / Math.SQRT2);
}

/** Inverse standard normal CDF Φ⁻¹(p), Acklam's algorithm (relative error < 1.2e-9). */
export function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError("p must be in (0, 1)");
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const low = 0.02425;

  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - low) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

// ---------- Two-proportion z-test ----------

export interface ArmCounts {
  /** Units that converted (e.g. sessions that started onboarding). */
  conversions: number;
  /** Units exposed to the variant. */
  visitors: number;
}

export interface TwoProportionResult {
  controlRate: number;
  treatmentRate: number;
  /** treatment − control, in rate units (0.012 = 1.2 percentage points). */
  absoluteDifference: number;
  /** (treatment − control) / control, or null when control converted 0%. */
  relativeUplift: number | null;
  /** Pooled-variance z statistic. */
  z: number;
  /** Two-sided p-value. */
  pValue: number;
  /** Confidence interval for the absolute difference (unpooled / Wald). */
  confidenceInterval: [number, number];
  confidenceLevel: number;
  significant: boolean;
  /** Normal approximation is reasonable: ≥ 5 successes and failures in each arm. */
  approximationValid: boolean;
}

function assertCounts({ conversions, visitors }: ArmCounts): void {
  if (!Number.isInteger(conversions) || !Number.isInteger(visitors) || conversions < 0 || conversions > visitors) {
    throw new RangeError("conversions must be an integer between 0 and visitors");
  }
}

export function twoProportionZTest(control: ArmCounts, treatment: ArmCounts, alpha = 0.05): TwoProportionResult {
  assertCounts(control);
  assertCounts(treatment);
  const nA = control.visitors;
  const nB = treatment.visitors;
  const pA = nA === 0 ? 0 : control.conversions / nA;
  const pB = nB === 0 ? 0 : treatment.conversions / nB;
  const diff = pB - pA;
  const zCrit = normalQuantile(1 - alpha / 2);

  let z = 0;
  let pValue = 1;
  if (nA > 0 && nB > 0) {
    const pooled = (control.conversions + treatment.conversions) / (nA + nB);
    const sePooled = Math.sqrt(pooled * (1 - pooled) * (1 / nA + 1 / nB));
    if (sePooled > 0) {
      z = diff / sePooled;
      pValue = Math.min(1, 2 * (1 - normalCdf(Math.abs(z))));
    }
  }

  const seUnpooled = nA > 0 && nB > 0 ? Math.sqrt((pA * (1 - pA)) / nA + (pB * (1 - pB)) / nB) : 0;
  const ok = (c: number, n: number) => c >= 5 && n - c >= 5;

  return {
    controlRate: pA,
    treatmentRate: pB,
    absoluteDifference: diff,
    relativeUplift: pA === 0 ? null : diff / pA,
    z,
    pValue,
    confidenceInterval: [diff - zCrit * seUnpooled, diff + zCrit * seUnpooled],
    confidenceLevel: 1 - alpha,
    significant: pValue < alpha,
    approximationValid: ok(control.conversions, nA) && ok(treatment.conversions, nB),
  };
}

// ---------- Sample size ----------

/**
 * Visitors needed PER VARIANT to detect a relative lift of `mdeRelative`
 * over `baselineRate` with a two-sided test at `alpha` and `power`.
 *
 *   n = ( z₁₋α/₂·√(2·p̄(1−p̄)) + z₁₋β·√(p₁(1−p₁) + p₂(1−p₂)) )² / (p₂ − p₁)²
 */
export function sampleSizePerVariant(baselineRate: number, mdeRelative: number, alpha = 0.05, power = 0.8): number {
  if (!(baselineRate > 0 && baselineRate < 1)) throw new RangeError("baselineRate must be in (0, 1)");
  if (!(mdeRelative > 0)) throw new RangeError("mdeRelative must be > 0");
  const p1 = baselineRate;
  const p2 = baselineRate * (1 + mdeRelative);
  if (p2 >= 1) throw new RangeError("baselineRate × (1 + mdeRelative) must be < 1");

  const zAlpha = normalQuantile(1 - alpha / 2);
  const zBeta = normalQuantile(power);
  const pBar = (p1 + p2) / 2;
  const numerator = zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) + zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil(numerator ** 2 / (p2 - p1) ** 2);
}

// ---------- Guardrail ----------

/**
 * Sample ratio mismatch check: with a 50/50 split, a very uneven count of
 * exposed units usually means broken assignment or tracking, and the test
 * result should not be trusted. Chi-square goodness of fit, 1 df.
 */
export function sampleRatioMismatch(countA: number, countB: number, threshold = 0.001): { pValue: number; mismatch: boolean } {
  const total = countA + countB;
  if (total === 0) return { pValue: 1, mismatch: false };
  const expected = total / 2;
  const chi2 = ((countA - expected) ** 2 + (countB - expected) ** 2) / expected;
  // For 1 df, P(χ² > x) = 2·(1 − Φ(√x)).
  const pValue = Math.min(1, 2 * (1 - normalCdf(Math.sqrt(chi2))));
  return { pValue, mismatch: pValue < threshold };
}
