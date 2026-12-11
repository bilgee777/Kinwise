import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-6xl px-5 sm:px-8", className)} {...props} />;
}

export function Section({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("py-20 sm:py-28", className)} {...props} />;
}

interface SectionHeadingProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  id?: string;
  align?: "left" | "center";
}

export function SectionHeading({ eyebrow, title, description, id, align = "left" }: SectionHeadingProps) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
      <p className="text-sm font-medium tracking-wide text-lavender">{eyebrow}</p>
      <h2 id={id} className="mt-3 font-display text-4xl leading-[1.05] text-balance sm:text-5xl">
        {title}
      </h2>
      {description ? <p className="mt-4 text-lg text-muted text-pretty">{description}</p> : null}
    </div>
  );
}
