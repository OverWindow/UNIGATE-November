"use client";

import { ArrowRight, BookOpenCheck, Headphones, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/app/providers";
import { abilityCopy } from "@/app/settings/ability/copy";
import { gradeText, projection } from "@/app/settings/ability/projection";
import { abilityTitle } from "@/app/settings/ability/title";
import { trackEvent } from "@/lib/analytics";
import { authContent } from "@/lib/auth/auth-content";
import { localizedPath } from "@/lib/locale-path";
import useRouter from "@/lib/use-navigation-router";
import {
  getAbilities, PbtError, startLevelTest, submitLevelAnswer,
  type Abilities, type Placement, type Section,
} from "@/lib/exam/pbt-api";
import { pbtContent } from "@/lib/exam/pbt-content";
import { readingLevelCopy } from "@/lib/exam/reading-level";
import ListeningPlayer from "./ListeningPlayer";
import PbtQuestion from "./PbtQuestion";

export default function ReadingLevel({ home = false, section = "reading" }: {
  home?: boolean; section?: Section;
}) {
  const { language, user, refreshSession, isTestEnvironment } = useApp();
  const router = useRouter();
  const userId = user?.id;
  const resultPath = localizedPath("/settings/ability", language);
  const next = encodeURIComponent(resultPath + "?placement=1");
  const t = readingLevelCopy[language];
  const signIn = isTestEnvironment ? abilityCopy[language].claimLogin : t.signIn;
  const p = pbtContent[language];
  const [abilities, setAbilities] = useState<Abilities | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const lookup = useRef<Promise<Abilities> | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<"expired" | "changed" | "unavailable" | "error" | "rateLimited" | null>(null);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const played = useRef("");
  const question = placement?.question;
  const step = placement?.section;
  const loginRequired = placement?.status === "login_required";
  const summary = abilities?.[section];
  const completed = placement?.status === "completed" ||
    (abilities?.reading.status === "completed" && abilities.listening.status === "completed");
  const paused = placement?.status === "in_progress" ||
    (abilities && !completed && (abilities.reading.status !== "not_started" || abilities.listening.status !== "not_started"));

  function trackChoice(contentId: "login" | "signup" | "start" | "resume" | "my_skills" | "listening_audio") {
    trackEvent("select_content", {
      content_type: "level_test", content_id: contentId,
      page_location: window.location.origin + (home ? "/" : "/pbt"), page_referrer: "",
    });
  }

  useEffect(() => {
    if (home || !userId) return;
    let active = true;
    lookup.current ??= getAbilities();
    void lookup.current.then(result => {
      if (active) setAbilities(result);
    }).catch(cause => {
      if (!active) return;
      if (cause instanceof PbtError && cause.status === 401) void refreshSession();
      else setLoadFailed(true);
    });
    return () => { active = false; };
  }, [home, userId, revision, refreshSession]);

  useEffect(() => {
    if (!dialog.current?.open || busy) return;
    if (completed) {
      dialog.current.close();
      router.push(resultPath);
    } else {
      dialog.current.scrollTop = 0;
      heading.current?.focus();
    }
  }, [busy, completed, question, error, loginRequired, router, resultPath]);

  async function advance(answer?: { version: string; selectedOption: number }) {
    if (pending.current) return;
    pending.current = true;
    if (!dialog.current?.open) {
      trackChoice(paused ? "resume" : "start");
      dialog.current?.showModal();
      setOpen(true);
    }
    setBusy(true);
    setError(null);
    try {
      const result = answer ? await submitLevelAnswer(answer.version, answer.selectedOption) : await startLevelTest();
      if (!user && result.status === "completed") {
        void refreshSession();
        return;
      }
      if (result.status === "in_progress" && (!result.question?.version || !result.section ||
          (result.section === "listening" && !result.question.audioUrl))) {
        setError("unavailable");
        return;
      }
      setPlacement(result);
      setSelected(null);
    } catch (cause) {
      const status = cause instanceof PbtError ? cause.status : 0;
      if (status === 401) void refreshSession();
      else if (cause instanceof PbtError && cause.code === "placement_expired") setError("expired");
      else if (status === 429) setError("rateLimited");
      else setError(status === 409 ? "changed" : status === 503 ? "unavailable" : "error");
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  const login = <Link className="button button-primary" onClick={() => trackChoice("login")}
    href={`${localizedPath("/login", language)}?next=${next}`}>{t.login}</Link>;
  const skills = <Link className="button button-primary" href={resultPath}
    onClick={() => trackChoice("my_skills")}>{abilityTitle[language]}<ArrowRight size={16} aria-hidden="true" /></Link>;
  const action = loginRequired ? login
    : loadFailed ? <button type="button" className="button pbt-secondary" onClick={() => {
      lookup.current = null;
      setLoadFailed(false);
      setRevision(value => value + 1);
    }}>{p.retry}</button>
    : !home && user && !abilities ? <span role="status">{p.loading}</span>
    : completed ? skills
    : <button type="button" className="button button-primary" aria-haspopup="dialog" disabled={busy}
      onClick={() => void advance()}>{paused ? t.resume : t.start}<ArrowRight size={16} aria-hidden="true" /></button>;

  const modal = <dialog ref={dialog} className="pbt-dialog reading-level-dialog"
    aria-labelledby="reading-test-title" onClose={() => setOpen(false)}>
    <h2 id="reading-test-title" ref={heading} tabIndex={-1}>
      {loginRequired ? t.finished : t.title}
      {step && !error && <span className="level-test-step">{step === "reading" ? 1 : 2} / 2 · {p[step]}</span>}
    </h2>
    <button className="pbt-dialog-close" type="button" aria-label={p.close} onClick={() => dialog.current?.close()}>
      <X size={20} aria-hidden="true" />
    </button>
    {loginRequired ? <>
      <p>{signIn}</p>
      <div className="pbt-dialog-actions">
        {!isTestEnvironment && <Link className="button pbt-secondary" onClick={() => trackChoice("signup")}
          href={`${localizedPath("/signup", language)}?next=${next}`}>{authContent[language].signup}</Link>}
        {login}
      </div>
    </> : error ? <div role="alert" className="pbt-alert">{error === "error" || error === "rateLimited" ? p[error] : t[error]}
      <button type="button" onClick={() => void advance()}>{error === "changed" ? t.resume : p.retry}</button>
    </div> : question ? <>
      <p className="pbt-muted">{t.instructions}</p>
      {open && !busy && step === "listening" && <div onPlayingCapture={() => {
        if (played.current === question.version) return;
        played.current = question.version;
        trackChoice("listening_audio");
      }}>
        <ListeningPlayer key={question.version} url={question.audioUrl} />
      </div>}
      <PbtQuestion key={question.version} question={{ ...question, selectedOption: selected }} disabled={busy}
        onAnswer={(_, answer) => { if ("selectedOption" in answer) setSelected(answer.selectedOption); }} />
      <div className="pbt-dialog-actions">
        <button type="button" className="button pbt-secondary" onClick={() => dialog.current?.close()}>{p.close}</button>
        <button type="button" className="button button-primary" disabled={busy || selected === null}
          onClick={() => { if (selected !== null) void advance({ version: question.version, selectedOption: selected }); }}>
          {busy ? p.submitting : t.confirm}
        </button>
      </div>
    </> : <p role="status">{p.loading}</p>}
  </dialog>;

  if (home) return <>
    {action}
    {!user && <small>{loginRequired ? signIn : t.guestIntro}</small>}
    {modal}
  </>;

  const Icon = section === "reading" ? BookOpenCheck : Headphones;
  const ability = abilityCopy[language];
  const estimate = abilities?.topik ? projection(abilities.topik, "") : null;
  return <section id="reading-level" tabIndex={-1} className="reading-level" aria-labelledby="reading-level-title">
    <Icon size={27} aria-hidden="true" />
    <div className="reading-level-copy" aria-live="polite">
      <h2 id="reading-level-title">{summary?.level != null ? t.level[section] : loginRequired ? t.finished : t.title}
        {summary?.level != null && <strong>Lv. {summary.level}</strong>}
      </h2>
      {loadFailed ? <p role="alert">{p.error}</p>
        : summary?.level != null ? <>
          <div className="reading-level-meter" role="meter" aria-label={t.level[section]}
            aria-valuemin={1} aria-valuemax={100} aria-valuenow={summary.level}>
            <span style={{ width: `${summary.level}%` }} />
          </div>
          {estimate && <div className="reading-level-estimate">
            <span>TOPIK II PBT {ability.total} <strong>{estimate.minScore}–{estimate.maxScore} / 300</strong></span>
            <span>{ability.estimate} <strong>{gradeText(ability, estimate.minGrade, estimate.maxGrade)}</strong></span>
          </div>}
        </>
        : loginRequired ? <p>{signIn}</p>
        : paused ? <p>{t.paused}</p>
        : <p>{user ? t.intro : t.guestIntro}</p>}
    </div>
    <div className="reading-level-actions">
      {action}
      {user && !completed && <Link className="text-link" href={resultPath}
        onClick={() => trackChoice("my_skills")}>{abilityTitle[language]}</Link>}
    </div>
    {modal}
  </section>;
}
