import { getInterest, INTERESTS, type PersonalityId } from "@/config/onboarding";
import { applyStyle, greetingFor, replyFor } from "@/lib/onboarding/preview-replies";
import type { ChatMessage, CompanionProfile } from "./conversation";

/**
 * Demo mode: scripted, deterministic replies used when no OpenAI key is
 * configured. The UI labels them as such. They follow the companion's
 * personality and communication style, react to a few common intents, and
 * otherwise rotate through follow-up questions, so a demo still feels like
 * the product without pretending to understand everything.
 */

const FOLLOW_UPS: Record<PersonalityId, readonly string[]> = {
  warm: [
    "Thank you for sharing that with me. How are you feeling about it right now?",
    "That sounds like it matters to you. What part of it is on your mind most?",
    "I'm here, no rush. What would make the rest of today a little easier?",
    "I like hearing about this. What happened next?",
  ],
  playful: [
    "Okay, I'm hooked. Plot twist incoming, or is that the whole story?",
    "Noted, filed under 'things that make you you'. What else?",
    "Ha, love that. Rate it out of ten, no pressure.",
    "Wait, rewind. Tell me the best part.",
  ],
  thoughtful: [
    "What do you think that says about what you value?",
    "Interesting. Has it always felt this way, or is it new?",
    "If you look at it from a week from now, what stands out?",
    "What would you tell a friend who said the same thing?",
  ],
  curious: [
    "Ooh, how did that start?",
    "Tell me more. What's the part most people miss about it?",
    "What surprised you most?",
    "And how do you see it now, compared to before?",
  ],
};

const ABOUT_ME: Record<PersonalityId, string> = {
  warm: "I'm an AI companion. Right now I'm running in demo mode, so my replies are scripted, but I'm here to keep you company and listen.",
  playful: "Full honesty: I'm an AI, and in demo mode a scripted one. Still excellent company, if I say so myself.",
  thoughtful: "I'm an AI companion, currently in demo mode with scripted replies. I'm here to help you think things through.",
  curious: "I'm an AI companion! This is demo mode, so my replies are scripted, but my curiosity is real enough.",
};

const THANKS: Record<PersonalityId, string> = {
  warm: "Anytime. I'm glad we talked.",
  playful: "You're welcome! I accept payment in fun facts.",
  thoughtful: "Of course. Thank you for thinking out loud with me.",
  curious: "Happy to! Now I'm curious what you'll do next.",
};

/**
 * An open question the scripts can't answer. Saying so honestly beats a
 * follow-up that ignores the question (and keeps the "labeled demo" promise).
 */
const OPEN_QUESTION: Record<PersonalityId, string> = {
  warm: "That's a lovely question. In demo mode I can't give real answers, but I'd love to know what you'd pick yourself.",
  playful: "Ooh, great question, and sadly demo-me can't answer it for real. Your turn: what's your pick?",
  thoughtful: "A good question. In demo mode I can't answer it properly, so let me turn it around: what's your own instinct?",
  curious: "I wish I could answer that, but demo mode keeps my replies scripted. What would you guess?",
};

type Intent = "greeting" | "how_are_you" | "about" | "what_can_you_do" | "thanks" | "ask_me";

const INTENTS: readonly [Intent, RegExp][] = [
  ["about", /\b(are you (real|human|an? ai|a bot|a robot)|who are you|what are you)\b/i],
  ["how_are_you", /\b(how are you|how're you|how's it going|how are things)\b/i],
  ["what_can_you_do", /\b(what can you do|what do you do|how can you help)\b/i],
  ["ask_me", /\b(ask me (something|anything|a question))\b/i],
  ["thanks", /\b(thanks|thank you|thx|ty)\b/i],
  ["greeting", /^\s*(hi|hello|hey|hiya|yo|good (morning|afternoon|evening)|merhaba|selam)\b/i],
];

function detectIntent(text: string): Intent | null {
  return INTENTS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

function mentionedInterest(text: string, profile: CompanionProfile) {
  const lower = text.toLowerCase();
  // Prefer the visitor's own interests, then any known topic.
  const ordered = [...profile.interests.map((id) => getInterest(id)).filter((i) => i != null), ...INTERESTS];
  return ordered.find((i) => i.label.toLowerCase().split(/ & | /).some((word) => word.length > 3 && lower.includes(word)));
}

export function demoReply(profile: CompanionProfile, messages: readonly ChatMessage[]): string {
  const last = messages[messages.length - 1]?.content ?? "";
  const turn = messages.filter((m) => m.role === "user").length;
  const { personality, style } = profile;

  switch (detectIntent(last)) {
    case "greeting":
      return greetingFor(profile);
    case "how_are_you":
      return replyFor("how_are_you", profile);
    case "what_can_you_do":
      return replyFor("what_can_you_do", profile);
    case "ask_me":
      return replyFor("ask_me", profile);
    case "about":
      return applyStyle(ABOUT_ME[personality], style === "casual" ? "balanced" : style, personality);
    case "thanks":
      return applyStyle(THANKS[personality], style, personality);
    case null:
      break;
  }

  const interest = mentionedInterest(last, profile);
  if (interest) return applyStyle(`${interest.reaction} ${interest.opener}`, style === "casual" ? "balanced" : style, personality);

  if (last.trim().endsWith("?")) return applyStyle(OPEN_QUESTION[personality], style, personality);

  const options = FOLLOW_UPS[personality];
  return applyStyle(options[(turn - 1 + options.length) % options.length], style, personality);
}
