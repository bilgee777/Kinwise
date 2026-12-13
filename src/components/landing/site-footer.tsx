import { PrivacySettingsButton } from "@/components/analytics/privacy-settings-button";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/layout";
import { navLinks, siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-line py-12">
      <Container className="flex flex-col gap-10 md:flex-row md:justify-between">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm text-muted">{siteConfig.tagline}</p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm text-muted">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="hover:text-ink">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
      <Container className="mt-12 border-t border-line pt-6 text-xs leading-relaxed text-subtle">
        <p>{siteConfig.disclaimer}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <span>Built by {siteConfig.author} as a portfolio project.</span>
          <a href="/dashboard" className="underline-offset-4 hover:text-ink hover:underline">
            Growth dashboard (demo data)
          </a>
          <PrivacySettingsButton className="underline-offset-4 hover:text-ink hover:underline" />
        </p>
      </Container>
    </footer>
  );
}
