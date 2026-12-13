"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { PlanId } from "@/config/plans";
import type { CheckoutFailureReason, CheckoutMode } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";

interface CheckoutResponse {
  url?: string;
  mode?: CheckoutMode;
  error?: string;
  message?: string;
}

function failureReason(status: number): CheckoutFailureReason {
  if (status === 503) return "unavailable";
  return "server_error";
}

/**
 * Starts checkout on the server, then hands the browser to Stripe (or to the
 * simulated payment page). Stays usable after an error so the user can retry.
 */
export function CheckoutButton({ planId, label }: { planId: PlanId; label: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  async function start() {
    setPending(true);
    setError(null);
    setUnavailable(false);
    let response: Response;
    try {
      response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
    } catch {
      track("checkout_failed", { plan_id: planId, reason: "network_error" });
      setError("We couldn't reach the server. Check your connection and try again.");
      setPending(false);
      return;
    }

    const data = (await response.json().catch(() => ({}))) as CheckoutResponse;
    if (!response.ok || !data.url || !data.mode) {
      const reason = failureReason(response.status);
      track("checkout_failed", { plan_id: planId, reason });
      // A configuration problem won't fix itself on retry: say so, and keep
      // the visitor in the funnel with the free tier instead of a dead end.
      setUnavailable(reason === "unavailable");
      setError(
        reason === "unavailable"
          ? "Payments are temporarily unavailable on this deployment."
          : (data.message ?? "We couldn't start checkout. Please try again."),
      );
      setPending(false);
      return;
    }

    track("checkout_started", { plan_id: planId, mode: data.mode });
    // Keep the button disabled while the browser navigates away.
    window.location.assign(data.url);
  }

  return (
    <div>
      <Button size="lg" className="w-full" onClick={start} disabled={pending} aria-busy={pending} data-testid="checkout-submit">
        {pending ? "Opening secure checkout…" : label}
        {pending ? null : <span aria-hidden="true">→</span>}
      </Button>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger" data-testid="checkout-error">
          {error}
          {unavailable ? (
            <>
              {" "}
              <Link href="/chat" className="font-medium underline underline-offset-2" data-testid="checkout-free-fallback">
                Continue with the free plan
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
