import type { MetadataRoute } from "next";
import { alternateUrls } from "@/lib/locale-path";

const paths = ["/", "/pbt", "/ibt", "/vocabulary", "/vocabulary/bubble-typing", "/writing", "/plans", "/privacy", "/terms", "/open-source-licenses"];

export default function sitemap(): MetadataRoute.Sitemap {
  return paths.flatMap(path => {
    const languages = alternateUrls(path);
    return Object.values(languages).map(url => ({ url, alternates: { languages } }));
  });
}
