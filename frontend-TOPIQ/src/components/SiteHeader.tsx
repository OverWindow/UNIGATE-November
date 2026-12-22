"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useRouter from "@/lib/use-navigation-router";
import { useEffect, useRef, useState } from "react";
import { ChartNoAxesColumn, Check, ChevronDown, CreditCard, Globe, Layers, LogOut, Menu, Settings, UserRound, X } from "lucide-react";
import { useApp } from "@/app/providers";
import { abilityTitle } from "@/app/settings/ability/title";
import { trackEvent } from "@/lib/analytics";
import { authContent } from "@/lib/auth/auth-content";
import { demoContent, demoExpiry } from "@/lib/demo-content";
import { landingContent } from "@/lib/landing-content";
import { isPasswordConfirmPath, languages, languageTag, localizedPath, unlocalizedPath } from "@/lib/locale-path";

const navigationPaths = ["/", "/plans", "/pbt", "/ibt", "/vocabulary", "/writing"] as const;

export function Logo({ className = "", loading = "lazy" }: { className?: string; loading?: "eager" | "lazy" }) {
  return <Image className={`topiq-logo ${className}`} src="/brand/topiq-logo.png" alt="TOPIQ" width={1945} height={808} sizes="112px" loading={loading} />;
}

export default function SiteHeader({ authHref, onBeforeLogout }: { authHref?: string; onBeforeLogout?: (logout: () => void) => void }) {
  const { language, setLanguage, user, status, refreshSession, logout, isTestEnvironment } = useApp();
  const showPlans = !isTestEnvironment && !user?.isDemo && (status === "anonymous" || status === "authenticated");
  const pathname = usePathname();
  const routePath = unlocalizedPath(pathname);
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const languagePicker = useRef<HTMLDivElement>(null);
  const languageButton = useRef<HTMLButtonElement>(null);
  const accountPicker = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const t = landingContent[language];
  const a = authContent[language];
  const isPasswordConfirm = isPasswordConfirmPath(pathname);
  const isAuthPage = isPasswordConfirm || ["/login", "/signup", "/verify-email", "/forgot-password"].includes(routePath);
  const loginPath = localizedPath("/login", language);
  const loginHref = authHref || (isAuthPage ? loginPath : `${loginPath}?next=${encodeURIComponent(pathname)}`);

  useEffect(() => {
    if (!languageOpen && !accountOpen) return;
    function closeOutside(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (!languagePicker.current?.contains(event.target)) setLanguageOpen(false);
      if (!accountPicker.current?.contains(event.target)) setAccountOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [languageOpen, accountOpen]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(false);
    try { await logout(); setAccountOpen(false); } catch { setLogoutError(true); }
    finally { setLoggingOut(false); }
  }

  const navigation = navigationPaths.map((href, index) => !showPlans && href === "/plans" ? null : (
    <Link key={href} href={localizedPath(href, language)}
      aria-current={routePath === href || ((href === "/vocabulary" || href === "/writing") && routePath.startsWith(`${href}/`)) ? "page" : undefined}
      onClick={() => {
        setMenuOpen(false);
        if (href === "/plans") trackEvent("select_content", { content_type: "navigation", content_id: "plans" });
      }}>{t.navigation[index]}</Link>
  ));

  return (
    <>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        if (routePath !== "/verify-email" && !isPasswordConfirm) return;
        const main = document.getElementById("main-content");
        if (main) { event.preventDefault(); main.focus(); main.scrollIntoView(); }
      }}>{t.accessibility.skip}</a>
      <header className="site-header" onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}>
        <div className="page-container header-inner">
          <Link className="brand-link" href={`${localizedPath("/", language)}#intro`} aria-label={t.accessibility.home} onClick={() => setMenuOpen(false)}>
            <Logo loading="eager" />
          </Link>
          <nav className="desktop-navigation" aria-label={t.accessibility.navigation}>{navigation}</nav>
          <div className="header-actions">
            <div className="language-picker" ref={languagePicker} onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setLanguageOpen(false);
            }} onKeyDown={(event) => {
              if (event.key === "Escape" && languageOpen) {
                event.stopPropagation();
                setLanguageOpen(false);
                languageButton.current?.focus();
              }
            }}>
              <button className="language-trigger" type="button" ref={languageButton} aria-label={`${t.accessibility.language}: ${languages.find(item => item.code === language)?.name}`} title={t.accessibility.language} aria-expanded={languageOpen} aria-controls="language-options" onClick={() => { setLanguageOpen(!languageOpen); setMenuOpen(false); setAccountOpen(false); }}>
                <Globe size={21} strokeWidth={1.6} aria-hidden="true" />
              </button>
              <div className="language-options" id="language-options" role="group" aria-label={t.accessibility.language} hidden={!languageOpen}>
                {languages.map(({ code, name }) => <button key={code} type="button" lang={languageTag(code)} aria-pressed={language === code} onClick={() => {
                  setLanguageOpen(false);
                  setLanguage(code);
                  if (language === code || isPasswordConfirm) return;
                  trackEvent("select_content", {
                    content_type: "language", content_id: code, previous_language: language,
                    page_location: window.location.origin + localizedPath("/", language), page_referrer: "",
                  });
                  // Reloading would discard drafts or trigger automatic submission of a timed test.
                  if (routePath === "/verify-email" || /^\/(?:(?:pbt|ibt)\/attempts|(?:writing|vocabulary)\/sets)\//.test(routePath)) return;
                  const path = unlocalizedPath(window.location.pathname);
                  window.location.assign(`${localizedPath(path, code)}${window.location.search}${window.location.hash}`);
                }}>
                  <span>{name}</span><span className="language-check" aria-hidden="true">{language === code && <Check size={14} />}</span>
                </button>)}
              </div>
            </div>
            {status === "authenticated" && user ? (
              <div className="account-actions" ref={accountPicker} onBlur={event => {
                // Disabling the logout button can blur it without moving focus elsewhere.
                if (loggingOut && event.relatedTarget === null) return;
                if (!event.currentTarget.contains(event.relatedTarget)) setAccountOpen(false);
              }} onKeyDown={event => {
                if (event.key === "Escape" && accountOpen) {
                  event.stopPropagation();
                  setAccountOpen(false);
                  accountButton.current?.focus();
                }
              }}>
                <button className="account-name" type="button" ref={accountButton} id="account-trigger" title={user.nickname}
                  aria-expanded={accountOpen} aria-controls="account-menu" onClick={() => {
                    setAccountOpen(!accountOpen); setLanguageOpen(false); setMenuOpen(false);
                  }}>
                  <span>{user.nickname}</span>
                  <span className={`account-tier${user.plusEndsAt ? " is-plus" : ""}`}>{user.isDemo ? "Demo" : user.plusEndsAt ? "Plus" : "Free"}</span>
                  <ChevronDown className="account-chevron" size={16} strokeWidth={1.7} aria-hidden="true" />
                </button>
                <div className="account-menu" id="account-menu" role="group" aria-labelledby="account-trigger" hidden={!accountOpen}>
                  <div className="account-profile">
                    <span className="account-avatar" aria-hidden="true"><UserRound size={21} strokeWidth={1.6} /></span>
                    <div className="account-profile-details">
                      <p className="account-profile-name">{user.nickname}</p>
                      <p className="account-profile-email">{user.email}</p>
                      {user.isDemo && user.plusEndsAt && <p className="mt-2 text-xs leading-relaxed text-primary">
                        {demoContent[language].expires}
                        <time className="block" dateTime={user.plusEndsAt}>{demoExpiry(language, user.plusEndsAt)}</time>
                      </p>}
                    </div>
                  </div>
                  <div className="account-menu-section">
                    <Link href={localizedPath("/credits", language)} aria-current={routePath === "/credits" ? "page" : undefined} onClick={() => setAccountOpen(false)}>
                      <CreditCard size={19} strokeWidth={1.7} aria-hidden="true" />
                      <span>{a.credits}</span>
                    </Link>
                    {showPlans && <Link href={localizedPath("/plans", language)} aria-current={routePath === "/plans" ? "page" : undefined} onClick={() => setAccountOpen(false)}>
                      <Layers size={19} strokeWidth={1.7} aria-hidden="true" />
                      <span>{a.plusPlans}</span>
                    </Link>}
                  </div>
                  <div className="account-menu-section">
                    {!user.isDemo && <Link href={localizedPath("/settings/ability", language)}
                      aria-current={routePath === "/settings/ability" ? "page" : undefined} onClick={() => {
                        setAccountOpen(false);
                        trackEvent("select_content", { content_type: "account_menu", content_id: "my_skills",
                          page_location: window.location.origin + localizedPath("/settings/ability", language), page_referrer: "" });
                      }}>
                      <ChartNoAxesColumn size={19} strokeWidth={1.7} aria-hidden="true" />
                      <span>{abilityTitle[language]}</span>
                    </Link>}
                    <Link href={localizedPath("/settings", language)} aria-current={routePath.startsWith("/settings") && routePath !== "/settings/ability" ? "page" : undefined} onClick={() => setAccountOpen(false)}>
                      <Settings size={19} strokeWidth={1.7} aria-hidden="true" />
                      <span>{t.footer.settings}</span>
                    </Link>
                    <button type="button" disabled={loggingOut} aria-busy={loggingOut} onClick={() => onBeforeLogout ? onBeforeLogout(() => void handleLogout()) : void handleLogout()}>
                      <LogOut size={19} strokeWidth={1.7} aria-hidden="true" />
                      <span>{loggingOut ? a.submitting : a.logout}</span>
                    </button>
                    {logoutError && <p className="account-menu-error" role="alert">{a.network}</p>}
                  </div>
                </div>
              </div>
            ) : status === "error" ? (
              <button className="header-login" type="button" aria-label={`${a.retry}: ${a.network}`} onClick={() => void refreshSession()}>{a.retry}</button>
            ) : status === "loading" ? (
              <button className="header-login" type="button" disabled aria-busy="true">{a.login}</button>
            ) : (
              <Link className="header-login" href={loginHref} onNavigate={(event) => {
                if (authHref || isAuthPage) return;
                event.preventDefault();
                const { pathname, search, hash } = window.location;
                // A result email's token must stay out of the login query string.
                const current = pathname + search + (new URLSearchParams(hash.slice(1)).has("token") ? "" : hash);
                router.push(`${loginPath}?next=${encodeURIComponent(current)}`);
              }}>{a.login}</Link>
            )}
            <button className="menu-toggle" type="button" ref={menuButton} aria-label={menuOpen ? t.accessibility.closeMenu : t.accessibility.openMenu} aria-controls="mobile-navigation" aria-expanded={menuOpen} onClick={() => { setMenuOpen(!menuOpen); setLanguageOpen(false); setAccountOpen(false); }}>
              {menuOpen ? <X size={23} strokeWidth={1.7} aria-hidden="true" /> : <Menu size={23} strokeWidth={1.7} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <nav className="mobile-navigation" id="mobile-navigation" aria-label={t.accessibility.navigation} hidden={!menuOpen}>{navigation}</nav>
      </header>
    </>
  );
}
