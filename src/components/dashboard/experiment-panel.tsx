import { heroVariants } from "@/config/experiments";
import type { ExperimentReport } from "@/lib/dashboard/metrics";
import { formatCount, formatPercent, formatPp, formatPValue, formatRelative } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { SERIES } from "./chart-theme";

type Verdict = { tone: "good" | "neutral" | "warn"; icon: string; label: string; detail: string };

/**
 * Decision rule (docs/AB_TESTING.md): the test is read only once the planned
 * sample is reached, and only on the pre-registered primary metric. Before
 * that, a "significant" p-value is shown but not acted on (peeking inflates
 * false positives).
 */
function verdict(report: ExperimentReport): Verdict {
  const primary = report.metrics.find((m) => m.primary) ?? report.metrics[0];
  const perArm = Math.min(report.exposures.A, report.exposures.B);
  if (report.srm.mismatch) {
    return { tone: "warn", icon: "!", label: "Check the setup", detail: "The A/B split is uneven (sample ratio mismatch). Results are not trustworthy until it is fixed." };
  }
  if (!report.requiredPerVariant || perArm < report.requiredPerVariant || !primary.test.approximationValid) {
    const progress = report.requiredPerVariant ? Math.min(1, perArm / report.requiredPerVariant) : 0;
    return {
      tone: "neutral",
      icon: "…",
      label: "Keep running",
      detail: `${formatPercent(progress, 0)} of the planned sample. Don't act on interim p-values.`,
    };
  }
  if (!primary.test.significant) {
    return { tone: "neutral", icon: "=", label: "No significant difference", detail: "Planned sample reached; the difference is within noise at 95% confidence." };
  }
  const bWins = primary.test.absoluteDifference > 0;
  return {
    tone: "good",
    icon: "✓",
    label: `Variant ${bWins ? "B" : "A"} wins`,
    detail: `${primary.label}: ${formatRelative(primary.test.relativeUplift ?? 0)} relative, p ${formatPValue(primary.test.pValue)}.`,
  };
}

function CiMark({ ci, point, scale }: { ci: [number, number]; point: number; scale: number }) {
  const W = 140;
  const H = 22;
  const x = (v: number) => W / 2 + (v / scale) * (W / 2 - 6);
  const label = `95% CI ${formatPp(ci[0])} to ${formatPp(ci[1])}`;
  return (
    <svg width={W} height={H} role="img" aria-label={label} className="text-muted">
      <line x1={W / 2} x2={W / 2} y1={2} y2={H - 2} stroke="currentColor" strokeWidth={1.5} strokeDasharray="6 4" opacity={0.6} />
      <line x1={x(ci[0])} x2={x(ci[1])} y1={H / 2} y2={H / 2} stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      <circle cx={x(point)} cy={H / 2} r={4} fill={SERIES.B} stroke="#0e0d26" strokeWidth={2} />
    </svg>
  );
}

export function ExperimentPanel({ report }: { report: ExperimentReport }) {
  const v = verdict(report);
  const scale = Math.max(0.005, ...report.metrics.flatMap((m) => m.test.confidenceInterval.map(Math.abs)));
  const perArm = Math.min(report.exposures.A, report.exposures.B);
  const progress = report.requiredPerVariant ? Math.min(1, perArm / report.requiredPerVariant) : 0;

  return (
    <section aria-labelledby="experiment-title" className="rounded-(--radius-card) border border-line bg-surface p-5 sm:p-6" data-testid="experiment-panel">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="experiment-title" className="text-base font-medium">
            A/B test · landing headline <code className="ml-1 text-xs text-subtle">{report.key}</code>
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            A: “{heroVariants.A.headline.lead} {heroVariants.A.headline.emphasis}” vs B: “{heroVariants.B.headline.lead}{" "}
            {heroVariants.B.headline.emphasis}” Primary metric: onboarding start rate per exposed session. Planned for a{" "}
            {formatPercent(report.mde, 0)} relative lift at α = 0.05, power 80%.
          </p>
        </div>
        <p
          data-testid="experiment-verdict"
          className={cn(
            "flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
            v.tone === "good" ? "border-success/40 text-success" : v.tone === "warn" ? "border-danger/40 text-danger" : "border-line-strong text-ink",
          )}
        >
          <span aria-hidden="true">{v.icon}</span>
          {v.label}
        </p>
      </div>
      <p className="mt-3 text-sm text-muted">{v.detail}</p>

      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted">Exposed sessions</dt>
          <dd className="mt-1 flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: SERIES.A }} />A {formatCount(report.exposures.A)}
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: SERIES.B }} />B {formatCount(report.exposures.B)}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-muted">Split check (SRM)</dt>
          <dd className={cn("mt-1", report.srm.mismatch ? "text-danger" : "text-ink")}>
            <span aria-hidden="true">{report.srm.mismatch ? "! " : "✓ "}</span>
            {report.srm.mismatch ? "Mismatch" : "Balanced"} <span className="text-subtle">(p {formatPValue(report.srm.pValue)})</span>
          </dd>
        </div>
        <div>
          <dt className="text-muted">Sample progress</dt>
          <dd className="mt-1">
            <div
              className="h-2 w-full rounded-full bg-[#1757ac]/40"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              aria-label="Share of planned sample per variant"
            >
              <div className="h-2 rounded-full" style={{ width: `${progress * 100}%`, background: SERIES.A }} />
            </div>
            <p className="mt-1 text-xs text-subtle">
              {formatCount(perArm)} of {report.requiredPerVariant ? formatCount(report.requiredPerVariant) : "—"} per variant
            </p>
          </dd>
        </div>
      </dl>

      <div className="table-scroll mt-6" tabIndex={0} role="region" aria-label="A/B results table">
        <table className="w-full min-w-[44rem] border-collapse text-sm">
          <caption className="sr-only">Conversion rates by variant with relative uplift, 95% confidence interval and p-value</caption>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th scope="col" className="py-2 pr-4 font-normal">Metric</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">A</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">B</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">Uplift</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">95% CI (B − A)</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">p-value</th>
              <th scope="col" className="py-2 font-normal">
                <span className="sr-only">Interval</span>
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {report.metrics.map((m) => (
              <tr key={m.id} className="border-b border-line last:border-0" data-testid={`ab-row-${m.id}`}>
                <th scope="row" className="py-3 pr-4 text-left font-normal">
                  {m.label}
                  {m.primary ? <span className="ml-2 rounded-full border border-line-strong px-1.5 text-[10px] text-muted">primary</span> : null}
                </th>
                <td className="py-3 pr-4 text-right">
                  {formatPercent(m.test.controlRate)} <span className="text-xs text-subtle">({formatCount(m.a.conversions)})</span>
                </td>
                <td className="py-3 pr-4 text-right">
                  {formatPercent(m.test.treatmentRate)} <span className="text-xs text-subtle">({formatCount(m.b.conversions)})</span>
                </td>
                <td className="py-3 pr-4 text-right">{m.test.relativeUplift === null ? "—" : formatRelative(m.test.relativeUplift)}</td>
                <td className="py-3 pr-4 text-right text-muted">
                  {formatPp(m.test.confidenceInterval[0])} … {formatPp(m.test.confidenceInterval[1])}
                </td>
                <td className={cn("py-3 pr-4 text-right", m.test.significant ? "text-ink" : "text-muted")}>
                  {formatPValue(m.test.pValue)}
                  {m.test.significant ? <span className="sr-only"> (significant)</span> : null}
                </td>
                <td className="py-1">
                  <CiMark ci={m.test.confidenceInterval} point={m.test.absoluteDifference} scale={scale} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-subtle">
        Two-sided two-proportion z-test (pooled), Wald interval for the difference. Secondary metrics are descriptive; the
        decision uses the primary metric only. The dashed line is zero difference.
      </p>
    </section>
  );
}
