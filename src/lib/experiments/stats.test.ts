import { describe, expect, it } from "vitest";
import { normalCdf, normalQuantile, sampleRatioMismatch, sampleSizePerVariant, twoProportionZTest } from "./stats";
import { assignVariant, decideVariant, parseVariant } from "./assignment";

// Reference values computed with SciPy 1.x / statsmodels:
//   proportions_ztest, confint_proportions_2indep(method="wald"), norm.ppf/cdf, chisquare.
const REFERENCE = [
  { a: [120, 2400], b: [150, 2400], z: 1.8793639429397577, p: 0.060194816159114164, ci: [-0.0005312888170168097, 0.025531288817016804] },
  { a: [48, 1000], b: [70, 1000], z: 2.0877902517333933, p: 0.03681675930346104, ci: [0.0013694820351590233, 0.04263051796484099] },
  { a: [500, 10000], b: [520, 10000], z: 0.6428309873835109, p: 0.5203337738305434, ci: [-0.00409785083458024, 0.00809785083458023] },
  { a: [30, 812], b: [31, 790], z: 0.2399281850311136, p: 0.810385930434455, ci: [-0.016457679637566128, 0.021047066680030424] },
] as const;

describe("normal distribution", () => {
  it("matches SciPy's quantiles and CDF", () => {
    expect(normalQuantile(0.975)).toBeCloseTo(1.959963984540054, 8);
    expect(normalQuantile(0.8)).toBeCloseTo(0.8416212335729143, 8);
    expect(normalQuantile(0.001)).toBeCloseTo(-3.090232306167813, 8);
    expect(normalQuantile(0.5)).toBeCloseTo(0, 10);
    expect(normalCdf(1.96)).toBeCloseTo(0.9750021048517795, 6);
    expect(normalCdf(-2.5)).toBeCloseTo(0.006209665325776132, 6);
    expect(normalCdf(0.3)).toBeCloseTo(0.6179114221889526, 6);
  });

  it("rejects probabilities outside (0, 1)", () => {
    expect(() => normalQuantile(0)).toThrow(RangeError);
    expect(() => normalQuantile(1)).toThrow(RangeError);
  });
});

describe("twoProportionZTest", () => {
  it.each(REFERENCE)("matches statsmodels for $a vs $b", ({ a, b, z, p, ci }) => {
    const r = twoProportionZTest({ conversions: a[0], visitors: a[1] }, { conversions: b[0], visitors: b[1] });
    expect(r.z).toBeCloseTo(z, 6);
    expect(r.pValue).toBeCloseTo(p, 6);
    expect(r.confidenceInterval[0]).toBeCloseTo(ci[0], 6);
    expect(r.confidenceInterval[1]).toBeCloseTo(ci[1], 6);
    expect(r.significant).toBe(p < 0.05);
  });

  it("reports relative uplift and handles a zero baseline", () => {
    const r = twoProportionZTest({ conversions: 100, visitors: 1000 }, { conversions: 120, visitors: 1000 });
    expect(r.relativeUplift).toBeCloseTo(0.2, 10);
    expect(twoProportionZTest({ conversions: 0, visitors: 50 }, { conversions: 3, visitors: 50 }).relativeUplift).toBeNull();
  });

  it("never returns NaN for empty or identical arms", () => {
    const empty = twoProportionZTest({ conversions: 0, visitors: 0 }, { conversions: 0, visitors: 0 });
    expect(empty.pValue).toBe(1);
    expect(empty.significant).toBe(false);
    const allConvert = twoProportionZTest({ conversions: 10, visitors: 10 }, { conversions: 10, visitors: 10 });
    expect(allConvert.pValue).toBe(1);
  });

  it("flags samples too small for the normal approximation", () => {
    expect(twoProportionZTest({ conversions: 2, visitors: 40 }, { conversions: 6, visitors: 40 }).approximationValid).toBe(false);
    expect(twoProportionZTest({ conversions: 20, visitors: 400 }, { conversions: 26, visitors: 400 }).approximationValid).toBe(true);
  });

  it("rejects impossible counts", () => {
    expect(() => twoProportionZTest({ conversions: 5, visitors: 4 }, { conversions: 1, visitors: 4 })).toThrow(RangeError);
    expect(() => twoProportionZTest({ conversions: 1.5, visitors: 4 }, { conversions: 1, visitors: 4 })).toThrow(RangeError);
  });
});

describe("sampleSizePerVariant", () => {
  it("matches the closed-form result computed with SciPy", () => {
    expect(sampleSizePerVariant(0.1, 0.2)).toBe(3841);
    expect(sampleSizePerVariant(0.05, 0.1)).toBe(31234);
    expect(sampleSizePerVariant(0.3, 0.05, 0.01, 0.9)).toBe(28162);
  });

  it("validates inputs", () => {
    expect(() => sampleSizePerVariant(0, 0.1)).toThrow(RangeError);
    expect(() => sampleSizePerVariant(0.6, 1)).toThrow(RangeError);
  });
});

describe("sampleRatioMismatch", () => {
  it("matches SciPy's chi-square goodness of fit", () => {
    expect(sampleRatioMismatch(5000, 5100).pValue).toBeCloseTo(0.3197181768128675, 5);
    expect(sampleRatioMismatch(5000, 5100).mismatch).toBe(false);
    expect(sampleRatioMismatch(5000, 5400).pValue).toBeCloseTo(8.769942375590228e-5, 6);
    expect(sampleRatioMismatch(5000, 5400).mismatch).toBe(true);
  });
});

describe("variant assignment", () => {
  it("parses variants case-insensitively and nothing else", () => {
    expect(parseVariant("a")).toBe("A");
    expect(parseVariant(" B ")).toBe("B");
    expect(parseVariant("C")).toBeNull();
    expect(parseVariant(undefined)).toBeNull();
  });

  it("splits 50/50 on the random draw", () => {
    expect(assignVariant(() => 0.4999)).toBe("A");
    expect(assignVariant(() => 0.5)).toBe("B");
    let b = 0;
    for (let i = 0; i < 20_000; i++) if (assignVariant() === "B") b++;
    expect(sampleRatioMismatch(20_000 - b, b).mismatch).toBe(false);
  });

  it("keeps returning visitors in their variant and lets ?variant= override", () => {
    expect(decideVariant(null, "B", () => 0)).toEqual({ variant: "B", setCookie: false, source: "cookie" });
    expect(decideVariant(null, undefined, () => 0.9)).toEqual({ variant: "B", setCookie: true, source: "new" });
    expect(decideVariant(null, "garbage", () => 0.1)).toEqual({ variant: "A", setCookie: true, source: "new" });
    expect(decideVariant("a", "B")).toEqual({ variant: "A", setCookie: true, source: "forced" });
    expect(decideVariant("b", "B")).toEqual({ variant: "B", setCookie: false, source: "forced" });
  });
});
