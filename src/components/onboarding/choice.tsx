import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Selectable options built on native inputs.
 * Native radios/checkboxes give us arrow-key navigation within a group,
 * Space to toggle, correct screen-reader roles, and form semantics for free.
 * The input is visually hidden; the label is the visible, clickable card.
 */

type InputProps = Omit<ComponentProps<"input">, "type" | "className" | "children">;

export function ChoiceCard({
  type = "radio",
  children,
  className,
  ...input
}: InputProps & { type?: "radio" | "checkbox"; children: ReactNode; className?: string }) {
  return (
    <label
      className={cn(
        "group relative block cursor-pointer rounded-(--radius-card) border border-line bg-surface/60 p-5 transition-[border-color,background-color,box-shadow] duration-200",
        "hover:border-line-strong hover:bg-surface-raised/70",
        "has-checked:border-lavender/70 has-checked:bg-surface-raised has-checked:shadow-[0_18px_50px_-28px_rgb(139_108_255/0.9)]",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-lavender",
        className,
      )}
    >
      <input type={type} className="peer sr-only" {...input} />
      {children}
      <span
        aria-hidden="true"
        className="absolute top-5 right-5 grid size-5 place-items-center rounded-full border border-line-strong transition-colors peer-checked:border-lavender peer-checked:bg-lavender"
      >
        <svg viewBox="0 0 12 12" className="size-3 text-night opacity-0 transition-opacity group-has-checked:opacity-100" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2.5 6.5l2.2 2.2L9.5 3.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </label>
  );
}

export function ChoiceChip({ children, ...input }: InputProps & { children: ReactNode }) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-strong px-4 py-2.5 text-[15px] transition-colors duration-200",
        "hover:border-lavender/60 hover:bg-white/5",
        "has-checked:border-lavender has-checked:bg-lavender has-checked:text-night",
        "has-disabled:cursor-not-allowed has-disabled:opacity-40 has-disabled:hover:border-line-strong has-disabled:hover:bg-transparent",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-lavender",
      )}
    >
      <input type="checkbox" className="sr-only" {...input} />
      {children}
    </label>
  );
}
