export const languages = [
  { code: "ko", name: "한국어", hreflang: "ko-KR", locale: "ko_KR" },
  { code: "en", name: "English", hreflang: "en", locale: "en_US" },
  { code: "id", name: "Bahasa Indonesia", hreflang: "id", locale: "id_ID" },
  { code: "zh", name: "中文（简体）", hreflang: "zh-Hans", locale: "zh_CN" },
  { code: "vi", name: "Tiếng Việt", hreflang: "vi", locale: "vi_VN" },
] as const;
export type Language = typeof languages[number]["code"];

export function isLanguage(value: unknown): value is Language {
  return languages.some(({ code }) => code === value);
}

export function languageTag(language: Language) {
  return language === "zh" ? "zh-Hans" : language;
}

export const seoOrigin = "https://topiq.unigate.kr";

export function localizedPath(path: string, language: Language) {
  return language === "ko" ? path : `/${language}${path === "/" ? "" : path}`;
}

export function unlocalizedPath(path: string) {
  const prefix = path.split(/[/?#]/, 2)[1];
  if (prefix === "ko" || !isLanguage(prefix)) return path;
  const rest = path.slice(prefix.length + 1);
  return rest.startsWith("/") ? rest : "/" + rest;
}

export function alternateUrls(path: string) {
  return Object.fromEntries(languages.map(({ code, hreflang }) => [hreflang, seoOrigin + localizedPath(path, code)]));
}

export function isPasswordConfirmPath(pathname: string) {
  return /^\/password\/confirm\/?$/.test(unlocalizedPath(pathname));
}
