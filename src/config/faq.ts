export interface FaqItem {
  question: string;
  answer: string;
}

export const faqItems: readonly FaqItem[] = [
  {
    question: "Is SoulSync a real product?",
    answer:
      "SoulSync is a portfolio project built to demonstrate web funnel engineering. It is fully functional as a demo, but payments run in Stripe test mode only and no real charges are ever made.",
  },
  {
    question: "Is my companion a real person?",
    answer:
      "No. Your companion is an AI. It can be warm and attentive, but it is not a human, a therapist, or a substitute for professional support.",
  },
  {
    question: "What happens to my conversations?",
    answer:
      "Conversations are used only to generate your companion's replies. They are never sent to analytics tools, and analytics only record anonymous product events such as \"onboarding step completed\".",
  },
  {
    question: "Can I change my companion's personality later?",
    answer:
      "Yes. You can revisit personality, communication style, and appearance at any time from your companion's settings.",
  },
  {
    question: "Can I cancel a subscription?",
    answer:
      "Yes. Plans can be cancelled at any time and you keep access until the end of the paid period. In this demo, all subscriptions are test-mode only.",
  },
  {
    question: "What if I need real help?",
    answer:
      "If you are in crisis or need support, please contact local emergency services or a qualified professional. SoulSync is not designed for crisis situations.",
  },
] as const;
