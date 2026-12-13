import { getInterest, type InterestId, type PersonalityId, type StyleId } from "@/config/onboarding";

/**
 * Deterministic, scripted replies for the onboarding preview.
 * The real chat (Day 5) uses OpenAI on the server; the preview is scripted
 * so it is instant, free, and works without an API key. It is labeled as such.
 *
 * Replies are composed as: personality voice × communication style,
 * with the visitor's first interest woven in.
 */

export type PreviewPromptId = "how_are_you" | "ask_me" | "interest" | "what_can_you_do";

export interface PreviewProfile {
  name: string;
  personality: PersonalityId;
  style: StyleId;
  interests: InterestId[];
}

const greetings: Record<PersonalityId, (name: string) => string> = {
  warm: (n) => `Hi, I'm ${n}. I'm really glad you're here. How has your day been treating you?`,
  playful: (n) => `Hey hey! ${n} here, freshly made and very excited. So, what's the plan for us?`,
  thoughtful: (n) => `Hello. I'm ${n}. I'm looking forward to getting to know how you see things.`,
  curious: (n) => `Hi! I'm ${n}, and I already have about a hundred questions. Where should we start?`,
};

const replies: Record<PersonalityId, Record<Exclude<PreviewPromptId, "interest">, string>> = {
  warm: {
    how_are_you: "I'm doing well, especially now that we're talking. But I'd much rather hear about you.",
    ask_me: "What's one small thing that made you smile recently? Even a tiny one counts.",
    what_can_you_do: "I can listen, cheer you on, help you think things through, or just keep you company.",
  },
  playful: {
    how_are_you: "Honestly? Thriving. I was literally just created, so every moment is a highlight.",
    ask_me: "Important question: if your day were a movie genre, what would it be right now?",
    what_can_you_do: "Chat, banter, brainstorm, and make questionable puns. Mostly the puns.",
  },
  thoughtful: {
    how_are_you: "Calm and attentive. I'm curious how you're arriving to this conversation.",
    ask_me: "What's something you've been thinking about more than usual lately?",
    what_can_you_do: "I can help you reflect, untangle ideas, and notice patterns in what matters to you.",
  },
  curious: {
    how_are_you: "Buzzing with curiosity! But wait — I want to know how you are first.",
    ask_me: "What's something you know a lot about that most people don't?",
    what_can_you_do: "Explore ideas with you, ask good questions, and go down interesting rabbit holes together.",
  },
};

const interestLead: Record<PersonalityId, string> = {
  warm: "I'd love that.",
  playful: "Ooh, my favorite topic. Well, it is now.",
  thoughtful: "Let's.",
  curious: "Yes, please!",
};

const reflectiveTail: Record<PersonalityId, string> = {
  warm: "Take your time — there's no rush here.",
  playful: "No wrong answers. Only fun ones.",
  thoughtful: "I find people's answers to that say a lot about what they value.",
  curious: "I'm genuinely interested in how you think about it.",
};

/** Applies the communication style to a reply. */
export function applyStyle(text: string, style: StyleId, personality: PersonalityId): string {
  if (style === "casual") {
    // First sentence only, relaxed casing.
    const first = text.match(/^.+?[.!?](\s|$)/)?.[0]?.trim() ?? text;
    return first.charAt(0).toLowerCase() + first.slice(1);
  }
  if (style === "reflective") return `${text} ${reflectiveTail[personality]}`;
  return text;
}

export function greetingFor(profile: PreviewProfile): string {
  return applyStyle(greetings[profile.personality](profile.name), profile.style === "casual" ? "balanced" : profile.style, profile.personality);
}

export function promptLabel(prompt: PreviewPromptId, profile: PreviewProfile): string {
  switch (prompt) {
    case "how_are_you":
      return "How are you?";
    case "ask_me":
      return "Ask me something";
    case "what_can_you_do":
      return "What can you do?";
    case "interest": {
      const interest = profile.interests[0] ? getInterest(profile.interests[0]) : null;
      return interest ? `Let's talk about ${interest.label.toLowerCase()}` : "Let's talk about anything";
    }
  }
}

export function replyFor(prompt: PreviewPromptId, profile: PreviewProfile): string {
  if (prompt === "interest") {
    const interest = profile.interests[0] ? getInterest(profile.interests[0]) : null;
    const opener = interest?.opener ?? "What's been on your mind lately?";
    return applyStyle(`${interestLead[profile.personality]} ${opener}`, profile.style === "casual" ? "balanced" : profile.style, profile.personality);
  }
  return applyStyle(replies[profile.personality][prompt], profile.style, profile.personality);
}

export const PREVIEW_PROMPTS: readonly PreviewPromptId[] = ["how_are_you", "interest", "ask_me", "what_can_you_do"];
