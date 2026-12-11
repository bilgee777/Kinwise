"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * - LazyMotion + domAnimation loads only the animation features we use
 *   (no layout/drag), shrinking the client bundle. `strict` throws if anyone
 *   imports the heavy `motion.*` components instead of the lightweight `m.*`.
 * - reducedMotion="user" makes every animation respect the OS setting.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
