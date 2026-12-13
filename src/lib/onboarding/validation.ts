import {
  MAX_INTERESTS,
  MIN_INTERESTS,
  NAME_MAX,
  NAME_MIN,
  STEP_IDS,
  type OnboardingStepId,
} from "@/config/onboarding";
import type { OnboardingState } from "./state";

/**
 * Pure step validation. Returns a user-facing error message, or null if valid.
 * The UI and the step guard both use these, so there is exactly one rule set.
 */

// Letters (any language), marks, spaces, apostrophes and hyphens; must start with a letter.
const NAME_PATTERN = /^\p{L}[\p{L}\p{M}' -]*$/u;

export function validateCompanionName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Give your companion a name.";
  if (trimmed.length < NAME_MIN) return `Names need at least ${NAME_MIN} characters.`;
  if (trimmed.length > NAME_MAX) return `Keep it to ${NAME_MAX} characters or fewer.`;
  if (!NAME_PATTERN.test(trimmed)) return "Use letters, spaces, hyphens, or apostrophes only.";
  return null;
}

export function validateStep(step: OnboardingStepId, state: OnboardingState): string | null {
  switch (step) {
    case "interests":
      if (state.interests.length < MIN_INTERESTS) return "Pick at least one thing you enjoy talking about.";
      if (state.interests.length > MAX_INTERESTS) return `Pick up to ${MAX_INTERESTS} interests.`;
      return null;
    case "personality":
      return state.personality ? null : "Choose a personality to continue.";
    case "style":
      return state.style ? null : "Choose how your companion should talk.";
    case "customize":
      return validateCompanionName(state.companionName) ?? (state.palette ? null : "Choose a look.");
    case "preview":
      // The preview is informational; it is valid once every earlier step is.
      return null;
    case "plan":
      return state.selectedPlanId ? null : "Choose a plan to continue.";
  }
}

/**
 * The furthest step a visitor may open: the first step that is not yet valid.
 * Prevents skipping ahead via the URL (e.g. ?step=plan on a fresh session).
 */
export function firstIncompleteStep(state: OnboardingState): OnboardingStepId {
  for (const step of STEP_IDS) {
    if (step === "plan") return step;
    if (validateStep(step, state) !== null || !state.completedSteps.includes(step)) return step;
  }
  return STEP_IDS[STEP_IDS.length - 1];
}

export function canOpenStep(step: OnboardingStepId, state: OnboardingState): boolean {
  return STEP_IDS.indexOf(step) <= STEP_IDS.indexOf(firstIncompleteStep(state));
}
