import { HERO_EXPERIMENT_KEY, HERO_VARIANTS } from "@/config/experiments";
import { PALETTES, PERSONALITIES, STEP_IDS, STYLES } from "@/config/onboarding";
import { plans } from "@/config/plans";
import {
  SUPPORTED_SCHEMA_VERSIONS,
  type AnalyticsEventMap,
  type AnalyticsEventName,
  type AnalyticsRecord,
  type EventContext,
} from "./events";

/**
 * Runtime validation of incoming analytics records, for the first-party
 * collector (/api/events). The TypeScript catalogue protects our own code;
 * this protects the server from anything a browser can send — a stale
 * client, a modified one, or a script posting junk.
 *
 * Every event has an exact property schema: unknown keys, wrong types and
 * out-of-range enum values reject the record.
 */

type Check = (value: unknown) => boolean;

const oneOf =
  (values: readonly unknown[]): Check =>
  (v) =>
    values.includes(v);
const int =
  (min: number, max: number): Check =>
  (v) =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const bool: Check = (v) => typeof v === "boolean";

const PLAN = oneOf(plans.map((p) => p.id));
const VARIANT = oneOf(HERO_VARIANTS);
const STEP = oneOf(STEP_IDS);
const MODE = oneOf(["stripe_test", "simulated"]);
const CTA_LOCATION = oneOf(["nav", "hero", "pricing", "final_cta", "mobile_nav"]);
const ENTRY_POINT = oneOf(["nav", "hero", "pricing", "final_cta", "mobile_nav", "direct"]);
const CHAT_MODE = oneOf(["openai", "demo"]);
const PAYWALL_SOURCE = oneOf(["onboarding", "pricing_page"]);
const STEP_PROPS = { step_id: STEP, step_index: int(0, 20), total_steps: int(1, 20) };
const HOUR_MS = 3_600_000;

interface PropSchema {
  required: Record<string, Check>;
  optional?: Record<string, Check>;
}

export const EVENT_PROP_SCHEMAS = {
  landing_page_viewed: { required: { variant: VARIANT } },
  experiment_exposed: { required: { experiment_key: oneOf([HERO_EXPERIMENT_KEY]), variant: VARIANT } },
  cta_clicked: { required: { location: CTA_LOCATION, variant: VARIANT }, optional: { plan_id: PLAN } },
  onboarding_started: { required: { entry_point: ENTRY_POINT, resumed: bool }, optional: { intended_plan_id: PLAN } },
  onboarding_step_viewed: { required: STEP_PROPS },
  onboarding_step_completed: {
    required: { ...STEP_PROPS, time_on_step_ms: int(0, 24 * HOUR_MS) },
    optional: { selection_count: int(0, 50) },
  },
  onboarding_step_back: { required: { from_step_id: STEP, to_step_id: STEP } },
  onboarding_validation_failed: { required: { step_id: STEP } },
  onboarding_completed: { required: { duration_ms: int(0, 30 * 24 * HOUR_MS), total_steps: int(1, 20) } },
  companion_created: {
    required: {
      personality: oneOf(PERSONALITIES.map((p) => p.id)),
      communication_style: oneOf(STYLES.map((s) => s.id)),
      palette: oneOf(PALETTES.map((p) => p.id)),
      interest_count: int(0, 50),
    },
  },
  paywall_viewed: { required: { source: PAYWALL_SOURCE } },
  plan_selected: { required: { plan_id: PLAN, source: PAYWALL_SOURCE, preselected: bool } },
  checkout_started: { required: { plan_id: PLAN, mode: MODE } },
  checkout_failed: {
    required: {
      plan_id: PLAN,
      reason: oneOf(["card_declined", "session_expired", "unavailable", "server_error", "network_error"]),
    },
  },
  checkout_canceled: { required: { plan_id: PLAN, mode: MODE } },
  checkout_completed: { required: { plan_id: PLAN, mode: MODE } },
  chat_viewed: { required: { mode: CHAT_MODE, has_companion: bool } },
  chat_message_sent: { required: { mode: CHAT_MODE, turn_index: int(1, 500), suggested: bool } },
  chat_reply_received: { required: { mode: CHAT_MODE, turn_index: int(1, 500), latency_ms: int(0, 10 * 60_000) } },
  chat_reply_failed: {
    required: { mode: CHAT_MODE, reason: oneOf(["rate_limited", "invalid", "upstream_error", "network_error"]) },
  },
} satisfies Record<AnalyticsEventName, PropSchema>;

const ID = /^[A-Za-z0-9_-]{8,64}$/;
const PATH = /^\/[A-Za-z0-9/_\-.]{0,199}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validProps(schema: PropSchema, props: unknown): boolean {
  if (!isRecord(props)) return false;
  const all = { ...schema.required, ...schema.optional };
  for (const [key, value] of Object.entries(props)) {
    const check = all[key];
    if (!check || !check(value)) return false;
  }
  return Object.keys(schema.required).every((key) => key in props);
}

function validContext(ctx: unknown, now: number): ctx is EventContext {
  if (!isRecord(ctx)) return false;
  const { event_id, session_id, timestamp, path, device_type, hero_variant, schema_version } = ctx;
  if (typeof event_id !== "string" || !ID.test(event_id)) return false;
  if (typeof session_id !== "string" || !ID.test(session_id)) return false;
  if (typeof path !== "string" || !PATH.test(path)) return false;
  if (!oneOf(["mobile", "tablet", "desktop"])(device_type)) return false;
  if (hero_variant !== null && !VARIANT(hero_variant)) return false;
  if (typeof schema_version !== "number" || !SUPPORTED_SCHEMA_VERSIONS.includes(schema_version)) return false;
  if (typeof timestamp !== "string") return false;
  const t = Date.parse(timestamp);
  // Allow for clock skew and delayed (beacon) delivery, but not arbitrary dates.
  return Number.isFinite(t) && t <= now + 5 * 60_000 && t >= now - 24 * HOUR_MS;
}

/** Returns a clean record, or null if anything about it is off. */
export function validateRecord(input: unknown, now: number = Date.now()): AnalyticsRecord | null {
  if (!isRecord(input)) return null;
  const { name, props, context } = input;
  if (typeof name !== "string" || !Object.hasOwn(EVENT_PROP_SCHEMAS, name)) return null;
  const eventName = name as AnalyticsEventName;
  if (!validProps(EVENT_PROP_SCHEMAS[eventName], props)) return null;
  if (!validContext(context, now)) return null;

  const c = context;
  return {
    name: eventName,
    props: props as AnalyticsEventMap[typeof eventName],
    // Rebuilt field by field: extra context keys are dropped, not stored.
    context: {
      event_id: c.event_id,
      session_id: c.session_id,
      timestamp: new Date(Date.parse(c.timestamp)).toISOString(),
      path: c.path,
      device_type: c.device_type,
      hero_variant: c.hero_variant,
      schema_version: c.schema_version,
    },
  };
}
