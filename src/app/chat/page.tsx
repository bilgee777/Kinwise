import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/coming-soon";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

/** Placeholder until the companion chat lands (Day 5). */
export default function ChatPage() {
  return (
    <ComingSoon title="Your companion is saved." milestone="Chat arrives on Day 5" backHref="/onboarding?step=plan" backLabel="Back to plans">
      <p>Real conversations with your companion are a later milestone of this build.</p>
    </ComingSoon>
  );
}
