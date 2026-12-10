import OrbitRhythmGame from "@/components/vocabulary/OrbitRhythmGame";
import { seoMetadata } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-content";

export async function generateMetadata() {
  const metadata = await seoMetadata("/vocabulary/orbit-rhythm", seoCopy.orbitRhythm);
  return { ...metadata, robots: { index: false } };
}

export default function OrbitRhythmPage() {
  return <OrbitRhythmGame />;
}
