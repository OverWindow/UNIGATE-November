import { Suspense } from "react";
import { authContent } from "@/lib/auth/auth-content";
import { requestLanguage } from "@/lib/seo";
import AuthScreen from "@/components/auth/AuthScreen";

export async function generateMetadata() {
  return { title: `${authContent[await requestLanguage()].login} | TOPIQ` };
}

export default function LoginPage() {
  return <Suspense fallback={<main className="auth-main">TOPIQ</main>}><AuthScreen mode="login" /></Suspense>;
}
