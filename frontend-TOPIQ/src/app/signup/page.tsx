import { Suspense } from "react";
import { authContent } from "@/lib/auth/auth-content";
import { requestLanguage } from "@/lib/seo";
import AuthScreen from "@/components/auth/AuthScreen";

export async function generateMetadata() {
  return { title: `${authContent[await requestLanguage()].signup} | TOPIQ` };
}

export default function SignupPage() {
  return <Suspense fallback={<main className="auth-main">TOPIQ</main>}><AuthScreen mode="signup" /></Suspense>;
}
