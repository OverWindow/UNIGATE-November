import { passwordContent } from "@/lib/auth/password-content";
import { contactContent } from "@/lib/contact-content";
import { paymentHistoryContent } from "@/lib/credits-content";
import { pbtContent } from "@/lib/exam/pbt-content";
import { landingContent } from "@/lib/landing-content";
import { plansContent } from "@/lib/plans-content";
import { requestLanguage } from "@/lib/seo";
import SettingsLinks from "./SettingsLinks";
import { abilityTitle } from "@/app/settings/ability/title";

export async function generateMetadata() {
  const language = await requestLanguage();
  return { title: `${landingContent[language].footer.settings} | TOPIQ` };
}

export default async function SettingsPage() {
  const language = await requestLanguage();
  const links = [
    { path: "/settings/ability", label: abilityTitle[language] },
    { path: "/settings/password", label: passwordContent[language].change },
    { path: "/settings/exam-history", label: pbtContent[language].history, demo: true },
    { path: "/settings/subscription", label: plansContent[language].settingsTitle },
    { path: "/settings/refunds", label: paymentHistoryContent[language].refundTitle },
    { path: "/settings/contact", label: contactContent[language].title, demo: true },
  ];
  return (
    <>
      <h1 id="settings-title" className="section-heading">{landingContent[language].footer.settings}</h1>
      <nav aria-labelledby="settings-title" className="mt-8">
        <SettingsLinks links={links} />
      </nav>
    </>
  );
}
