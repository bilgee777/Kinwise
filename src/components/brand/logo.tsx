import { cn } from "@/lib/utils";

/** Original Kinwise mark: two overlapping rings, two lives that share a space. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <circle cx="12" cy="16" r="8.5" fill="none" stroke="var(--color-lavender)" strokeWidth="2.2" />
      <circle cx="20" cy="16" r="8.5" fill="none" stroke="var(--color-glow)" strokeWidth="2.2" opacity="0.9" />
      <path d="M16 9.1a8.5 8.5 0 0 1 0 13.8a8.5 8.5 0 0 1 0-13.8Z" fill="var(--color-violet)" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-2xl leading-none tracking-tight">Kinwise</span>
    </span>
  );
}
