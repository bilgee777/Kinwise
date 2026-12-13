"use client";

import { ONBOARDING_STEPS, STEP_IDS, TOTAL_STEPS, type OnboardingStepId } from "@/config/onboarding";
import { cn } from "@/lib/utils";

interface ProgressNavProps {
  current: OnboardingStepId;
  canOpen: (step: OnboardingStepId) => boolean;
  onJump: (step: OnboardingStepId) => void;
}

/**
 * Segmented progress indicator. Earlier steps are real buttons, so visitors
 * can jump back to edit an answer without pressing Back repeatedly.
 */
export function ProgressNav({ current, canOpen, onJump }: ProgressNavProps) {
  const index = STEP_IDS.indexOf(current);
  const step = ONBOARDING_STEPS[index];

  return (
    <nav aria-label="Onboarding progress" className="w-full">
      <p className="mb-2 flex justify-between text-xs text-muted">
        <span>
          Step {index + 1} of {TOTAL_STEPS}
          <span className="text-subtle"> · {step.label}</span>
        </span>
        <span aria-hidden="true">{Math.round(((index + 1) / TOTAL_STEPS) * 100)}%</span>
      </p>
      <ol className="flex gap-1.5">
        {ONBOARDING_STEPS.map((s, i) => {
          const isCurrent = s.id === current;
          const reachable = i < index && canOpen(s.id);
          const segment = (
            <span
              className={cn(
                "block h-1.5 rounded-full transition-colors duration-500",
                i < index ? "bg-lavender" : isCurrent ? "bg-lavender/60" : "bg-white/10",
              )}
            />
          );
          return (
            <li key={s.id} className="flex-1">
              {reachable ? (
                <button
                  type="button"
                  onClick={() => onJump(s.id)}
                  className="block w-full py-2"
                  aria-label={`Go back to step ${i + 1}: ${s.label}`}
                >
                  {segment}
                </button>
              ) : (
                <span className="block py-2" aria-current={isCurrent ? "step" : undefined}>
                  <span className="sr-only">
                    Step {i + 1}: {s.label}
                    {isCurrent ? " (current)" : ""}
                  </span>
                  {segment}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
