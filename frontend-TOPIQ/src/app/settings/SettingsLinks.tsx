"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/app/providers";
import { trackEvent } from "@/lib/analytics";
import { localizedPath } from "@/lib/locale-path";

export default function SettingsLinks({ links }: { links: { path: string; label: string; demo?: boolean }[] }) {
  const { language, user, status, isTestEnvironment } = useApp();
  const restricted = isTestEnvironment || status === "loading" || status === "error";
  const visibleLinks = links.filter(({ path, demo }) => {
    if (user?.isDemo) return demo;
    return !restricted || !["/settings/password", "/settings/subscription", "/settings/refunds"].includes(path);
  });
  return <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
    {visibleLinks.map(({ path, label }) => (
      <li key={path}>
        <Link href={localizedPath(path, language)}
          onClick={path === "/settings/ability" ? () => trackEvent("select_content", {
            content_type: "settings", content_id: "my_skills",
            page_location: window.location.origin + localizedPath("/settings", language), page_referrer: "",
          }) : undefined}
          className="flex items-center justify-between gap-4 rounded-xl px-5 py-4 font-medium hover:bg-slate-50 hover:text-primary">
          {label}
          <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
        </Link>
      </li>
    ))}
  </ul>;
}
