import { CompanionOrb } from "@/components/brand/companion-orb";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { Reveal } from "@/components/ui/reveal";

const features = [
  {
    title: "A personality you choose",
    body: "Start from a preset, then tune warmth, humor, and curiosity until it sounds like someone you'd want to talk to.",
  },
  {
    title: "Your communication style",
    body: "Short and casual or long and reflective. Your companion adapts its tone and message length to match you.",
  },
  {
    title: "Context that carries over",
    body: "Your companion keeps track of what you've shared in a conversation, so you don't have to repeat yourself.",
  },
  {
    title: "There when you are",
    body: "Early morning or 3 a.m., on your phone or laptop. No scheduling, no waiting room.",
  },
] as const;

export function Features() {
  return (
    <Section id="features" aria-labelledby="features-title" className="border-t border-line">
      <Container className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            id="features-title"
            eyebrow="Features"
            title="Built around the way you talk."
            description="SoulSync focuses on a few things and does them carefully: personality, tone, and continuity."
          />
          <div className="mt-10 hidden gap-3 lg:flex" aria-hidden="true">
            <CompanionOrb palette="amber" className="size-14" />
            <CompanionOrb palette="rose" className="size-14 [animation-delay:-2s]" />
            <CompanionOrb palette="aqua" className="size-14 [animation-delay:-4s]" />
            <CompanionOrb palette="lavender" className="size-14 [animation-delay:-1s]" />
          </div>
        </div>

        <ul className="divide-y divide-line border-y border-line">
          {features.map((f, i) => (
            <li key={f.title} className="py-8">
              <Reveal delay={i * 0.05}>
                <h3 className="text-xl font-medium">{f.title}</h3>
                <p className="mt-2 max-w-lg text-muted text-pretty">{f.body}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}
