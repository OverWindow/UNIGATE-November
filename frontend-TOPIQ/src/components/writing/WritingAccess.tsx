"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "@/app/providers";
import { writingContent } from "@/lib/writing/writing-content";
import { localizedPath, unlocalizedPath } from "@/lib/locale-path";

export default function WritingAccess({ children }: { children: ReactNode }) {
  const { user, status, language, refreshSession } = useApp();
  const pathname = unlocalizedPath(usePathname());
  const loginHref = `${localizedPath("/login", language)}?next=${encodeURIComponent(localizedPath(pathname, language))}`;
  const t = writingContent[language];
  const copy = {
    ko: ["로그인 확인 중입니다.", "내 평가 이력은 로그인 후 확인할 수 있습니다.", "로그인", "로그인 상태를 확인하지 못했습니다.", "다시 확인"],
    en: ["Checking your session…", "Sign in to view your evaluation history.", "Sign in", "Unable to check your session.", "Try again"],
    id: ["Memeriksa sesi…", "Masuk untuk melihat riwayat penilaian Anda.", "Masuk", "Sesi tidak dapat diperiksa.", "Coba lagi"],
    zh: ["正在确认登录状态…", "请登录后查看我的评估记录。", "登录", "无法确认登录状态。", "重试"],
    vi: ["Đang kiểm tra đăng nhập…", "Đăng nhập để xem lịch sử đánh giá.", "Đăng nhập", "Không kiểm tra được trạng thái đăng nhập.", "Thử lại"],
  }[language];
  if (pathname === "/writing" || pathname === "/writing/") return <div key={user?.id ?? "guest"}>{children}</div>;
  if (status === "loading") return <p className="writing-status" role="status">{copy[0]}</p>;
  if (status === "error") return <div className="writing-status" role="alert"><p>{copy[3]}</p><button className="button writing-secondary" onClick={() => void refreshSession()}>{copy[4]}</button></div>;
  if (!user && pathname.startsWith("/writing/sets/")) return <section className="writing-status writing-unlock" aria-labelledby="writing-locked-title">
    <Lock size={32} aria-hidden="true" />
    <h1 id="writing-locked-title">{t.lockedTitle}</h1>
    <p>{t.loginRequired}</p>
    <Link className="button button-primary" href={loginHref}>{copy[2]}</Link>
  </section>;
  if (!user) return <div className="writing-status"><p>{copy[1]}</p><Link className="button button-primary" href={loginHref}>{copy[2]}</Link></div>;
  return <div key={user?.id ?? "guest"}>{children}</div>;
}
