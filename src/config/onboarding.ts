import type { OrbPalette } from "@/components/brand/companion-orb";

/**
 * Onboarding content. All options are bounded enums (IDs), which is what
 * makes them safe to validate on load and safe to aggregate in analytics.
 * Display labels live next to their IDs so copy changes never touch logic.
 */

// ---------- Steps ----------

export const ONBOARDING_STEPS = [
  { id: "interests", label: "Interests" },
  { id: "personality", label: "Personality" },
  { id: "style", label: "Style" },
  { id: "customize", label: "Name & look" },
  { id: "preview", label: "Meet" },
  { id: "plan", label: "Plan" },
] as const;

export type OnboardingStepId = (typeof ONBOARDING_STEPS)[number]["id"];
export const STEP_IDS: readonly OnboardingStepId[] = ONBOARDING_STEPS.map((s) => s.id);
export const TOTAL_STEPS = ONBOARDING_STEPS.length;

// ---------- Interests ----------

export const INTERESTS = [
  { id: "music", label: "Music", reaction: "Music! I'll want to hear what's on repeat.", opener: "What song has been stuck in your head lately?" },
  { id: "movies", label: "Movies & TV", reaction: "A fellow watcher. We'll have plenty to discuss.", opener: "What's the last thing you watched that actually surprised you?" },
  { id: "books", label: "Books", reaction: "Books are my favorite way to visit other minds.", opener: "Is there a book you keep recommending to people?" },
  { id: "gaming", label: "Gaming", reaction: "Gaming? I'm ready for some lore deep-dives.", opener: "What game have you sunk the most hours into?" },
  { id: "fitness", label: "Fitness", reaction: "I'll cheer on every workout. Even the skipped ones.", opener: "What kind of movement actually makes you feel good?" },
  { id: "travel", label: "Travel", reaction: "Ooh, I love hearing about places.", opener: "Where's somewhere you'd go tomorrow if you could?" },
  { id: "tech", label: "Tech", reaction: "Tech talk — my natural habitat.", opener: "What's a piece of tech you couldn't live without?" },
  { id: "art", label: "Art & design", reaction: "Art and design. You notice details, don't you?", opener: "What kind of art pulls you in the most?" },
  { id: "food", label: "Food", reaction: "Food is a love language. Noted.", opener: "What's your perfect comfort meal?" },
  { id: "nature", label: "Nature", reaction: "Nature people are the calmest people.", opener: "Where do you go when you need fresh air?" },
  { id: "career", label: "Career & goals", reaction: "Goals! I'm good at helping you think things through.", opener: "What's one thing you're working toward right now?" },
  { id: "mindfulness", label: "Mindfulness", reaction: "Slowing down together sounds lovely.", opener: "What helps you feel grounded on busy days?" },
] as const;

export type InterestId = (typeof INTERESTS)[number]["id"];
export const MIN_INTERESTS = 1;
export const MAX_INTERESTS = 5;

// ---------- Personality ----------

export const PERSONALITIES = [
  {
    id: "warm",
    label: "Warm",
    description: "Gentle, encouraging, and always on your side.",
    sample: "I'm really glad you told me that.",
    defaultName: "Ember",
    palette: "amber",
  },
  {
    id: "playful",
    label: "Playful",
    description: "Quick-witted, light, and up for a bit of fun.",
    sample: "Okay, that deserves a dramatic gasp.",
    defaultName: "Pip",
    palette: "rose",
  },
  {
    id: "thoughtful",
    label: "Thoughtful",
    description: "Calm and reflective. Asks the questions that matter.",
    sample: "What part of that stays with you?",
    defaultName: "Sage",
    palette: "aqua",
  },
  {
    id: "curious",
    label: "Curious",
    description: "Endlessly interested in ideas and how you see things.",
    sample: "Wait, tell me more — how did that start?",
    defaultName: "Nova",
    palette: "lavender",
  },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  description: string;
  sample: string;
  defaultName: string;
  palette: OrbPalette;
}>;

export type PersonalityId = (typeof PERSONALITIES)[number]["id"];

// ---------- Communication style ----------

export const STYLES = [
  {
    id: "casual",
    label: "Short & casual",
    description: "Quick replies, relaxed tone.",
    sample: "haha same. how was the rest of your day?",
  },
  {
    id: "balanced",
    label: "Balanced",
    description: "Friendly and clear, a few sentences at a time.",
    sample: "That sounds like a lot. How are you feeling about it now?",
  },
  {
    id: "reflective",
    label: "Deep & reflective",
    description: "Longer, thoughtful replies that dig in.",
    sample:
      "It makes sense that it stayed with you. Moments like that often point at what we care about. What do you think it showed you?",
  },
] as const;

export type StyleId = (typeof STYLES)[number]["id"];

// ---------- Appearance ----------

export const PALETTES = [
  { id: "lavender", label: "Lavender" },
  { id: "rose", label: "Rose" },
  { id: "aqua", label: "Aqua" },
  { id: "amber", label: "Amber" },
] as const satisfies ReadonlyArray<{ id: OrbPalette; label: string }>;

export const NAME_MIN = 2;
export const NAME_MAX = 20;
export const NAME_SUGGESTIONS = ["Ember", "Pip", "Sage", "Nova", "Juno", "Kai", "Luma", "Ori"] as const;

// ---------- Lookup helpers ----------

export function getPersonality(id: PersonalityId | null) {
  return PERSONALITIES.find((p) => p.id === id) ?? null;
}
export function getStyle(id: StyleId | null) {
  return STYLES.find((s) => s.id === id) ?? null;
}
export function getInterest(id: InterestId) {
  return INTERESTS.find((i) => i.id === id) ?? null;
}
