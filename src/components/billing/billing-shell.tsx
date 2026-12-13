import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/layout";
import { cn } from "@/lib/utils";

/** Minimal chrome for pricing and checkout: no navigation to leak attention, one way back. */
export function BillingShell({
  children,
  aside,
  className,
}: {
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className="bg-aurora flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <Container className="flex h-16 items-center justify-between gap-6">
          <Link href="/" aria-label="SoulSync home" className="shrink-0 rounded-md">
            <Logo />
          </Link>
          {aside}
        </Container>
      </header>
      <main id="main" className={cn("flex-1", className)}>
        {children}
      </main>
    </div>
  );
}

/** Says plainly which payment backend is active. Shown on every checkout screen. */
export function ModeNotice({ mode, className }: { mode: "stripe_test" | "simulated"; className?: string }) {
  return (
    <p
      data-testid="checkout-mode"
      data-mode={mode}
      className={cn("inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-subtle", className)}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", mode === "stripe_test" ? "bg-success" : "bg-glow")} />
      {mode === "stripe_test" ? "Stripe test mode · no real charges" : "Simulated checkout · no payment provider connected"}
    </p>
  );
}
