"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/app/providers";
import { localizedPath } from "@/lib/locale-path";

export default function SettingsLinks({ links }: { links: { path: string; label: string; demo?: boolean }[] }) {
  const { language, user } = useApp();
  return <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
    {links.map(({ path, label, demo }) => user?.isDemo && !demo ? null : (
      <li key={path}>
        <Link href={localizedPath(path, language)}
          className="flex items-center justify-between gap-4 rounded-xl px-5 py-4 font-medium hover:bg-slate-50 hover:text-primary">
          {label}
          <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
        </Link>
      </li>
    ))}
  </ul>;
}
