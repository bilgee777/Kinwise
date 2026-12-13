"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import type { PlanId } from "@/config/plans";
import { track } from "@/lib/analytics/track";
import { cn } from "@/lib/utils";

type Outcome = "success" | "decline";

const OUTCOMES: { id: Outcome; label: string; hint: string }[] = [
  { id: "success", label: "Payment succeeds", hint: "Behaves like Stripe's 4242 test card" },
  { id: "decline", label: "Card is declined", hint: "Behaves like Stripe's 0002 decline test card" },
];

/**
 * Stand-in for Stripe's hosted payment page. It deliberately has NO card
 * fields: nobody should type real card details into a demo. Instead the
 * tester picks the outcome, mirroring Stripe's test cards.
 */
export function SimulatedPaymentForm({
  session,
  planId,
  amountLabel,
}: {
  session: string;
  planId: PlanId;
  amountLabel: string;
}) {
  const groupId = useId();
  const [outcome, setOutcome] = useState<Outcome>("success");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/checkout/simulated", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, outcome }),
      });
      const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string; message?: string };

      if (response.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      const reason =
        data.error === "card_declined" ? "card_declined" : data.error === "session_not_found" ? "session_expired" : "server_error";
      track("checkout_failed", { plan_id: planId, reason });
      setError(data.message ?? "Payment failed. No charge was made.");
    } catch {
      track("checkout_failed", { plan_id: planId, reason: "network_error" });
      setError("We couldn't reach the server. No charge was made.");
    }
    setPending(false);
  }

  return (
    <form onSubmit={submit} className="mt-8" aria-describedby={`${groupId}-note`}>
      <fieldset>
        <legend className="text-sm font-medium">Test outcome</legend>
        <div className="mt-3 grid gap-3">
          {OUTCOMES.map((o) => (
            <label
              key={o.id}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors",
                outcome === o.id ? "border-lavender/60 bg-surface-raised" : "border-line hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name={`${groupId}-outcome`}
                value={o.id}
                checked={outcome === o.id}
                onChange={() => setOutcome(o.id)}
                className="mt-1 accent-(--color-violet)"
              />
              <span>
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block text-xs text-subtle">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <p id={`${groupId}-note`} className="mt-4 text-xs text-subtle">
        This page replaces Stripe&apos;s payment form while no Stripe keys are configured. There are no card fields on
        purpose: never enter real card details in a demo.
      </p>

      {error ? (
        <p role="alert" className="mt-4 text-sm text-danger" data-testid="payment-error">
          {error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="mt-6 w-full" disabled={pending} aria-busy={pending} data-testid="simulated-pay">
        {pending ? "Processing…" : `Pay ${amountLabel} (simulated)`}
      </Button>
      <Link
        href={`/checkout/cancel?plan=${planId}`}
        className={cn(buttonClasses({ variant: "ghost" }), "mt-3 w-full")}
        data-testid="simulated-cancel"
      >
        Cancel and go back
      </Link>
    </form>
  );
}
