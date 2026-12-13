"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AXIS, GRID, SURFACE } from "./chart-theme";
import { ChartTooltip, TooltipRow } from "./tooltip";

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  values: (number | null)[];
}

interface Props {
  series: LineSeries[];
  xLabels: string[];
  formatY: (v: number) => string;
  /** Fill a 10% wash under a single series. */
  area?: boolean;
  ariaLabel: string;
  height?: number;
}

const PAD = { top: 12, right: 64, bottom: 28, left: 48 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * exp >= v) return m * exp;
  return 10 * exp;
}

/**
 * Line chart with one y-axis, 2px lines, hairline grid, a crosshair that
 * snaps to the nearest day, and one tooltip listing every series.
 * Arrow keys move the crosshair when the chart has focus.
 */
export function LineChart({ series, xLabels, formatY, area = false, ariaLabel, height = 220 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = xLabels.length;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const yMax = niceMax(Math.max(0, ...all));
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const xTickEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 90))));

  const path = (values: (number | null)[]) => {
    let d = "";
    values.forEach((v, i) => {
      if (v === null) return;
      d += `${d && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    });
    return d;
  };

  const onMove = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || n === 0) return;
    const rel = clientX - box.left - PAD.left;
    setActive(Math.max(0, Math.min(n - 1, Math.round((rel / plotW) * (n - 1)))));
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setActive((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + (e.key === "ArrowRight" ? 1 : -1))));
  };

  // Direct end labels only when the ends sit well apart; otherwise the legend carries identity.
  const ends = series.map((s) => {
    const last = [...s.values].reverse().find((v) => v !== null) ?? null;
    return { s, y: last === null ? null : y(last) };
  });
  const endsApart = ends.every((a, i) => ends.every((b, j) => i === j || a.y === null || b.y === null || Math.abs(a.y - b.y) > 14));

  return (
    <div>
      {series.length > 1 ? (
        <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-label="Legend">
          {series.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div
        ref={ref}
        className="relative outline-none focus-visible:ring-2 focus-visible:ring-lavender"
        tabIndex={0}
        role="img"
        aria-label={ariaLabel}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        <svg width={width} height={height} className="block max-w-full" aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-subtle text-[11px] tabular-nums">
                {formatY(t)}
              </text>
            </g>
          ))}
          {xLabels.map((label, i) =>
            i % xTickEvery === 0 || i === n - 1 ? (
              <text key={label} x={x(i)} y={height - 8} textAnchor="middle" className="fill-subtle text-[11px]">
                {label}
              </text>
            ) : null,
          )}
          {series.map((s) => (
            <g key={s.id}>
              {area && series.length === 1 ? (
                <path d={`${path(s.values)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={s.color} opacity={0.1} />
              ) : null}
              <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          ))}
          {endsApart
            ? ends.map(({ s, y: ey }) =>
                ey === null ? null : (
                  <text key={s.id} x={width - PAD.right + 8} y={ey} dy="0.32em" className="fill-muted text-[11px]">
                    {series.length > 1 ? s.label : ""}
                  </text>
                ),
              )
            : null}
          {active !== null ? (
            <g>
              <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} stroke={AXIS} strokeWidth={1} />
              {series.map((s) => {
                const v = s.values[active];
                return v === null ? null : (
                  <circle key={s.id} cx={x(active)} cy={y(v)} r={4} fill={s.color} stroke={SURFACE} strokeWidth={2} />
                );
              })}
            </g>
          ) : null}
        </svg>
        <ChartTooltip
          state={
            active === null
              ? null
              : {
                  x: Math.min(Math.max(x(active), 80), width - 80),
                  y: PAD.top + 4,
                  content: (
                    <>
                      <p className="mb-1 text-subtle">{xLabels[active]}</p>
                      {series.map((s) => {
                        const v = s.values[active];
                        return <TooltipRow key={s.id} color={s.color} value={v === null ? "—" : formatY(v)} label={s.label} />;
                      })}
                    </>
                  ),
                }
          }
        />
      </div>
    </div>
  );
}
