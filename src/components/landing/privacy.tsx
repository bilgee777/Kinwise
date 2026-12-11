import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { Reveal } from "@/components/ui/reveal";

const commitments = [
  {
    title: "Conversations stay out of analytics",
    body: "We measure product events like \"step completed\". Message content and your answers are never sent to analytics tools.",
  },
  {
    title: "Anonymous by default",
    body: "Trying SoulSync needs no account and no email. Analytics use a random session ID and only run with your consent.",
  },
  {
    title: "Honest about what it is",
    body: "Your companion is an AI. It will never pretend to be human, and it is not a replacement for professional care.",
  },
  {
    title: "No real payments in this demo",
    body: "Checkout runs in Stripe test mode. No card is ever charged.",
  },
] as const;

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 text-lavender" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
      <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Privacy() {
  return (
    <Section id="privacy" aria-labelledby="privacy-title" className="border-t border-line bg-surface/40">
      <Container>
        <SectionHeading
          id="privacy-title"
          eyebrow="Trust & privacy"
          title="Private conversations should stay private."
          description="Plain commitments, not fine print."
        />
        <dl className="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2">
          {commitments.map((c, i) => (
            <Reveal key={c.title} delay={i * 0.05}>
              <dt className="flex items-center gap-3 text-lg font-medium">
                <ShieldIcon />
                {c.title}
              </dt>
              <dd className="mt-2 pl-8 text-muted text-pretty">{c.body}</dd>
            </Reveal>
          ))}
        </dl>
      </Container>
    </Section>
  );
}
