"use client";

import { useApp } from "./providers";
import { landingContent } from "@/lib/landing-content";

export default function Loading() {
  const { language } = useApp();
  return <div className="site-loading" role="status" aria-label={landingContent[language].accessibility.loading}><span aria-hidden="true" /></div>;
}
