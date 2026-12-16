import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CreditsAccount from "@/components/credits/CreditsAccount";
import { creditsContent } from "@/lib/credits-content";
import { requestLanguage } from "@/lib/seo";
import "./credits.css";

export async function generateMetadata() {
  const language = await requestLanguage();
  return { title: `${creditsContent[language].title} | TOPIQ` };
}

export default function CreditsPage() {
  return <><SiteHeader /><main id="main-content" className="credits-main" tabIndex={-1}><Suspense><CreditsAccount /></Suspense></main><SiteFooter /></>;
}
