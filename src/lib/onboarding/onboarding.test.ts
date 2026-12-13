import { describe, expect, it } from "vitest";
import { MAX_INTERESTS } from "@/config/onboarding";
import {
  initialOnboardingState,
  markStepCompleted,
  parseOnboardingState,
  selectPersonality,
  toggleInterest,
  type OnboardingState,
} from "./state";
import { canOpenStep, firstIncompleteStep, validateCompanionName, validateStep } from "./validation";

const base = initialOnboardingState;

describe("toggleInterest", () => {
  it("adds and removes interests", () => {
    const one = toggleInterest(base, "music");
    expect(one.interests).toEqual(["music"]);
    expect(toggleInterest(one, "music").interests).toEqual([]);
  });

  it(`caps selection at ${MAX_INTERESTS}`, () => {
    const ids = ["music", "movies", "books", "gaming", "fitness", "travel"] as const;
    const state = ids.reduce<OnboardingState>((s, id) => toggleInterest(s, id), base);
    expect(state.interests).toHaveLength(MAX_INTERESTS);
    expect(state.interests).not.toContain("travel");
  });
});

describe("selectPersonality", () => {
  it("suggests a matching name and palette when untouched", () => {
    const s = selectPersonality(base, "playful");
    expect(s.companionName).toBe("Pip");
    expect(s.palette).toBe("rose");
    const switched = selectPersonality(s, "thoughtful");
    expect(switched.companionName).toBe("Sage");
    expect(switched.palette).toBe("aqua");
  });

  it("never overwrites a name or palette the user customized", () => {
    const custom = { ...selectPersonality(base, "warm"), companionName: "Luma", palette: "lavender" as const };
    const switched = selectPersonality(custom, "playful");
    expect(switched.companionName).toBe("Luma");
    expect(switched.palette).toBe("lavender");
  });
});

describe("validateCompanionName", () => {
  it.each([
    ["", "Give your companion a name."],
    ["A", "Names need at least 2 characters."],
    ["A".repeat(21), "Keep it to 20 characters or fewer."],
    ["R2-D2", "Use letters, spaces, hyphens, or apostrophes only."],
    ["<script>", "Use letters, spaces, hyphens, or apostrophes only."],
  ])("rejects %j", (name, message) => {
    expect(validateCompanionName(name)).toBe(message);
  });

  it.each(["Nova", "Mary-Jane", "Zoë", "Çağla", "O'Neil", "  Kai  "])("accepts %j", (name) => {
    expect(validateCompanionName(name)).toBeNull();
  });
});

describe("step validation and guard", () => {
  it("requires each step's input", () => {
    expect(validateStep("interests", base)).not.toBeNull();
    expect(validateStep("personality", base)).not.toBeNull();
    expect(validateStep("plan", base)).not.toBeNull();
    expect(validateStep("preview", base)).toBeNull();
  });

  it("blocks skipping ahead via URL", () => {
    expect(firstIncompleteStep(base)).toBe("interests");
    expect(canOpenStep("plan", base)).toBe(false);

    let s = markStepCompleted(toggleInterest(base, "music"), "interests");
    expect(firstIncompleteStep(s)).toBe("personality");
    expect(canOpenStep("personality", s)).toBe(true);
    expect(canOpenStep("style", s)).toBe(false);

    s = markStepCompleted(selectPersonality(s, "warm"), "personality");
    s = markStepCompleted({ ...s, style: "casual" }, "style");
    s = markStepCompleted(s, "customize");
    s = markStepCompleted(s, "preview");
    expect(firstIncompleteStep(s)).toBe("plan");
  });
});

describe("parseOnboardingState", () => {
  it("drops unknown or tampered values", () => {
    const parsed = parseOnboardingState({
      version: 1,
      interests: ["music", "hacking", "music", 42],
      personality: "evil",
      style: "casual",
      palette: "#ff0000",
      selectedPlanId: "enterprise",
      completedSteps: ["plan", "interests", "bogus"],
      startedAt: "yesterday",
    });
    expect(parsed.interests).toEqual(["music"]);
    expect(parsed.personality).toBeNull();
    expect(parsed.style).toBe("casual");
    expect(parsed.palette).toBeNull();
    expect(parsed.selectedPlanId).toBeNull();
    expect(parsed.completedSteps).toEqual(["interests", "plan"]);
    expect(parsed.startedAt).toBeNull();
  });

  it("resets on unknown schema version or garbage", () => {
    expect(parseOnboardingState({ version: 99, interests: ["music"] })).toEqual(base);
    expect(parseOnboardingState("nope")).toEqual(base);
    expect(parseOnboardingState(null)).toEqual(base);
  });
});
