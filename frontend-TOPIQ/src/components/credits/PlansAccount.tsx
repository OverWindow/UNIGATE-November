"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useApp } from "@/app/providers";
import { authContent } from "@/lib/auth/auth-content";
import { creditsContent } from "@/lib/credits-content";
import { demoContent } from "@/lib/demo-content";
import { plansContent } from "@/lib/plans-content";
import { localizedPath } from "@/lib/locale-path";
import { getPlans, WritingError, type PlanAccount, type ScheduledPlanChange } from "@/lib/writing/writing-api";
import CreditPurchase from "./CreditPurchase";
import { usePlanRefresh } from "./PlanChangeControls";
import PlanOffers from "./PlanOffers";

export default function PlansAccount() {
  const { user, status, language, refreshSession, isTestEnvironment } = useApp();
  const a = authContent[language];
  const p = plansContent[language];
  const search = useSearchParams();
  if (isTestEnvironment || user?.isDemo) return <div className="page-container credits-page">
    <h1 className="section-heading">{a.plusPlans}</h1>
    <p className="mt-4 text-muted">{isTestEnvironment ? a.testUnavailable : demoContent[language].billing}</p>
    <Link className="text-link mt-4" href={localizedPath("/", language)}>{a.home}</Link>
  </div>;
  const purchase = search.get("purchase");
  const returnId = purchase && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(purchase) ? purchase : null;
  const cancelled = search.get("cancelled") === "1";
  const next = returnId ? `/plans?purchase=${returnId}${cancelled ? "&cancelled=1" : ""}` : "/plans";
  return <div className="page-container credits-page">
    {(status !== "authenticated" || !user) && <PlansHeading confirmExit={status === "anonymous"} />}
    {status === "loading" ? <p className="catalog-status" role="status">{a.loading}</p>
      : status === "error" ? <div className="catalog-status" role="alert">{a.network} <button className="button credits-secondary" onClick={() => void refreshSession()}>{a.retry}</button></div>
      : !user ? <div className="credits-purchase">
        <PlanOffers language={language} renderAction={({ months }) => {
          const label = months === 1 ? p.trial.start : p.trial.pay;
          return <Link className={`button ${months === 1 ? "button-primary" : "plan-pay-button"}`} href={`${localizedPath("/login", language)}?next=${encodeURIComponent(localizedPath(next, language))}`}
            data-plans-checkout
            aria-label={`${label} · ${p.login}`}>{label}</Link>;
        }} />
      </div>
      : <MemberPlans key={user.id} userId={user.id} returnId={returnId} cancelled={cancelled} />}
    {(status === "anonymous" || status === "authenticated") &&
      <div className="billing-notice" id="plan-card-notice"><Info size={16} aria-hidden="true" /><p>{creditsContent[language].cardIssuerNotice}</p></div>}
  </div>;
}

function PlansHeading({ confirmExit, checkout }: { confirmExit: boolean; checkout?: RefObject<boolean> }) {
  const { language } = useApp();
  const p = plansContent[language];
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const stayButton = useRef<HTMLButtonElement>(null);
  const leaving = useRef(false);
  const pendingExit = useRef<() => void>(undefined);
  const requestExit = useCallback((action: () => void) => {
    if (!dialog.current || dialog.current.open) return;
    pendingExit.current = action;
    dialog.current.showModal();
    stayButton.current?.focus();
  }, []);

  function leave() {
    const action = pendingExit.current;
    if (!action) return;
    leaving.current = true;
    dialog.current?.close();
    action();
  }

  useEffect(() => {
    if (!confirmExit) return;
    const plansUrl = window.location.href;
    const pushGuard = () => window.history.pushState({ topiqPlansExit: true }, "", plansUrl);
    if (!window.history.state?.topiqPlansExit) pushGuard();

    function followLink(event: MouseEvent) {
      if (leaving.current || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") || link.hasAttribute("data-plans-checkout")) return;
      const current = new URL(window.location.href);
      const target = new URL(link.href);
      if (target.protocol !== "http:" && target.protocol !== "https:") return;
      if (target.origin === current.origin && target.pathname === current.pathname) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      requestExit(() => link.click());
    }

    function back(event: PopStateEvent) {
      if (leaving.current || window.location.href !== plansUrl || event.state?.topiqPlansExit) return;
      event.stopImmediatePropagation();
      pushGuard();
      requestExit(() => {
        if (window.history.length > 2) window.history.go(-2);
        else router.replace(localizedPath("/", language));
      });
    }

    function unload(event: BeforeUnloadEvent) {
      if (leaving.current || checkout?.current) return;
      event.preventDefault();
      event.returnValue = "";
    }

    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      leaving.current = false;
      if (checkout) checkout.current = false;
    }

    document.addEventListener("click", followLink, true);
    window.addEventListener("popstate", back, true);
    window.addEventListener("beforeunload", unload);
    window.addEventListener("pageshow", restore);
    return () => {
      document.removeEventListener("click", followLink, true);
      window.removeEventListener("popstate", back, true);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("pageshow", restore);
    };
  }, [confirmExit, checkout, language, requestExit, router]);

  return <header>
    <h1 className="catalog-title">{p.title}</h1>
    <p className="catalog-description">{p.intro}</p>
    {confirmExit && <dialog ref={dialog} className="plans-exit-dialog" aria-labelledby="plans-exit-title" aria-describedby="plans-exit-description"
      onClose={() => { pendingExit.current = undefined; }}>
      <h2 id="plans-exit-title">{p.exit.title}</h2>
      <p id="plans-exit-description">{p.exit.description}</p>
      <div className="plans-exit-actions">
        <button type="button" className="button credits-secondary" onClick={leave}>{p.exit.yes}</button>
        <button type="button" className="button button-primary" ref={stayButton} onClick={() => dialog.current?.close()}>{p.exit.no}</button>
      </div>
    </dialog>}
  </header>;
}

function MemberPlans({ userId, returnId, cancelled }: { userId: number; returnId: string | null; cancelled: boolean }) {
  const { language, refreshSession, refreshCredits, updatePlan } = useApp();
  const a = authContent[language];
  const [data, setData] = useState<PlanAccount | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const checkout = useRef(false);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  usePlanRefresh(data, reload);
  function refreshPlan(change?: ScheduledPlanChange | null) {
    if (change !== undefined) setData(current => current && { ...current, scheduledChange: change });
    reload();
  }
  const onFulfilled = useCallback((signal: AbortSignal) => {
    reload();
    void refreshCredits(signal).catch(() => {});
  }, [reload, refreshCredits]);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    getPlans(controller.signal).then(value => {
      if (!controller.signal.aborted) {
        setData(value);
        updatePlan(userId, value.endsAt);
      }
    }).catch(cause => {
      if (controller.signal.aborted) return;
      setError(true);
      if (cause instanceof WritingError && cause.status === 401) void refreshSession();
    });
    return () => controller.abort();
  }, [revision, refreshSession, updatePlan, userId]);

  return <>
    <PlansHeading confirmExit={!error && data?.trialEligible === true && !data.active && !data.subscription}
      checkout={checkout} />
    {error ? <div className="catalog-status" role="alert">{a.network} <button className="button credits-secondary" onClick={reload}>{a.retry}</button></div>
      : !data ? <p className="catalog-status" role="status">{a.loading}</p> : null}
    <CreditPurchase userId={userId} returnId={returnId} cancelled={cancelled} planAccount={error ? null : data}
      onFulfilled={onFulfilled} onPlanRefresh={refreshPlan} onCheckout={() => { checkout.current = true; }} />
  </>;
}
