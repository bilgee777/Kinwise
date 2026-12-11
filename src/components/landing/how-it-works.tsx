import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { Reveal } from "@/components/ui/reveal";

const steps = [
  {
    title: "Tell us what you're into",
    body: "Pick a few interests so your companion has something real to talk about from the first message.",
  },
  {
    title: "Shape their personality",
    body: "Warm, playful, or thoughtful. Choose how they speak, how direct they are, and how they look.",
  },
  {
    title: "Start talking",
    body: "Meet your companion right away. Upgrade only if you want unlimited conversations.",
  },
] as const;

export function HowItWorks() {
  return (
    <Section id="how-it-works" aria-labelledby="how-title">
      <Container>
        <SectionHeading
          id="how-title"
          eyebrow="How it works"
          title={<>From hello to <em className="text-lavender">yours</em> in about two minutes.</>}
        />
        <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((step, i) => (
            <li key={step.title}>
              <Reveal delay={i * 0.08}>
                <div className="flex items-center gap-4">
                  <span className="font-display text-5xl text-lavender/80" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="h-px flex-1 bg-line" aria-hidden="true" />
                </div>
                <h3 className="mt-5 text-xl font-medium">{step.title}</h3>
                <p className="mt-2 text-muted text-pretty">{step.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>
    </Section>
  );
}
