import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AnalyticsBootstrap } from "@/components/analytics/analytics-bootstrap";
import { ConsentBanner } from "@/components/analytics/consent-banner";
import { MotionProvider } from "@/components/ui/motion-provider";
import { siteConfig } from "@/config/site";
import { CONSENT_PRE_PAINT_SCRIPT } from "@/lib/consent/constants";
import "./globals.css";

// Fonts are self-hosted (no build-time request to Google Fonts) and
// exposed as CSS variables consumed by the Tailwind theme in globals.css.
const geist = localFont({
  src: "./fonts/Geist-Variable.woff2",
  variable: "--font-geist",
  weight: "100 900",
  display: "swap",
});

const instrumentSerif = localFont({
  src: [
    { path: "./fonts/InstrumentSerif-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/InstrumentSerif-Italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-instrument",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.fullName} — ${siteConfig.tagline}`,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.fullName,
  authors: [{ name: siteConfig.author }],
  openGraph: {
    type: "website",
    siteName: siteConfig.fullName,
    title: siteConfig.fullName,
    description: siteConfig.description,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: siteConfig.fullName, description: siteConfig.description },
};

export const viewport: Viewport = {
  themeColor: "#07071a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the pre-paint consent script may add data-consent to <html>.
    <html lang="en" className={`${geist.variable} ${instrumentSerif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: CONSENT_PRE_PAINT_SCRIPT }} />
      </head>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only z-100 rounded-full bg-lavender px-4 py-2 text-night focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <AnalyticsBootstrap />
        <MotionProvider>
          {children}
          <ConsentBanner />
        </MotionProvider>
      </body>
    </html>
  );
}
