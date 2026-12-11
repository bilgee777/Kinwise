"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { CompanionOrb } from "@/components/brand/companion-orb";
import {
  previewPersonalities,
  previewPrompts,
  previewReplies,
  type PreviewPersonalityId,
  type PreviewPromptId,
} from "@/config/preview-script";
import { cn } from "@/lib/utils";

const TYPING_DELAY_MS = 1100;

interface Message {
  id: number;
  from: "user" | "companion";
  text: string;
}

/**
 * Interactive, scripted companion preview for the hero.
 * Lets visitors feel the product (pick a personality, send a message)
 * before committing to onboarding — a classic "aha moment first" funnel pattern.
 */
export function CompanionPreview() {
  const [personalityId, setPersonalityId] = useState<PreviewPersonalityId>("warm");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(0);

  const personality = previewPersonalities.find((p) => p.id === personalityId) ?? previewPersonalities[0];

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function send(promptId: PreviewPromptId) {
    if (isTyping) return;
    const prompt = previewPrompts.find((p) => p.id === promptId);
    if (!prompt) return;

    setMessages([{ id: nextId.current++, from: "user", text: prompt.text }]);
    setIsTyping(true);
    timer.current = setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        { id: nextId.current++, from: "companion", text: previewReplies[personalityId][promptId] },
      ]);
      setIsTyping(false);
    }, TYPING_DELAY_MS);
  }

  function changePersonality(id: PreviewPersonalityId) {
    if (timer.current) clearTimeout(timer.current);
    setIsTyping(false);
    setMessages([]);
    setPersonalityId(id);
  }

  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="rounded-[1.75rem] border border-line bg-surface/80 p-5 shadow-[0_30px_80px_-30px_rgb(91_63_217/0.6)] backdrop-blur sm:p-6">
        {/* Companion header */}
        <div className="flex items-center gap-3">
          <CompanionOrb palette={personality.palette} className="size-12" />
          <div>
            <p className="font-medium">{personality.companionName}</p>
            <p className="text-xs text-muted">{personality.label} personality</p>
          </div>
          <span className="ml-auto rounded-full border border-line px-2.5 py-1 text-[11px] text-subtle">
            Scripted preview
          </span>
        </div>

        {/* Personality switch */}
        <fieldset className="mt-5">
          <legend className="sr-only">Choose a personality</legend>
          <div className="grid grid-cols-3 gap-1 rounded-full border border-line p-1">
            {previewPersonalities.map((p) => (
              <label
                key={p.id}
                className={cn(
                  "relative cursor-pointer rounded-full py-1.5 text-center text-sm transition-colors",
                  "has-focus-visible:outline-2 has-focus-visible:outline-lavender",
                  p.id === personalityId ? "bg-lavender text-night" : "text-muted hover:text-ink",
                )}
              >
                <input
                  type="radio"
                  name="preview-personality"
                  value={p.id}
                  checked={p.id === personalityId}
                  onChange={() => changePersonality(p.id)}
                  className="sr-only"
                />
                {p.label}
              </label>
            ))}
          </div>
        </fieldset>

        {/* Conversation */}
        <div
          role="log"
          aria-live="polite"
          aria-label={`Conversation with ${personality.companionName}`}
          className="mt-5 flex min-h-44 flex-col justify-end gap-2.5"
        >
          {messages.length === 0 && !isTyping ? (
            <p className="py-6 text-center text-sm text-subtle">Pick a message below to say hi.</p>
          ) : null}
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
                <span className="sr-only">{msg.from === "user" ? "You: " : `${personality.companionName}: `}</span>
                {msg.text}
              </m.p>
            ))}
            {isTyping ? (
              <m.div
                key="typing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex w-fit gap-1 self-start rounded-2xl rounded-bl-md bg-surface-raised px-4 py-3.5"
              >
                <span className="sr-only">{personality.companionName} is typing</span>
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

        {/* Prompt chips */}
        <div className="mt-5 flex flex-wrap gap-2" aria-label="Suggested messages">
          {previewPrompts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => send(p.id)}
              disabled={isTyping}
              className="rounded-full border border-line-strong px-3.5 py-2 text-left text-sm text-ink transition-colors hover:border-lavender hover:bg-white/5 disabled:opacity-50"
            >
              {p.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
