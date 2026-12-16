import { Suspense } from "react";
import type { Metadata } from "next";
import EmailVerificationScreen from "@/components/auth/EmailVerificationScreen";
import { emailContent } from "@/lib/auth/email-content";
import { requestLanguage } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: `${emailContent[await requestLanguage()].title} | TOPIQ`,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default function VerifyEmailPage() {
  return <Suspense fallback={<main className="auth-main">TOPIQ</main>}><EmailVerificationScreen /></Suspense>;
}
