"use client";

import { AnimatePresence, m } from "motion/react";
import { Button } from "@/components/ui/button";
import { setConsent, useConsent } from "@/lib/consent/consent";

/**
 * Asks before any analytics leave the device. Accept and Decline carry equal
 * weight (no pre-ticked boxes, no dark patterns), and the page stays fully
 * usable while it is open — it is a non-modal region, not a dialog.
 *
 * Server-rendered and painted with the page (no entrance animation on first
 * render): on small screens it is often the largest text in view, so making
 * it wait for JavaScript would delay LCP. Returning visitors never see it:
 * `html[data-consent="decided"]` hides it before React loads.
 */
export function ConsentBanner() {
  const consent = useConsent();
  // null = server render / hydration: render it, CSS decides visibility.
  const open = consent === null || consent === "unknown";

  return (
    <AnimatePresence initial={false}>
      {open ? (
        <m.section
          data-consent-banner
          aria-labelledby="consent-title"
          data-testid="consent-banner"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-x-3 bottom-3 z-50 rounded-(--radius-card) border border-line-strong bg-surface-raised/95 p-5 shadow-2xl backdrop-blur sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-w-sm"
        >
          <h2 id="consent-title" className="text-sm font-medium">
            Help improve SoulSync?
          </h2>
          <p className="mt-2 text-sm text-muted">
            With your OK we measure anonymous usage — which steps people finish, which page version works better. Never
            your companion&apos;s name, your answers or your messages. Saying no changes nothing else.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setConsent(false)} data-testid="consent-decline">
              Decline
            </Button>
            <Button variant="secondary" onClick={() => setConsent(true)} data-testid="consent-accept">
              Accept analytics
            </Button>
          </div>
        </m.section>
      ) : null}
    </AnimatePresence>
  );
}
