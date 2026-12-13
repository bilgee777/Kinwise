"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { CompanionOrb } from "@/components/brand/companion-orb";
import { getPersonality, getStyle } from "@/config/onboarding";
import type { OnboardingState } from "@/lib/onboarding/state";
import {
  greetingFor,
  PREVIEW_PROMPTS,
  promptLabel,
  replyFor,
  type PreviewProfile,
  type PreviewPromptId,
} from "@/lib/onboarding/preview-replies";
import { cn } from "@/lib/utils";

const TYPING_MS = 900;
const MAX_MESSAGES = 6;

interface Message {
  id: number;
  from: "user" | "companion";
  text: string;
}

export function PreviewChat({ state }: { state: OnboardingState }) {
  const personality = getPersonality(state.personality);
  const style = getStyle(state.style);
  // Valid by the time this step is reachable (enforced by the step guard).
  const profile: PreviewProfile = {
    name: state.companionName.trim(),
    personality: state.personality ?? "warm",
    style: state.style ?? "balanced",
    interests: state.interests,
  };
  const palette = state.palette ?? personality?.palette ?? "lavender";

  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(true);
  const [used, setUsed] = useState<PreviewPromptId[]>([]);
  const nextId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const greeting = greetingFor(profile);

  // The companion speaks first — a small but important "it's alive" moment.
  useEffect(() => {
    timer.current = setTimeout(() => {
      setMessages([{ id: nextId.current++, from: "companion", text: greeting }]);
      setTyping(false);
    }, TYPING_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [greeting]);

  function send(prompt: PreviewPromptId) {
    if (typing) return;
    setUsed((u) => [...u, prompt]);
    setMessages((prev) => [...prev, { id: nextId.current++, from: "user" as const, text: promptLabel(prompt, profile) }].slice(-MAX_MESSAGES));
    setTyping(true);
    timer.current = setTimeout(() => {
      setMessages((prev) => [...prev, { id: nextId.current++, from: "companion" as const, text: replyFor(prompt, profile) }].slice(-MAX_MESSAGES));
      setTyping(false);
    }, TYPING_MS);
  }

  const available = PREVIEW_PROMPTS.filter((p) => !used.includes(p));

  return (
    <div className="rounded-[1.75rem] border border-line bg-surface/80 p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <CompanionOrb palette={palette} className="size-11" />
        <div>
          <p className="font-medium">{profile.name}</p>
          <p className="text-xs text-muted">{[personality?.label, style?.label].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="ml-auto rounded-full border border-line px-2.5 py-1 text-[11px] text-subtle">Scripted preview</span>
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-label={`Conversation with ${profile.name}`}
        className="mt-5 flex min-h-56 flex-col justify-end gap-2.5"
      >
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <m.p
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-snug",
                msg.from === "user"
                  ? "self-end rounded-br-md bg-violet-deep text-white"
                  : "self-start rounded-bl-md bg-surface-raised text-ink",
              )}
            >
              <span className="sr-only">{msg.from === "user" ? "You: " : `${profile.name}: `}</span>
              {msg.text}
            </m.p>
          ))}
          {typing ? (
            <m.div
              key="typing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex w-fit gap-1 self-start rounded-2xl rounded-bl-md bg-surface-raised px-4 py-3.5"
            >
              <span className="sr-only">{profile.name} is typing</span>
              {[0, 1, 2].map((i) => (
                <m.span
                  key={i}
                  className="size-1.5 rounded-full bg-muted"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
                />
              ))}
            </m.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Suggested messages">
        {available.length > 0 ? (
          available.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => send(p)}
              disabled={typing}
              className="rounded-full border border-line-strong px-3.5 py-2 text-left text-sm text-ink transition-colors hover:border-lavender hover:bg-white/5 disabled:opacity-50"
            >
              {promptLabel(p, profile)}
            </button>
          ))
        ) : (
          <p className="text-sm text-muted">Real conversations unlock after setup. Continue when you&apos;re ready.</p>
        )}
      </div>
    </div>
  );
}
