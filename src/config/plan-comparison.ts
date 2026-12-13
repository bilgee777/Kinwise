import type { PlanId } from "./plans";

/**
 * Feature comparison for the /pricing page. Values describe this demo
 * product's plans; keep them consistent with `features` in plans.ts.
 * `true` / `false` render as a check / dash with screen-reader text.
 */
export type ComparisonValue = string | boolean;

export interface ComparisonRow {
  feature: string;
  values: Record<PlanId, ComparisonValue>;
}

export const comparisonRows: readonly ComparisonRow[] = [
  { feature: "Messages", values: { free: "30 per day", monthly: "Unlimited", annual: "Unlimited" } },
  { feature: "Companions", values: { free: "1", monthly: "1", annual: "2" } },
  { feature: "Personalities and styles", values: { free: "Core presets", monthly: "All", annual: "All" } },
  { feature: "Conversation memory", values: { free: "Standard", monthly: "Longer", annual: "Longer" } },
  { feature: "Priority response speed", values: { free: false, monthly: true, annual: true } },
  { feature: "Early access to new features", values: { free: false, monthly: false, annual: true } },
  { feature: "Cancel any time", values: { free: true, monthly: true, annual: true } },
];

export const billingFaq: readonly { question: string; answer: string }[] = [
  {
    question: "Will I be charged?",
    answer:
      "No. SoulSync is a portfolio project: checkout runs in Stripe test mode, or in a clearly labeled simulation when no Stripe keys are configured. No real card is ever charged.",
  },
  {
    question: "Can I switch between monthly and annual?",
    answer: "Yes. You can pick either plan at checkout, and the order summary shows exactly what you would pay.",
  },
  {
    question: "What happens if I cancel checkout?",
    answer: "Nothing is charged and your companion stays saved. You can come back to the plans whenever you like.",
  },
  {
    question: "Where is my payment information stored?",
    answer:
      "Never on SoulSync's servers. Card details are entered only on Stripe's hosted page; this app stores the plan, the subscription status and Stripe's reference IDs.",
  },
];
