import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import NavigationOverlay from "@/components/NavigationOverlay";
import SiteAnalytics from "@/components/SiteAnalytics";
import Providers from "./providers";
import { requestLanguage } from "@/lib/seo";
import { languageTag, seoOrigin } from "@/lib/locale-path";
import { seoCopy } from "@/lib/seo-content";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const language = await requestLanguage();
  return {
    metadataBase: new URL(seoOrigin),
    title: "UNIGATE TOPIQ",
    description: seoCopy.home[language].description,
    other: { "google-adsense-account": "ca-pub-3811121767379800" },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const language = await requestLanguage();
  return (
    <html lang={languageTag(language)} data-scroll-behavior="smooth">
      <body>
        <Providers initialLanguage={language}>
          <Suspense fallback={null}><NavigationOverlay /></Suspense>
          {children}
          <Suspense fallback={null}><SiteAnalytics /></Suspense>
        </Providers>
      </body>
    </html>
  );
}
