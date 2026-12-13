import type { OrbPalette } from "@/components/brand/companion-orb";
import {
  getPersonality,
  INTERESTS,
  MAX_INTERESTS,
  PALETTES,
  PERSONALITIES,
  STEP_IDS,
  STYLES,
  type InterestId,
  type OnboardingStepId,
  type PersonalityId,
  type StyleId,
} from "@/config/onboarding";
import { plans, type PlanId } from "@/config/plans";

/**
 * Onboarding state model + pure transitions.
 * Everything here is framework-free so it can be unit-tested and reused
 * on the server later (e.g. persisting a companion to Supabase on Day 3).
 */

export const STATE_VERSION = 1;

export interface OnboardingState {
  version: typeof STATE_VERSION;
  interests: InterestId[];
  personality: PersonalityId | null;
  style: StyleId | null;
  companionName: string;
  palette: OrbPalette | null;
  /** Plan the visitor clicked on the landing page, used to preselect the paywall. */
  intendedPlanId: PlanId | null;
  selectedPlanId: PlanId | null;
  completedSteps: OnboardingStepId[];
  startedAt: number | null;
  completedAt: number | null;
}

export const initialOnboardingState: OnboardingState = {
  version: STATE_VERSION,
  interests: [],
  personality: null,
  style: null,
  companionName: "",
  palette: null,
  intendedPlanId: null,
  selectedPlanId: null,
  completedSteps: [],
  startedAt: null,
  completedAt: null,
};

// ---------- Parsing persisted data ----------

const interestIds = new Set<string>(INTERESTS.map((i) => i.id));
const personalityIds = new Set<string>(PERSONALITIES.map((p) => p.id));
const styleIds = new Set<string>(STYLES.map((s) => s.id));
const paletteIds = new Set<string>(PALETTES.map((p) => p.id));
const planIds = new Set<string>(plans.map((p) => p.id));
const stepIds = new Set<string>(STEP_IDS);

function oneOf<T extends string>(value: unknown, allowed: Set<string>): T | null {
  return typeof value === "string" && allowed.has(value) ? (value as T) : null;
}
function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Parses untrusted JSON (localStorage can be edited, or written by an older
 * app version) into a valid state. Unknown values are dropped, never trusted.
 */
export function parseOnboardingState(raw: unknown): OnboardingState {
  if (!raw || typeof raw !== "object") return initialOnboardingState;
  const data = raw as Record<string, unknown>;
  if (data.version !== STATE_VERSION) return initialOnboardingState;

  const interests = Array.isArray(data.interests)
    ? [...new Set(data.interests.filter((i): i is InterestId => oneOf(i, interestIds) !== null))].slice(0, MAX_INTERESTS)
    : [];
  const completedSteps = Array.isArray(data.completedSteps)
    ? STEP_IDS.filter((id) => (data.completedSteps as unknown[]).includes(id))
    : [];

  return {
    version: STATE_VERSION,
    interests,
    personality: oneOf<PersonalityId>(data.personality, personalityIds),
    style: oneOf<StyleId>(data.style, styleIds),
    companionName: typeof data.companionName === "string" ? data.companionName.slice(0, 40) : "",
    palette: oneOf<OrbPalette>(data.palette, paletteIds),
    intendedPlanId: oneOf<PlanId>(data.intendedPlanId, planIds),
    selectedPlanId: oneOf<PlanId>(data.selectedPlanId, planIds),
    completedSteps: completedSteps.filter((id) => stepIds.has(id)),
    startedAt: numberOrNull(data.startedAt),
    completedAt: numberOrNull(data.completedAt),
  };
}

// ---------- Transitions ----------

export function toggleInterest(state: OnboardingState, id: InterestId): OnboardingState {
  if (state.interests.includes(id)) {
    return { ...state, interests: state.interests.filter((i) => i !== id) };
  }
  if (state.interests.length >= MAX_INTERESTS) return state;
  return { ...state, interests: [...state.interests, id] };
}

/**
 * Choosing a personality also suggests a matching name and color —
 * but only if the user hasn't customized them yet. User edits always win.
 */
export function selectPersonality(state: OnboardingState, id: PersonalityId): OnboardingState {
  const previous = getPersonality(state.personality);
  const next = getPersonality(id);
  if (!next) return state;

  const nameUntouched = state.companionName.trim() === "" || state.companionName === previous?.defaultName;
  const paletteUntouched = state.palette === null || state.palette === previous?.palette;

  return {
    ...state,
    personality: id,
    companionName: nameUntouched ? next.defaultName : state.companionName,
    palette: paletteUntouched ? next.palette : state.palette,
  };
}

export function markStepCompleted(state: OnboardingState, step: OnboardingStepId): OnboardingState {
  if (state.completedSteps.includes(step)) return state;
  return { ...state, completedSteps: STEP_IDS.filter((id) => id === step || state.completedSteps.includes(id)) };
}
