import { evaluationContent } from "@/lib/writing/writing-evaluation-content";
import { requestLanguage } from "@/lib/seo";
import WritingHistory from "@/components/writing/WritingHistory";

export async function generateMetadata() {
  return { title: `${evaluationContent[await requestLanguage()].history} | TOPIQ` };
}

export default function HistoryPage() {
  return <WritingHistory />;
}
