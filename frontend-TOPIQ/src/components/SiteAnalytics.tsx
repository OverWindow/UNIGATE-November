"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useApp } from "@/app/providers";
import { GA_MEASUREMENT_ID, GA_READY_EVENT } from "@/lib/analytics";
import { isPasswordConfirmPath } from "@/lib/locale-path";

export default function SiteAnalytics() {
  const pathname = usePathname();
  const { status, user } = useApp();
  if (!pathname || isPasswordConfirmPath(pathname) || status === "loading" || status === "error" || user?.isDemo) return null;
  return <>
    <Script src={`https://www.googletagmanager.com/gtm.js?id=${GA_MEASUREMENT_ID}`} strategy="afterInteractive" />
    <Script id="google-analytics-init" strategy="afterInteractive">
      {`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        window.dispatchEvent(new Event('${GA_READY_EVENT}'));
      `}
    </Script>
  </>;
}
