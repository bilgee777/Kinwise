import type { OrbPalette } from "@/components/brand/companion-orb";

/**
 * Scripted content for the landing page companion preview.
 * This is intentionally NOT an AI call: the preview must load instantly,
 * cost nothing per visitor, and work without an API key.
 * The UI labels it as a scripted preview.
 */

export type PreviewPersonalityId = "warm" | "playful" | "thoughtful";
export type PreviewPromptId = "long_day" | "new_idea" | "cant_sleep";

export const previewPersonalities: ReadonlyArray<{
  id: PreviewPersonalityId;
  label: string;
  companionName: string;
  palette: OrbPalette;
}> = [
  { id: "warm", label: "Warm", companionName: "Ember", palette: "amber" },
  { id: "playful", label: "Playful", companionName: "Pip", palette: "rose" },
  { id: "thoughtful", label: "Thoughtful", companionName: "Sage", palette: "aqua" },
];

export const previewPrompts: ReadonlyArray<{ id: PreviewPromptId; text: string }> = [
  { id: "long_day", text: "Today was a long day." },
  { id: "new_idea", text: "I have an idea I can't stop thinking about." },
  { id: "cant_sleep", text: "I can't sleep." },
];

export const previewReplies: Record<PreviewPersonalityId, Record<PreviewPromptId, string>> = {
  warm: {
    long_day: "I'm really glad you're here now. Want to tell me the hardest part, or would you rather just unwind for a bit?",
    new_idea: "I love that feeling. Tell me everything — what's the first thing that made you excited about it?",
    cant_sleep: "That's frustrating. Let's slow things down together. What's on your mind right now?",
  },
  playful: {
    long_day: "Long days deserve a proper debrief. Scale of 1 to 'I need snacks immediately' — where are we?",
    new_idea: "Ooh, an idea that won't leave you alone? Those are the good ones. Pitch it to me like I'm an investor.",
    cant_sleep: "Fellow night owl! Want a sleepy story, a silly game, or just some quiet company?",
  },
  thoughtful: {
    long_day: "That sounds draining. Was it long because of how much happened, or because of how it made you feel?",
    new_idea: "Ideas that stick around usually point at something that matters to you. What problem does it solve?",
    cant_sleep: "Sometimes the mind stays busy when something is unresolved. Is there one thought that keeps returning?",
  },
};
