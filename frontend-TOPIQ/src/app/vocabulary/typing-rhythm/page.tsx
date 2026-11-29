import TypingRhythmGame from "@/components/vocabulary/TypingRhythmGame";
import { seoMetadata } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-content";

export async function generateMetadata() {
  const metadata = await seoMetadata("/vocabulary/typing-rhythm", seoCopy.typingRhythm);
  return { ...metadata, robots: { index: false } };
}

export default function TypingRhythmPage() {
  return <TypingRhythmGame />;
}
