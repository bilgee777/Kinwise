"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CompanionOrb } from "@/components/brand/companion-orb";
import { LogoMark } from "@/components/brand/logo";
import { buttonClasses } from "@/components/ui/button";
import { getPersonality, getStyle } from "@/config/onboarding";
import type { ChatFailureReason, ChatMode } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { CHAT_LIMITS, contextWindow, type CompanionProfile } from "@/lib/chat/conversation";
import { appendMessages, clearChat, newMessageId, useStoredChat, type StoredMessage } from "@/lib/chat/store";
import { greetingFor, PREVIEW_PROMPTS, promptLabel } from "@/lib/onboarding/preview-replies";
import { useOnboardingState } from "@/lib/onboarding/store";
import type { OnboardingState } from "@/lib/onboarding/state";
import { validateCompanionName } from "@/lib/onboarding/validation";
import { cn } from "@/lib/utils";

type Failure = { reason: ChatFailureReason; message: string; retryable: boolean };

function profileFrom(state: OnboardingState): CompanionProfile | null {
  if (!state.personality || !state.style || validateCompanionName(state.companionName) !== null) return null;
  return { name: state.companionName.trim(), personality: state.personality, style: state.style, interests: state.interests };
}

export function ChatApp({ mode }: { mode: ChatMode }) {
  const state = useOnboardingState();
  const profile = state ? profileFrom(state) : null;

  const viewed = useRef(false);
  useEffect(() => {
    if (state === null || viewed.current) return;
    viewed.current = true;
    track("chat_viewed", { mode, has_companion: profile !== null });
  }, [state, profile, mode]);

  if (state === null) return <div className="min-h-dvh" aria-busy="true" />;
  if (!profile) return <NoCompanion />;
  return <Conversation profile={profile} palette={state.palette ?? getPersonality(profile.personality)?.palette ?? "lavender"} mode={mode} />;
}

function NoCompanion() {
  return (
    <main id="main" className="bg-aurora flex min-h-dvh flex-col items-center justify-center px-6 text-center" data-testid="chat-empty">
      <CompanionOrb className="size-24" />
      <h1 className="mt-8 font-display text-4xl text-balance sm:text-5xl">Meet your companion first</h1>
      <p className="mt-4 max-w-md text-muted">
        Pick a personality, a way of talking and a name. It takes about two minutes, and your answers stay in this browser.
      </p>
      <Link href="/onboarding" className={cn(buttonClasses({ size: "lg" }), "mt-8")}>
        Create my companion
      </Link>
    </main>
  );
}

function Conversation({ profile, palette, mode }: { profile: CompanionProfile; palette: NonNullable<OnboardingState["palette"]>; mode: ChatMode }) {
  const companionKey = `${profile.name}|${profile.personality}|${profile.style}`;
  const stored = useStoredChat();
  const history = stored && stored.companionKey === companionKey ? stored.messages : [];

  // The companion speaks first. The greeting is saved with the first message.
  const greeting: StoredMessage = { id: "greeting", role: "assistant", content: greetingFor(profile), at: 0 };
  const messages = history.length > 0 ? history : [greeting];

  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const busy = pending !== null;

  const personality = getPersonality(profile.personality);
  const style = getStyle(profile.style);
  const userTurns = messages.filter((m) => m.role === "user").length;

  // Keep the newest message in view, unless the visitor scrolled up to read.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending, failure]);

  useEffect(() => () => abort.current?.abort(), []);

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  async function requestReply(conversation: StoredMessage[], turnIndex: number) {
    const controller = new AbortController();
    abort.current = controller;
    setFailure(null);
    setPending("");
    const started = performance.now();
    let text = "";

    const fail = (reason: ChatFailureReason, message: string, retryable = true) => {
      setFailure({ reason, message, retryable });
      track("chat_reply_failed", { mode, reason });
    };

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companion: profile, messages: contextWindow(conversation) }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { message?: string } | null;
        const reason: ChatFailureReason =
          response.status === 429 ? "rate_limited" : response.status === 400 || response.status === 413 ? "invalid" : "upstream_error";
        fail(reason, data?.message ?? "Your companion couldn't reply just now.", reason !== "invalid");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        setPending(text);
      }
      text += decoder.decode();
      const reply = text.trim();
      if (!reply) {
        fail("upstream_error", "Your companion couldn't reply just now.");
        return;
      }
      appendMessages(companionKey, [{ id: newMessageId(), role: "assistant", content: reply, at: Date.now() }]);
      track("chat_reply_received", { mode, turn_index: turnIndex, latency_ms: Math.round(performance.now() - started) });
    } catch (error) {
      const aborted = controller.signal.aborted;
      // Keep whatever arrived: a stopped or cut-off reply is still part of the conversation.
      if (text.trim()) appendMessages(companionKey, [{ id: newMessageId(), role: "assistant", content: text.trim(), at: Date.now() }]);
      if (!aborted) fail("network_error", text.trim() ? "The reply was cut off." : "Couldn't reach your companion. Check your connection.");
      void error;
    } finally {
      if (abort.current === controller) abort.current = null;
      setPending(null);
    }
  }

  function send(raw: string, suggested = false) {
    const content = raw.trim().slice(0, CHAT_LIMITS.userMessageChars);
    if (!content || busy) return;
    const userMessage: StoredMessage = { id: newMessageId(), role: "user", content, at: Date.now() };
    const added = history.length > 0 ? [userMessage] : [{ ...greeting, id: newMessageId(), at: Date.now() }, userMessage];
    appendMessages(companionKey, added);
    setDraft("");
    stickToBottom.current = true;
    const turnIndex = userTurns + 1;
    track("chat_message_sent", { mode, turn_index: turnIndex, suggested });
    void requestReply([...history, ...added], turnIndex);
  }

  function retry() {
    if (busy || messages[messages.length - 1]?.role !== "user") return;
    void requestReply(messages, userTurns);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send(draft);
    textarea.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(draft);
    }
  }

  function onClear() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    abort.current?.abort();
    clearChat();
    setFailure(null);
    setConfirmClear(false);
  }

  const last = messages[messages.length - 1];
  const canRetry = failure?.retryable && !busy && last?.role === "user";
  const remaining = CHAT_LIMITS.userMessageChars - draft.length;

  return (
    <main id="main" className="flex h-dvh flex-col bg-night">
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="SoulSync home" className="shrink-0 rounded-full p-1">
            <LogoMark />
          </Link>
          <CompanionOrb palette={palette} className="size-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate font-medium" data-testid="chat-companion-name">
              {profile.name}
            </h1>
            <p className="truncate text-xs text-muted">{[personality?.label, style?.label].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <span
              data-testid="chat-mode"
              data-mode={mode}
              title={mode === "demo" ? "No AI model is configured. Replies are scripted." : "Replies are generated by an OpenAI model."}
              className="hidden rounded-full border border-line px-2.5 py-1 text-[11px] text-subtle sm:inline"
            >
              {mode === "demo" ? "Demo mode · scripted replies" : "AI replies"}
            </span>
            <button
              type="button"
              onClick={onClear}
              disabled={history.length === 0}
              data-testid="chat-clear"
              className="rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:bg-white/5 hover:text-ink disabled:opacity-40"
            >
              {confirmClear ? "Clear for good?" : "Clear"}
            </button>
            <Link
              href="/onboarding?step=personality"
              className="rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:bg-white/5 hover:text-ink"
            >
              Edit
            </Link>
          </div>
        </div>
        {mode === "demo" ? (
          <p className="border-t border-line bg-surface/60 px-4 py-1.5 text-center text-xs text-muted sm:hidden">
            Demo mode: replies are scripted, not AI.
          </p>
        ) : null}
      </header>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 overflow-y-auto"
      >
        <div
          role="log"
          aria-label={`Conversation with ${profile.name}`}
          className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-6 sm:px-6"
          data-testid="chat-log"
        >
          {messages.map((msg) => (
            <Bubble key={msg.id} role={msg.role} name={profile.name}>
              {msg.content}
            </Bubble>
          ))}
          {pending !== null ? (
            pending === "" ? (
              <div className="flex w-fit gap-1 self-start rounded-2xl rounded-bl-md bg-surface-raised px-4 py-3.5" data-testid="chat-typing">
                <span className="sr-only">{profile.name} is typing</span>
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-1.5 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />
                ))}
              </div>
            ) : (
              <Bubble role="assistant" name={profile.name} streaming>
                {pending}
              </Bubble>
            )
          ) : null}
          {failure ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 self-start text-sm text-danger" data-testid="chat-error">
              <span>{failure.message}</span>
              {canRetry ? (
                <button type="button" onClick={retry} className="rounded-full border border-line-strong px-3 py-1 text-ink hover:bg-white/5">
                  Try again
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="border-t border-line bg-night">
        <div className="mx-auto w-full max-w-3xl px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {history.length === 0 && !busy ? (
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [contain:paint]" role="group" aria-label="Suggested messages">
              {PREVIEW_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => send(promptLabel(p, profile), true)}
                  className="shrink-0 rounded-full border border-line-strong px-3.5 py-2 text-sm text-ink transition-colors hover:border-lavender hover:bg-white/5"
                >
                  {promptLabel(p, profile)}
                </button>
              ))}
            </div>
          ) : null}
          <form onSubmit={onSubmit} className="flex items-end gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Message {profile.name}
            </label>
            <textarea
              id="chat-input"
              ref={textarea}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              maxLength={CHAT_LIMITS.userMessageChars}
              placeholder={`Message ${profile.name}…`}
              aria-describedby="chat-hint"
              data-testid="chat-input"
              className="field-sizing-content max-h-40 min-h-12 flex-1 resize-none rounded-3xl border border-line-strong bg-surface px-4 py-3 text-[15px] leading-snug text-ink placeholder:text-subtle focus:border-lavender focus:outline-none"
            />
            {busy ? (
              <button
                type="button"
                onClick={() => abort.current?.abort()}
                className={cn(buttonClasses({ variant: "secondary" }), "h-12 shrink-0")}
                data-testid="chat-stop"
              >
                Stop
              </button>
            ) : (
              <button type="submit" disabled={!draft.trim()} className={cn(buttonClasses(), "h-12 shrink-0")} data-testid="chat-send">
                Send
              </button>
            )}
          </form>
          <p id="chat-hint" className="mt-2 flex justify-between gap-4 text-[11px] text-subtle">
            <span>
              {profile.name} is an AI and can be wrong. Not a substitute for professional help. This conversation stays in this browser.
            </span>
            {remaining < 150 ? <span aria-live="polite">{remaining} left</span> : null}
          </p>
        </div>
      </div>
    </main>
  );
}

function Bubble({ role, name, streaming, children }: { role: "user" | "assistant"; name: string; streaming?: boolean; children: string }) {
  return (
    <p
      aria-busy={streaming || undefined}
      data-role={role}
      className={cn(
        "max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words",
        role === "user" ? "self-end rounded-br-md bg-violet-deep text-white" : "self-start rounded-bl-md bg-surface-raised text-ink",
      )}
    >
      <span className="sr-only">{role === "user" ? "You: " : `${name}: `}</span>
      {children}
    </p>
  );
}
