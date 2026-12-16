import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { landingContent } from "@/lib/landing-content";
import { localizedPath } from "@/lib/locale-path";
import { requestLanguage } from "@/lib/seo";
import AbilityDashboard from "./AbilityDashboard";
import { abilityTitle } from "./title";
import styles from "./ability.module.css";

export async function generateMetadata() {
  const language = await requestLanguage();
  return { title: `${abilityTitle[language]} | TOPIQ`, robots: { index: false, follow: false } };
}

export default async function AbilityPage({ searchParams }: { searchParams: Promise<{ placement?: string | string[] }> }) {
  const language = await requestLanguage();
  const claim = (await searchParams).placement === "1";
  return <>
    <Link className="text-link mb-4" href={localizedPath("/settings", language)}>
      <ArrowLeft size={16} aria-hidden="true" />{landingContent[language].footer.settings}
    </Link>
    <h1 className={`section-heading ${styles.pageTitle}`}>{abilityTitle[language]}</h1>
    <div className="mt-7"><AbilityDashboard claim={claim} /></div>
  </>;
}
