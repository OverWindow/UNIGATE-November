"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSession, signIn, signOut, signUp, type AuthUser, type SignupInput } from "@/lib/auth/auth-api";
import { setSessionAnalyticsBlocked } from "@/lib/analytics";
import { creditsRequest, type CreditBalance } from "@/lib/writing/writing-api";
import type { Language } from "@/lib/landing-content";
import { isLanguage, isPasswordConfirmPath, languageTag, localizedPath } from "@/lib/locale-path";

interface AppContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  user: AuthUser | null;
  isTestEnvironment: boolean;
  status: "loading" | "anonymous" | "authenticated" | "error";
  refreshSession: () => Promise<void>;
  updatePlan: (userId: number, endsAt: string | null) => void;
  creditBalance: CreditBalance | null;
  refreshCredits: (signal: AbortSignal) => Promise<CreditBalance>;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);
const languageStorageKey = "topiq-language";
const demoFocusInterval = 30_000;

export default function Providers({ children, initialLanguage }: { children: ReactNode; initialLanguage: Language }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isTestEnvironment, setIsTestEnvironment] = useState(false);
  const [status, setStatus] = useState<AppContextValue["status"]>("loading");
  const [creditBalance, setCreditBalance] = useState<CreditBalance | null>(null);
  const updatePlan = useCallback((userId: number, endsAt: string | null) => {
    setUser(current => current?.id === userId && !current.isDemo && current.plusEndsAt !== endsAt ? { ...current, plusEndsAt: endsAt } : current);
  }, []);
  const nextDemoFocus = useRef(0);
  const applySession = useCallback((next: AuthUser | null) => {
    nextDemoFocus.current = 0;
    setSessionAnalyticsBlocked(!!next?.isDemo);
    setCreditBalance(null);
    setUser(next);
    setStatus(next ? "authenticated" : "anonymous");
  }, []);
  const generation = useRef(0);
  const creditRequest = useRef(0);

  useEffect(() => {
    if (status !== "authenticated" || !user?.plusEndsAt) return;
    const end = Date.parse(user.plusEndsAt);
    let timer: ReturnType<typeof setTimeout>;
    let latest = 0;
    function onDemoFocus() {
      if (Date.now() >= nextDemoFocus.current) void checkDemo();
    }
    async function checkDemo() {
      const now = Date.now();
      nextDemoFocus.current = now + demoFocusInterval;
      const request = ++latest;
      const session = generation.current;
      const stale = () => request !== latest || session !== generation.current;
      try {
        const { user: next } = await getSession(now >= end ? end : 0);
        if (stale()) return;
        if (!next?.isDemo || next.id !== user?.id) {
          generation.current += 1;
          applySession(next);
        } else if (next.plusEndsAt !== user.plusEndsAt) {
          setUser(next);
        } else if (end <= now) {
          // The browser clock may be ahead of the server.
          clearTimeout(timer);
          timer = setTimeout(checkDemo, demoFocusInterval);
        }
      } catch {
        if (!stale() && end <= now) setStatus("error");
      }
    }
    function checkExpiry() {
      const remaining = end - Date.now();
      if (remaining > 0) timer = setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
      else if (user?.isDemo) void checkDemo();
      else {
        const session = generation.current;
        setUser(current => current && current === user ? { ...current, plusEndsAt: null } : current);
        // A payment webhook may already have extended access beyond the local deadline.
        void getSession().then(({ user: next }) => {
          if (generation.current !== session || next?.id !== user?.id || !next?.plusEndsAt || Date.parse(next.plusEndsAt) <= Date.now()) return;
          setUser(current => current?.id === next.id && !current.plusEndsAt ? { ...current, plusEndsAt: next.plusEndsAt } : current);
        }).catch(() => {});
      }
    }
    checkExpiry();
    if (user.isDemo) window.addEventListener("focus", onDemoFocus);
    return () => {
      latest++;
      clearTimeout(timer);
      window.removeEventListener("focus", onDemoFocus);
    };
  }, [user, status, applySession]);

  useEffect(() => {
    // Keep the saved language and URL in sync after the initial server render.
    if (isPasswordConfirmPath(window.location.pathname)) return;
    try {
      const saved = localStorage.getItem(languageStorageKey);
      if (initialLanguage === "ko" && isLanguage(saved) && saved !== "ko") {
        window.location.replace(`${localizedPath(window.location.pathname, saved)}${window.location.search}${window.location.hash}`);
      }
    } catch { /* Storage may be unavailable. */ }
  }, [initialLanguage]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try { localStorage.setItem(languageStorageKey, next); } catch { /* Keep the in-memory selection. */ }
  }, []);

  useEffect(() => { document.documentElement.lang = languageTag(language); }, [language]);

  const refreshCredits = useCallback(async (signal: AbortSignal) => {
    const session = generation.current;
    const request = ++creditRequest.current;
    // Let a discarded mount abort before the balance request starts.
    await Promise.resolve();
    const balance = await creditsRequest<CreditBalance>("", signal);
    // Ignore responses from an older session or an earlier balance request.
    if (!signal.aborted && session === generation.current && request === creditRequest.current) setCreditBalance(balance);
    return balance;
  }, []);

  const refreshSession = useCallback(async () => {
    const current = ++generation.current;
    setSessionAnalyticsBlocked(true);
    setCreditBalance(null);
    setStatus("loading");
    try {
      const next = await getSession();
      if (current !== generation.current) return;
      setIsTestEnvironment(next.isTestEnvironment);
      applySession(next.user);
    } catch {
      if (current === generation.current) setStatus("error");
    }
  }, [applySession]);

  useEffect(() => {
    void refreshSession();
    return () => { generation.current += 1; };
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    const current = ++generation.current;
    const next = await signIn(email, password);
    if (current === generation.current) applySession(next);
  }, [applySession]);

  const signup = useCallback(async (input: SignupInput) => {
    const current = ++generation.current;
    const next = await signUp(input);
    if (current === generation.current) applySession(next);
  }, [applySession]);

  const logout = useCallback(async () => {
    const current = ++generation.current;
    await signOut();
    if (current === generation.current) applySession(null);
  }, [applySession]);

  const value = useMemo(() => ({ language, setLanguage, user, isTestEnvironment, status, refreshSession, updatePlan, creditBalance, refreshCredits, login, signup, logout }),
    [language, setLanguage, user, isTestEnvironment, status, refreshSession, updatePlan, creditBalance, refreshCredits, login, signup, logout]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp requires Providers");
  return value;
}
