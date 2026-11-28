import BubbleTypingGame from "@/components/vocabulary/BubbleTypingGame";
import { seoMetadata } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-content";

export const generateMetadata = () => seoMetadata("/vocabulary/bubble-typing", seoCopy.bubbleTyping);

export default function BubbleTypingPage() {
  return <BubbleTypingGame />;
}
