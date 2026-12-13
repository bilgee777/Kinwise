import type { Metadata } from "next";

// Checkout screens are personal and transient: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function CheckoutLayout({ children }: LayoutProps<"/checkout">) {
  return children;
}
