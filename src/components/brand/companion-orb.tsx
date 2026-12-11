import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Original, code-drawn companion avatar.
 * A soft light orb with a simple face — no stock photos or third-party art,
 * so there are no licensing concerns. The palette is chosen per personality
 * in onboarding (Day 2).
 */

export type OrbPalette = "lavender" | "rose" | "aqua" | "amber";

const palettes: Record<OrbPalette, { core: string; mid: string; edge: string }> = {
  lavender: { core: "#f4efff", mid: "#b9a5ff", edge: "#5b3fd9" },
  rose: { core: "#fff1f6", mid: "#ffaecf", edge: "#b23a7a" },
  aqua: { core: "#eefcff", mid: "#8fe3f0", edge: "#2a6fb0" },
  amber: { core: "#fff8ec", mid: "#ffd08a", edge: "#c2602a" },
};

interface CompanionOrbProps {
  palette?: OrbPalette;
  className?: string;
  /** Adds a gentle breathing animation. Disabled automatically for reduced motion. */
  animated?: boolean;
  label?: string;
}

export function CompanionOrb({ palette = "lavender", className, animated = true, label }: CompanionOrbProps) {
  const id = useId();
  const c = palettes[palette];

  return (
    <svg
      viewBox="0 0 120 120"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("size-16", animated && "animate-breathe", className)}
    >
      <defs>
        <radialGradient id={`${id}-body`} cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor={c.core} />
          <stop offset="45%" stopColor={c.mid} />
          <stop offset="100%" stopColor={c.edge} />
        </radialGradient>
        <radialGradient id={`${id}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="60%" stopColor={c.mid} stopOpacity="0.35" />
          <stop offset="100%" stopColor={c.mid} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="58" fill={`url(#${id}-halo)`} />
      <circle cx="60" cy="60" r="40" fill={`url(#${id}-body)`} />
      {/* Face: two calm crescent eyes and a small smile */}
      <g fill="none" stroke={c.edge} strokeWidth="3" strokeLinecap="round" opacity="0.85">
        <path d="M46 57q4-4 8 0" />
        <path d="M66 57q4-4 8 0" />
        <path d="M53 70q7 5 14 0" />
      </g>
      <ellipse cx="46" cy="42" rx="9" ry="5" fill="white" opacity="0.35" transform="rotate(-25 46 42)" />
    </svg>
  );
}
