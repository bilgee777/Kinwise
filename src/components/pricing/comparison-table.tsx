import { comparisonRows, type ComparisonValue } from "@/config/plan-comparison";
import { plans } from "@/config/plans";
import { cn } from "@/lib/utils";

function Cell({ value }: { value: ComparisonValue }) {
  if (value === true) {
    return (
      <>
        <svg viewBox="0 0 16 16" className="mx-auto size-4 text-lavender" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="sr-only">Included</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <span aria-hidden="true" className="text-subtle">—</span>
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return <>{value}</>;
}

/**
 * A real <table> with column and row headers, so screen readers announce
 * "Plus Annual, Companions, 2". Scrolls horizontally on small screens.
 */
export function ComparisonTable() {
  return (
    <div className="table-scroll rounded-(--radius-card) border border-line" tabIndex={0} role="region" aria-labelledby="compare-title">
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <caption className="sr-only">Feature comparison of the Free, Plus Monthly and Plus Annual plans</caption>
        <thead>
          <tr className="border-b border-line bg-surface/60">
            <th scope="col" className="p-4 text-left font-medium text-muted">
              Feature
            </th>
            {plans.map((plan) => (
              <th key={plan.id} scope="col" className={cn("p-4 text-center font-medium", plan.highlighted && "text-lavender")}>
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparisonRows.map((row) => (
            <tr key={row.feature} className="border-b border-line last:border-0">
              <th scope="row" className="p-4 text-left font-normal text-muted">
                {row.feature}
              </th>
              {plans.map((plan) => (
                <td key={plan.id} className="p-4 text-center">
                  <Cell value={row.values[plan.id]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
