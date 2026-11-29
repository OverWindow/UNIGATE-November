import { seoMetadata } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-content";
import { Suspense } from "react";
import VocabularyCatalog, { VocabularyLoading } from "@/components/vocabulary/VocabularyCatalog";
import { bubbleTypingAvailability } from "@/lib/vocabulary/bubble-typing-device";

export const generateMetadata = () => seoMetadata("/vocabulary", seoCopy.vocabulary);

export default async function VocabularyPage() {
  const available = await bubbleTypingAvailability();
  return <Suspense fallback={<VocabularyLoading />}><VocabularyCatalog bubbleTypingAvailable={available} /></Suspense>;
}
