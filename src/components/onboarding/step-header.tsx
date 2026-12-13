import type { ReactNode, Ref } from "react";

interface StepHeaderProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  /** Focused after each step change so keyboard and screen-reader users land on the new content. */
  headingRef?: Ref<HTMLHeadingElement>;
}

export function StepHeader({ eyebrow, title, description, headingRef }: StepHeaderProps) {
  return (
    <header className="mb-8">
      <p className="text-sm font-medium tracking-wide text-lavender">{eyebrow}</p>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-2 font-display text-4xl leading-[1.02] text-balance outline-none sm:text-5xl"
      >
        {title}
      </h1>
      {description ? <p className="mt-3 max-w-xl text-lg text-muted text-pretty">{description}</p> : null}
    </header>
  );
}
