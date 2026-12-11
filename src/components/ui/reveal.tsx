"use client";

import { m } from "motion/react";
import type { ReactNode } from "react";

/**
 * Fades content up once when it scrolls into view.
 * Not used on above-the-fold hero text: starting the LCP element
 * at opacity 0 would delay Largest Contentful Paint.
 */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </m.div>
  );
}
