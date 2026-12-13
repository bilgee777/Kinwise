"use client";

import type { Ref } from "react";
import { CompanionOrb } from "@/components/brand/companion-orb";
import {
  INTERESTS,
  MAX_INTERESTS,
  NAME_MAX,
  NAME_SUGGESTIONS,
  PALETTES,
  PERSONALITIES,
  STYLES,
  getPersonality,
} from "@/config/onboarding";
import { annualSavingsPercent, monthlyEquivalentCents, plans, type PlanId } from "@/config/plans";
import { selectPersonality, toggleInterest, type OnboardingState } from "@/lib/onboarding/state";
import { updateOnboarding } from "@/lib/onboarding/store";
import { validateCompanionName } from "@/lib/onboarding/validation";
import { cn, formatPrice } from "@/lib/utils";
import { ChoiceCard, ChoiceChip } from "./choice";
import { PreviewChat } from "./preview-chat";
import { StepHeader } from "./step-header";

interface StepProps {
  state: OnboardingState;
  headingRef: Ref<HTMLHeadingElement>;
  /** Shown only after the visitor tried to continue, never preemptively. */
  showErrors: boolean;
  errorId: string;
}

// ---------- 1. Interests ----------

export function InterestsStep({ state, headingRef, errorId }: StepProps) {
  const atMax = state.interests.length >= MAX_INTERESTS;
  return (
    <>
      <StepHeader
        headingRef={headingRef}
        eyebrow="Let's get to know you"
        title={<>What do you love <em className="text-lavender">talking about?</em></>}
        description={`Pick up to ${MAX_INTERESTS}. Your companion will bring these up naturally.`}
      />
      <fieldset aria-describedby={`interest-count ${errorId}`}>
        <legend className="sr-only">Interests, choose up to {MAX_INTERESTS}</legend>
        <div className="flex flex-wrap gap-2.5">
          {INTERESTS.map((interest) => {
            const checked = state.interests.includes(interest.id);
            return (
              <ChoiceChip
                key={interest.id}
                name="interests"
                value={interest.id}
                checked={checked}
                disabled={!checked && atMax}
                onChange={() => updateOnboarding((s) => toggleInterest(s, interest.id))}
              >
                {interest.label}
              </ChoiceChip>
            );
          })}
        </div>
        <p id="interest-count" className="mt-5 text-sm text-subtle" aria-live="polite">
          {state.interests.length} of {MAX_INTERESTS} selected{atMax ? " — that's the maximum" : ""}
        </p>
      </fieldset>
    </>
  );
}

// ---------- 2. Personality ----------

export function PersonalityStep({ state, headingRef, errorId }: StepProps) {
  return (
    <>
      <StepHeader
        headingRef={headingRef}
        eyebrow="Personality"
        title={<>Who would you <em className="text-lavender">like to meet?</em></>}
        description="You can fine-tune this anytime later."
      />
      <fieldset aria-describedby={errorId}>
        <legend className="sr-only">Companion personality</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {PERSONALITIES.map((p) => (
            <ChoiceCard
              key={p.id}
              name="personality"
              value={p.id}
              checked={state.personality === p.id}
              onChange={() => updateOnboarding((s) => selectPersonality(s, p.id))}
            >
              <span className="flex items-center gap-3 pr-8">
                <CompanionOrb palette={p.palette} animated={false} className="size-10" />
                <span className="text-lg font-medium">{p.label}</span>
              </span>
              <span className="mt-3 block text-sm text-muted">{p.description}</span>
              <span className="mt-4 block font-display text-xl text-ink/90 italic">“{p.sample}”</span>
            </ChoiceCard>
          ))}
        </div>
      </fieldset>
    </>
  );
}

// ---------- 3. Communication style ----------

export function StyleStep({ state, headingRef, errorId }: StepProps) {
  const name = state.companionName.trim() || "Your companion";
  return (
    <>
      <StepHeader
        headingRef={headingRef}
        eyebrow="Communication style"
        title={<>How should {name} <em className="text-lavender">talk to you?</em></>}
        description="This shapes message length and tone."
      />
      <fieldset aria-describedby={errorId}>
        <legend className="sr-only">Communication style</legend>
        <div className="grid gap-3">
          {STYLES.map((style) => (
            <ChoiceCard
              key={style.id}
              name="style"
              value={style.id}
              checked={state.style === style.id}
              onChange={() => updateOnboarding((s) => ({ ...s, style: style.id }))}
            >
              <span className="block pr-8 text-lg font-medium">{style.label}</span>
              <span className="mt-1 block text-sm text-muted">{style.description}</span>
              <span className="mt-4 block w-fit max-w-md rounded-2xl rounded-tl-md bg-night/60 px-4 py-2.5 text-[15px] leading-snug text-ink/90">
                {style.sample}
              </span>
            </ChoiceCard>
          ))}
        </div>
      </fieldset>
    </>
  );
}

// ---------- 4. Name & look ----------

export function CustomizeStep({ state, headingRef, showErrors, errorId }: StepProps) {
  const nameError = validateCompanionName(state.companionName);
  const showNameError = showErrors && nameError !== null;
  const personality = getPersonality(state.personality);

  return (
    <>
      <StepHeader
        headingRef={headingRef}
        eyebrow="Name & look"
        title={<>Make them <em className="text-lavender">yours.</em></>}
        description={personality ? `We suggested a name that fits a ${personality.label.toLowerCase()} personality. Change anything you like.` : undefined}
      />

      <div className="space-y-10">
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="companion-name" className="text-sm font-medium">
              Companion name
            </label>
            <span className="text-xs text-subtle" aria-hidden="true">
              {state.companionName.trim().length}/{NAME_MAX}
            </span>
          </div>
          <input
            id="companion-name"
            name="companionName"
            type="text"
            autoComplete="off"
            spellCheck={false}
            maxLength={NAME_MAX + 5}
            value={state.companionName}
            onChange={(e) => updateOnboarding((s) => ({ ...s, companionName: e.target.value }))}
            aria-invalid={showNameError}
            aria-describedby={`name-hint ${errorId}`}
            className={cn(
              "mt-2 h-14 w-full rounded-2xl border bg-surface/70 px-5 font-display text-3xl text-ink outline-none transition-colors",
              "placeholder:text-subtle focus:border-lavender",
              showNameError ? "border-danger" : "border-line-strong",
            )}
            placeholder="Name"
          />
          <p id="name-hint" className="mt-2 text-xs text-subtle">
            Saved on this device only. Never shared with analytics.
          </p>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Name suggestions">
            {NAME_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => updateOnboarding((s) => ({ ...s, companionName: suggestion }))}
                aria-pressed={state.companionName === suggestion}
                className="rounded-full border border-line px-3.5 py-1.5 text-sm text-muted transition-colors hover:border-lavender/60 hover:text-ink aria-pressed:border-lavender aria-pressed:text-ink"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Color</legend>
          <div className="mt-3 flex flex-wrap gap-3">
            {PALETTES.map((p) => (
              <label
                key={p.id}
                className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-transparent p-2 transition-colors hover:bg-white/5 has-checked:border-lavender/70 has-checked:bg-surface-raised has-focus-visible:outline-2 has-focus-visible:outline-lavender"
              >
                <input
                  type="radio"
                  name="palette"
                  value={p.id}
                  checked={state.palette === p.id}
                  onChange={() => updateOnboarding((s) => ({ ...s, palette: p.id }))}
                  className="sr-only"
                />
                <CompanionOrb palette={p.id} animated={false} className="size-14" />
                <span className="text-xs text-muted">{p.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </>
  );
}

// ---------- 5. Preview ----------

export function PreviewStep({ state, headingRef }: StepProps) {
  const name = state.companionName.trim();
  return (
    <>
      <StepHeader
        headingRef={headingRef}
        eyebrow="Say hello"
        title={<>Meet <em className="text-lavender">{name}.</em></>}
        description="Try a few messages to get a feel for them."
      />
      <PreviewChat state={state} />
    </>
  );
}

// ---------- 6. Plan (subscription entry point) ----------

export function resolvePlanSelection(state: OnboardingState): { planId: PlanId; preselected: boolean } {
  if (state.selectedPlanId) return { planId: state.selectedPlanId, preselected: false };
  return { planId: state.intendedPlanId ?? "annual", preselected: true };
}

export function PlanStep({ state, headingRef, errorId }: StepProps) {
  const name = state.companionName.trim();
  const { planId } = resolvePlanSelection(state);
  const savings = annualSavingsPercent();

  return (
    <>
      <StepHeader
        headingRef={headingRef}
        eyebrow={`${name} is ready`}
        title={<>How would you like <em className="text-lavender">to continue?</em></>}
        description="Start free, or unlock unlimited conversations. Cancel anytime."
      />
      <fieldset aria-describedby={errorId}>
        <legend className="sr-only">Choose a plan</legend>
        <div className="grid gap-3">
          {plans.map((plan) => {
            const perMonth = monthlyEquivalentCents(plan);
            return (
              <ChoiceCard
                key={plan.id}
                name="plan"
                value={plan.id}
                checked={planId === plan.id}
                onChange={() => updateOnboarding((s) => ({ ...s, selectedPlanId: plan.id }))}
              >
                <span className="flex flex-wrap items-center gap-2 pr-8">
                  <span className="text-lg font-medium">{plan.name}</span>
                  {plan.id === "annual" ? (
                    <span className="rounded-full bg-lavender px-2 py-0.5 text-xs font-medium text-night">Save {savings}%</span>
                  ) : null}
                </span>
                <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-sm text-muted">{plan.description}</span>
                  <span className="text-right">
                    <span className="font-display text-2xl">{plan.priceCents === 0 ? "$0" : formatPrice(perMonth)}</span>
                    <span className="text-sm text-muted">{plan.priceCents === 0 ? "" : " / mo"}</span>
                  </span>
                </span>
                {plan.interval === "year" ? (
                  <span className="mt-1 block text-xs text-subtle">Billed {formatPrice(plan.priceCents)} once a year</span>
                ) : null}
              </ChoiceCard>
            );
          })}
        </div>
      </fieldset>
      <p className="mt-5 text-xs text-subtle">
        Demo pricing. Paid plans use Stripe test mode — no real charges are made.
      </p>
    </>
  );
}
