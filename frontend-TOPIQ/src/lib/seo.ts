import type { Metadata } from "next";
import { headers } from "next/headers";
import type { Language } from "@/lib/landing-content";
import { alternateUrls, isLanguage, languages, localizedPath, seoOrigin } from "@/lib/locale-path";

export async function requestLanguage(): Promise<Language> {
  const value = (await headers()).get("x-topiq-locale");
  return isLanguage(value) ? value : "ko";
}

export async function seoMetadata(
  path: string,
  copy: Record<Language, { title: string; description: string }>,
): Promise<Metadata> {
  const language = await requestLanguage();
  const { title, description } = copy[language];
  const canonical = localizedPath(path, language);
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: {
        ...alternateUrls(path),
        "x-default": localizedPath(path, "ko"),
      },
    },
    openGraph: { title, description, url: `${seoOrigin}${canonical}`, locale: languages.find(item => item.code === language)?.locale },
  };
}
