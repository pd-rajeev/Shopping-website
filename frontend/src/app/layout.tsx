import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import "./management.css";
import { ShopProvider } from "@/components/shop-state";
import { SiteFooter, SiteHeader } from "@/components/site-shell";

export const metadata: Metadata = {
  title: { default: "Soundarya Readymades | Shop the Collections", template: "%s | Soundarya Readymades" },
  description: "Browse the Soundarya Readymades collections and shop by category.",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#fcf9f3" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <ShopProvider>
          <SiteHeader />
          <main id="main" tabIndex={-1}>{children}</main>
          <SiteFooter />
        </ShopProvider>
      </body>
    </html>
  );
}
