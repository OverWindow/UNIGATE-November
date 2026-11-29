import BubbleTypingAccess from "@/components/vocabulary/BubbleTypingAccess";
import BubbleTypingGame from "@/components/vocabulary/BubbleTypingGame";
import { seoMetadata } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-content";
import { bubbleTypingAvailability } from "@/lib/vocabulary/bubble-typing-device";

export const generateMetadata = () => seoMetadata("/vocabulary/bubble-typing", seoCopy.bubbleTyping);

export default async function BubbleTypingPage() {
  const available = await bubbleTypingAvailability();
  return <BubbleTypingAccess available={available}>
    {available !== false && <BubbleTypingGame />}
  </BubbleTypingAccess>;
}
