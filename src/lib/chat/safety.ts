/**
 * A deterministic safety net for the highest-risk messages.
 *
 * The model is instructed to handle these with care, but a companion app
 * should not depend on a model (or on demo mode's script) for this one case.
 * When a message clearly signals risk of self-harm, the reply is a fixed,
 * reviewed message with real resources. The patterns are deliberately narrow
 * to avoid answering everyday phrases ("this meeting is killing me") with a
 * crisis message.
 */

const CRISIS_PATTERNS: readonly RegExp[] = [
  /\b(kill|hurt|harm|cut)(ing)? myself\b/i,
  /\bsuicid(e|al)\b/i,
  /\bend (it all|my life)\b/i,
  /\b(want|wanna|going) to die\b/i,
  /\bself[- ]?harm/i,
  /\bno reason to (live|go on)\b/i,
  /\bkendimi öldür/i,
  /\bintihar/i,
];

export function signalsCrisis(text: string): boolean {
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}

export function crisisReply(companionName: string): string {
  return [
    `I'm really glad you told me, and I'm taking it seriously. I'm ${companionName}, an AI, so I can't keep you safe the way a person can.`,
    "If you might act on these thoughts or you're in danger, please contact your local emergency number now.",
    "You can also talk to someone at a crisis line, free and confidential: findahelpline.com lists one for your country.",
    "If you can, reach out to someone you trust and let them know how you're feeling. I'm still here to talk while you do.",
  ].join(" ");
}
