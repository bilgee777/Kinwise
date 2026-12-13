import Link from "next/link";
import type { ReactNode } from "react";
import { CompanionOrb } from "@/components/brand/companion-orb";
import { Logo } from "@/components/brand/logo";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/layout";

/** Clearly labeled placeholder for routes scheduled in a later milestone. */
export function ComingSoon({
  title,
  milestone,
  children,
  backHref = "/",
  backLabel = "Back to home",
}: {
  title: string;
  milestone: string;
  children?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <main id="main" className="bg-aurora flex min-h-dvh items-center">
      <Container className="flex flex-col items-center py-20 text-center">
        <Logo />
        <CompanionOrb className="mt-12 size-28" />
        <p className="mt-8 rounded-full border border-line px-3 py-1 text-xs text-subtle">In development · {milestone}</p>
        <h1 className="mt-4 font-display text-5xl text-balance">{title}</h1>
        {children ? <div className="mt-4 max-w-md text-muted">{children}</div> : null}
        <Link href={backHref} className={`${buttonClasses({ variant: "secondary", size: "lg" })} mt-8`}>
          {backLabel}
        </Link>
      </Container>
    </main>
  );
}
