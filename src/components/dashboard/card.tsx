import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Dashboard panel: title, optional subtitle, chart, and a collapsible table view. */
export function Panel({
  title,
  subtitle,
  children,
  table,
  className,
  id,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  table?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("rounded-(--radius-card) border border-line bg-surface p-5 sm:p-6", className)}>
      <h2 id={id} className="text-base font-medium">
        {title}
      </h2>
      {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      <div className="mt-5">{children}</div>
      {table ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted hover:text-ink">Show table</summary>
          <div className="mt-3 overflow-x-auto">{table}</div>
        </details>
      ) : null}
    </section>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-line text-muted">
          {head.map((h, i) => (
            <th key={h} scope="col" className={cn("py-2 pr-4 font-normal", i > 0 && "text-right")}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {rows.map((row) => (
          <tr key={String(row[0])} className="border-b border-line last:border-0">
            {row.map((cell, i) =>
              i === 0 ? (
                <th key={i} scope="row" className="py-2 pr-4 font-normal">
                  {cell}
                </th>
              ) : (
                <td key={i} className="py-2 pr-4 text-right">
                  {cell}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
