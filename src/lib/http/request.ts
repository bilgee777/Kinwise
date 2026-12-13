import "server-only";

/**
 * Small guards shared by the JSON API routes.
 */

/** Public origin for building absolute redirect URLs (Stripe needs them). */
export function publicOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return configured ? configured.replace(/\/$/, "") : new URL(request.url).origin;
}

/**
 * Rejects cross-site POSTs (CSRF): browsers always send Origin on POST, and
 * it must match this site. Requests without Origin (curl, server-to-server)
 * are allowed; they cannot carry a victim's browser context.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return origin === new URL(request.url).origin || origin === publicOrigin(request);
}

export async function readJsonBody(request: Request, maxBytes = 4096): Promise<unknown> {
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function jsonError(status: number, error: string, message: string): Response {
  return Response.json({ error, message }, { status, headers: { "Cache-Control": "no-store" } });
}
