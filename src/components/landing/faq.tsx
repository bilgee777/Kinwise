import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { faqItems } from "@/config/faq";

/**
 * Uses native <details>/<summary>: keyboard and screen-reader accessible
 * out of the box, works without JavaScript, and ships zero client JS.
 */
export function Faq() {
  return (
    <Section id="faq" aria-labelledby="faq-title" className="border-t border-line">
      <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <SectionHeading id="faq-title" eyebrow="FAQ" title="Questions, answered honestly." />
        <div className="divide-y divide-line border-y border-line">
          {faqItems.map((item) => (
            <details key={item.question} className="group py-1 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-medium">
                {item.question}
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-muted transition-transform duration-300 group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="pb-6 pr-12 text-muted text-pretty">{item.answer}</p>
            </details>
          ))}
        </div>
      </Container>
    </Section>
  );
}
