/**
 * Who may see LIVE (collected) events on the dashboard. The synthetic demo is
 * public; real data — even anonymous — is not.
 *
 *  - development: always
 *  - production: only with DASHBOARD_ACCESS_KEY set, enforced by HTTP Basic
 *    auth in src/proxy.ts (any username, the key as password)
 */
export function liveDashboardEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || Boolean(process.env.DASHBOARD_ACCESS_KEY?.trim());
}

/** Constant-time comparison so the key can't be guessed byte by byte from timing. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Checks an `Authorization: Basic …` header against the access key. */
export function isAuthorized(header: string | null, key: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  try {
    const decoded = atob(header.slice(6));
    const password = decoded.slice(decoded.indexOf(":") + 1);
    return safeEqual(password, key);
  } catch {
    return false;
  }
}
