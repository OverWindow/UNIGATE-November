"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { useApp } from "@/app/providers";
import { GA_READY_EVENT, trackEvent } from "@/lib/analytics";
import { localizedPath } from "@/lib/locale-path";
import { useBubbleTypingAvailability } from "./useBubbleTypingAvailability";

const copy = {
  ko: { message: "뽁뽁이 타자는 PC에서만 이용할 수 있어요.", back: "단어장으로 돌아가기" },
  en: { message: "Bubble Pop Typing is available on desktop computers only.", back: "Back to vocabulary" },
  id: { message: "Ketik Gelembung hanya dapat dimainkan di komputer.", back: "Kembali ke kosakata" },
  zh: { message: "韩语泡泡打字仅支持在电脑上游玩。", back: "返回单词本" },
  vi: { message: "Bạn chỉ có thể chơi Gõ chữ bong bóng trên máy tính.", back: "Quay lại sổ từ vựng" },
};

export default function BubbleTypingAccess({ available, children }: {
  available: boolean | null;
  children?: ReactNode;
}) {
  const { language } = useApp();
  const canPlay = useBubbleTypingAvailability(available);
  const noticeTracked = useRef(false);
  useEffect(() => {
    if (canPlay !== false || noticeTracked.current) return;
    const trackNotice = () => {
      if (noticeTracked.current) return;
      noticeTracked.current = true;
      trackEvent("bubble_typing_access_blocked", { reason: "desktop_only" });
    };
    if ("gtag" in window && typeof window.gtag === "function") trackNotice();
    else window.addEventListener(GA_READY_EVENT, trackNotice, { once: true });
    return () => window.removeEventListener(GA_READY_EVENT, trackNotice);
  }, [canPlay]);

  if (canPlay) return children;
  if (canPlay === null) return null;
  const t = copy[language];
  return <div className="page-container catalog-status">
    <p role="status">{t.message}</p>
    <Link className="button vocabulary-secondary" href={localizedPath("/vocabulary", language)}>{t.back}</Link>
  </div>;
}
