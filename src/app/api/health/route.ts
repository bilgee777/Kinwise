import { connection } from "next/server";
import { buildHealthReport } from "@/lib/health/report";

/**
 * GET /api/health → 200 { status: "ok", ... } or 503 { status: "degraded", ... }
 *
 * Integration modes for uptime monitors, the smoke suite and reviewers.
 * 503 when a visitor would hit a broken step (e.g. checkout not configured).
 */
export async function GET() {
  await connection(); // evaluate env at request time, never prerender
  const report = buildHealthReport();
  return Response.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
