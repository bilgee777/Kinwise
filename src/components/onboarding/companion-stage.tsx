"use client";

import { AnimatePresence, m } from "motion/react";
import { CompanionOrb } from "@/components/brand/companion-orb";
import { getInterest, getPersonality, getStyle, type OnboardingStepId } from "@/config/onboarding";
import type { OnboardingState } from "@/lib/onboarding/state";
import { cn } from "@/lib/utils";

/**
 * The companion "comes alive" while the visitor answers: its color, name,
 * and a reaction bubble update after every choice. This is what turns a
 * form into a first meeting — and it previews the value of finishing.
 */

function reactionFor(step: OnboardingStepId, state: OnboardingState): string {
  const personality = getPersonality(state.personality);
  const name = state.companionName.trim();

  switch (step) {
    case "interests": {
      const latest = state.interests.at(-1);
      return latest ? (getInterest(latest)?.reaction ?? "") : "Hi! I'm still taking shape. What do you love talking about?";
    }
    case "personality":
      return personality ? personality.sample : "Who should I be? Pick the personality that feels right.";
    case "style":
      return getStyle(state.style)?.sample ?? "And how should I talk — quick and casual, or deep and reflective?";
    case "customize":
      return name ? `${name}. I like the sound of that.` : "What should I be called?";
    case "preview":
    case "plan":
      return name ? `It's me, ${name}. Ready when you are.` : "Ready when you are.";
  }
}

interface StageProps {
  step: OnboardingStepId;
  state: OnboardingState;
  variant: "full" | "compact";
}

export function CompanionStage({ step, state, variant }: StageProps) {
  const personality = getPersonality(state.personality);
  const style = getStyle(state.style);
  const palette = state.palette ?? personality?.palette ?? "lavender";
  const name = state.companionName.trim() || "Your companion";
  const reaction = reactionFor(step, state);
  const formed = state.personality !== null;

  if (variant === "compact") {
    return (
      <div className="flex items-center gap-3" aria-hidden="true">
        <m.div key={palette} initial={{ scale: 0.85 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18 }}>
          <CompanionOrb palette={palette} className={cn("size-12 shrink-0 transition-[filter]", !formed && "saturate-50")} />
        </m.div>
        <AnimatePresence mode="wait" initial={false}>
          <m.p
            key={reaction}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="rounded-2xl rounded-tl-md bg-surface-raised/80 px-3.5 py-2 text-sm text-ink"
          >
            {reaction}
          </m.p>
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center" aria-live="polite" aria-atomic="true">
      <m.div
        key={palette}
        initial={{ scale: 0.9, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 16 }}
      >
        <CompanionOrb palette={palette} className={cn("size-44 transition-[filter] duration-500", !formed && "saturate-50")} />
      </m.div>
      <p className="mt-4 font-display text-4xl leading-none">{name}</p>
      <p className="mt-2 h-5 text-sm text-muted">
        {[personality?.label, style?.label].filter(Boolean).join(" · ") || "Taking shape…"}
      </p>
      <div className="mt-6 min-h-24 w-full">
        <AnimatePresence mode="wait" initial={false}>
          <m.p
            key={reaction}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className="mx-auto w-fit max-w-full rounded-2xl rounded-tl-md bg-surface-raised px-4 py-3 text-left text-[15px] leading-snug"
          >
            <span className="sr-only">{name} says: </span>
            {reaction}
          </m.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
