/**
 * Chart colors for the dark brand surface (#0e0d26).
 * Series slots 1–2 of the reference categorical palette (dark steps), in fixed
 * order; validated with the dataviz validator against this surface:
 * CVD ΔE 27.5, normal-vision ΔE 33.3, both ≥ 3:1 contrast.
 * Text never uses these colors — it uses the site's text tokens.
 */
export const SERIES = {
  A: "#338ced", // slot 1, blue
  B: "#e76624", // slot 2, orange
} as const;

/** Single-series marks (funnel, breakdowns) use slot 1. */
export const SINGLE = SERIES.A;
export const GRID = "rgb(255 255 255 / 0.08)";
export const AXIS = "rgb(255 255 255 / 0.18)";
export const SURFACE = "#0e0d26";
