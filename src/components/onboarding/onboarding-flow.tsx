"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CompanionOrb } from "@/components/brand/companion-orb";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/layout";
import { STEP_IDS, TOTAL_STEPS, type OnboardingStepId } from "@/config/onboarding";
import { plans, type PlanId } from "@/config/plans";
import type { EntryPoint } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { markStepCompleted } from "@/lib/onboarding/state";
import { updateOnboarding, useOnboardingState } from "@/lib/onboarding/store";
import { canOpenStep, firstIncompleteStep, validateStep } from "@/lib/onboarding/validation";
import { CompanionStage } from "./companion-stage";
import { ProgressNav } from "./progress-nav";
import {
  CustomizeStep,
  InterestsStep,
  PersonalityStep,
  PlanStep,
  PreviewStep,
  StyleStep,
  resolvePlanSelection,
} from "./steps";

const STEP_COMPONENTS = {
  interests: InterestsStep,
  personality: PersonalityStep,
  style: StyleStep,
  customize: CustomizeStep,
  preview: PreviewStep,
  plan: PlanStep,
} as const;

const ENTRY_POINTS: readonly EntryPoint[] = ["nav", "hero", "pricing", "final_cta", "mobile_nav", "direct"];
const STARTED_FLAG = "soulsync:onboarding_started";

function parseStep(value: string | null): OnboardingStepId | null {
  return STEP_IDS.find((id) => id === value) ?? null;
}
function parsePlan(value: string | null): PlanId | null {
  return plans.find((p) => p.id === value)?.id ?? null;
}
function stepUrl(step: OnboardingStepId) {
  return `/onboarding?step=${step}`;
}

/** Returns true only the first time it is called in this browser tab session. */
function claimSessionFlag(key: string): boolean {
  try {
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, "1");
    return true;
  } catch {
    return true;
  }
}

const slide = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 32 }),
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: direction * -32 }),
};

export function OnboardingFlow() {
  const state = useOnboardingState();
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorId = useId();

  const hydrated = state !== null;
  const requested = parseStep(searchParams.get("step"));
  // Render the right step immediately, even before the URL is normalized:
  // a missing or locked step falls back to the resume point. The UI never
  // waits on a URL update, so router timing can't leave it stuck.
  const activeStep = state
    ? requested && canOpenStep(requested, state)
      ? requested
      : firstIncompleteStep(state)
    : null;

  // Derived-state pattern: reset per-step UI state when the step changes.
  const [prevStep, setPrevStep] = useState(activeStep);
  const [direction, setDirection] = useState(1);
  const [showErrors, setShowErrors] = useState(false);
  if (activeStep !== prevStep) {
    setPrevStep(activeStep);
    if (prevStep && activeStep) setDirection(STEP_IDS.indexOf(activeStep) >= STEP_IDS.indexOf(prevStep) ? 1 : -1);
    setShowErrors(false);
  }

  const stepEnteredAt = useRef(0);

  // 1) Start: capture attribution once, emit onboarding_started once per session.
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const fromParam = params.get("from");
    const entryPoint = ENTRY_POINTS.find((e) => e === fromParam) ?? "direct";
    const intendedPlan = parsePlan(params.get("plan"));

    let resumed = false;
    updateOnboarding((s) => {
      resumed = s.startedAt !== null;
      return {
        ...s,
        startedAt: s.startedAt ?? Date.now(),
        // A fresh plan click on the landing page overrides an older selection.
        intendedPlanId: intendedPlan ?? s.intendedPlanId,
        selectedPlanId: intendedPlan ? null : s.selectedPlanId,
      };
    });

    if (claimSessionFlag(STARTED_FLAG)) {
      track("onboarding_started", {
        entry_point: entryPoint,
        resumed,
        ...(intendedPlan ? { intended_plan_id: intendedPlan } : {}),
      });
    }
  }, [hydrated]);

  // 2) URL normalization — the ONLY place that calls replaceState.
  //    - no step, or a step that isn't unlocked yet → resume point
  //    - attribution params (?from, ?plan) are dropped so reloads don't re-attribute
  //    One replace per run: two replaceState calls in the same tick can be applied
  //    out of order by the router and leave the URL and searchParams disagreeing.
  //    Re-runs whenever searchParams change, so if a navigation briefly restores
  //    the old URL, it is normalized again.
  const search = searchParams.toString();
  useEffect(() => {
    if (!activeStep) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("step") !== activeStep || params.has("from") || params.has("plan")) {
      window.history.replaceState(null, "", stepUrl(activeStep));
    }
  }, [activeStep, search]);

  // 3) Step views: the denominator for per-step completion and abandonment.
  useEffect(() => {
    if (!activeStep) return;
    stepEnteredAt.current = performance.now();
    track("onboarding_step_viewed", {
      step_id: activeStep,
      step_index: STEP_IDS.indexOf(activeStep),
      total_steps: TOTAL_STEPS,
    });
    if (activeStep === "plan") track("paywall_viewed", { source: "onboarding" });
  }, [activeStep]);

  // Move focus to each new step's heading (not on first load).
  const headingMounted = useRef(false);
  const headingRef = useCallback((el: HTMLHeadingElement | null) => {
    if (!el) return;
    if (headingMounted.current) el.focus({ preventScroll: true });
    headingMounted.current = true;
  }, []);

  const goTo = useCallback((step: OnboardingStepId) => {
    window.history.pushState(null, "", stepUrl(step));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  if (!state || !activeStep) return <OnboardingSkeleton />;

  const index = STEP_IDS.indexOf(activeStep);
  const StepComponent = STEP_COMPONENTS[activeStep];
  const planSelection = resolvePlanSelection(state);
  const error = activeStep === "plan" ? null : validateStep(activeStep, state);
  const name = state.companionName.trim();

  function handleBack() {
    if (!activeStep || index === 0) return;
    const previous = STEP_IDS[index - 1];
    track("onboarding_step_back", { from_step_id: activeStep, to_step_id: previous });
    goTo(previous);
  }

  function handleJump(step: OnboardingStepId) {
    if (!activeStep) return;
    track("onboarding_step_back", { from_step_id: activeStep, to_step_id: step });
    goTo(step);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state || !activeStep) return;

    if (error) {
      setShowErrors(true);
      track("onboarding_validation_failed", { step_id: activeStep });
      return;
    }

    const timeOnStep = Math.round(performance.now() - stepEnteredAt.current);
    track("onboarding_step_completed", {
      step_id: activeStep,
      step_index: index,
      total_steps: TOTAL_STEPS,
      time_on_step_ms: timeOnStep,
      ...(activeStep === "interests" ? { selection_count: state.interests.length } : {}),
    });

    if (activeStep === "preview") {
      // The companion is fully defined: this is the onboarding conversion.
      if (state.completedAt === null && state.personality && state.style && state.palette) {
        track("onboarding_completed", {
          duration_ms: state.startedAt ? Date.now() - state.startedAt : 0,
          total_steps: TOTAL_STEPS,
        });
        track("companion_created", {
          personality: state.personality,
          communication_style: state.style,
          palette: state.palette,
          interest_count: state.interests.length,
        });
      }
      updateOnboarding((s) => ({ ...markStepCompleted(s, "preview"), completedAt: s.completedAt ?? Date.now() }));
      goTo("plan");
      return;
    }

    if (activeStep === "plan") {
      const { planId, preselected } = planSelection;
      updateOnboarding((s) => markStepCompleted({ ...s, selectedPlanId: planId }, "plan"));
      track("plan_selected", { plan_id: planId, source: "onboarding", preselected });
      router.push(planId === "free" ? "/chat" : `/checkout?plan=${planId}`);
      return;
    }

    updateOnboarding((s) => markStepCompleted(s, activeStep));
    goTo(STEP_IDS[index + 1]);
  }

  const continueLabel =
    activeStep === "preview"
      ? "Choose a plan"
      : activeStep === "plan"
        ? planSelection.planId === "free"
          ? `Start free with ${name}`
          : "Continue to checkout"
        : "Continue";

  return (
    <div className="bg-aurora flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <Container className="flex h-16 items-center justify-between gap-6">
          <Link href="/" aria-label="SoulSync home" className="shrink-0 rounded-md">
            <Logo />
          </Link>
          <Link href="/" className="text-sm text-muted transition-colors hover:text-ink">
            Save &amp; exit
          </Link>
        </Container>
      </header>

      <form onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col">
        <main id="main" className="flex-1">
          <Container className="grid gap-10 pt-6 pb-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-16 lg:pt-10">
            <div className="min-w-0">
              <ProgressNav current={activeStep} canOpen={(s) => canOpenStep(s, state)} onJump={handleJump} />

              {activeStep !== "preview" ? (
                <div className="mt-6 lg:hidden">
                  <CompanionStage step={activeStep} state={state} variant="compact" />
                </div>
              ) : null}

              <div className="mt-8 lg:mt-12">
                <AnimatePresence mode="wait" initial={false} custom={direction}>
                  <m.div
                    key={activeStep}
                    custom={direction}
                    variants={slide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    data-testid={`step-${activeStep}`}
                  >
                    <StepComponent state={state} headingRef={headingRef} showErrors={showErrors} errorId={errorId} />
                  </m.div>
                </AnimatePresence>
              </div>
            </div>

            <aside className="hidden lg:block" aria-label="Your companion">
              <div className="sticky top-10 rounded-[1.75rem] border border-line bg-surface/50 p-8">
                <CompanionStage step={activeStep} state={state} variant="full" />
              </div>
            </aside>
          </Container>
        </main>

        <div className="sticky bottom-0 z-10 border-t border-line bg-night/85 backdrop-blur-lg">
          <Container className="flex items-center gap-3 py-3 sm:py-4">
            {index > 0 ? (
              <Button variant="ghost" size="lg" onClick={handleBack}>
                <span aria-hidden="true">←</span>
                {/* Icon-only on narrow screens so long CTA labels fit; name stays "Back" for assistive tech. */}
                <span className="sr-only sm:not-sr-only">Back</span>
              </Button>
            ) : null}
            <p
              id={errorId}
              role="alert"
              data-testid="onboarding-error"
              className="min-w-0 flex-1 text-sm text-danger empty:hidden"
            >
              {showErrors && error ? error : ""}
            </p>
            <Button type="submit" size="lg" className="ml-auto" data-testid="onboarding-continue">
              {continueLabel}
              <span aria-hidden="true">→</span>
            </Button>
          </Container>
        </div>
      </form>
    </div>
  );
}

export function OnboardingSkeleton() {
  return (
    <div className="bg-aurora flex min-h-dvh flex-col items-center justify-center gap-6" aria-busy="true">
      <CompanionOrb className="size-24 saturate-50" />
      <p className="text-sm text-muted">Getting things ready…</p>
    </div>
  );
}
