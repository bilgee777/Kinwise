/**
 * Runtime privacy guard — defense in depth behind the TypeScript event types.
 *
 * Types stop honest mistakes at compile time, but `as` casts or future
 * refactors could still leak data. Before anything leaves the app, we keep only:
 *   - numbers and booleans
 *   - identifier-like strings (lowercase enum IDs such as "warm" or "step_2")
 *   - a single uppercase letter (experiment variants "A" / "B") — one letter
 *     cannot carry a name or a message
 * and drop any key on the denylist. Free text (names, messages) never matches
 * the identifier pattern, so it is removed even if someone types it as a string.
 */

const IDENTIFIER = /^(?:[a-z0-9][a-z0-9_:.\-]{0,63}|[A-Z])$/;
const DENYLIST = new Set([
  "name",
  "companion_name",
  "email",
  "message",
  "text",
  "content",
  "interests",
  "answer",
  "card",
  "phone",
]);

export type SafeProps = Record<string, string | number | boolean>;

export function sanitizeProps(props: object): { safe: SafeProps; dropped: string[] } {
  const safe: SafeProps = {};
  const dropped: string[] = [];

  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    const allowed =
      !DENYLIST.has(key) &&
      ((typeof value === "number" && Number.isFinite(value)) ||
        typeof value === "boolean" ||
        (typeof value === "string" && IDENTIFIER.test(value)));

    if (allowed) safe[key] = value as string | number | boolean;
    else dropped.push(key);
  }
  return { safe, dropped };
}
