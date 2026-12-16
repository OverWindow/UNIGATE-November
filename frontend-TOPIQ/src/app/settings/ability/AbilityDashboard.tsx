"use client";

import { ArrowRight, BookOpen, ChartNoAxesColumn, Headphones, History, RotateCcw, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/app/providers";
import { GA_READY_EVENT, trackEvent } from "@/lib/analytics";
import { authContent } from "@/lib/auth/auth-content";
import { claimReadingTest, getAbilities, PbtError, type Abilities, type AbilitySummary, type Section } from "@/lib/exam/pbt-api";
import { pbtContent, pbtErrorMessage } from "@/lib/exam/pbt-content";
import { languageTag, localizedPath } from "@/lib/locale-path";
import { abilityCopy } from "./copy";
import { projection, thresholds } from "./projection";
import styles from "./ability.module.css";

function track(action: "view" | "login" | "signup" | "start" | "resume" | "history" | "writing" | "reset" | Section) {
  const page = { page_location: window.location.origin + "/settings/ability", page_referrer: "" };
  if (action === "view") trackEvent("view_abilities", page);
  else trackEvent("select_content", { content_type: "my_skills", content_id: action, ...page });
}

async function loadAbilities(claim: boolean) {
  if (claim) {
    try {
      return { data: await claimReadingTest(), expired: false };
    } catch (error) {
      if (!(error instanceof PbtError && error.status === 409 && error.code === "placement_expired")) throw error;
    }
  }
  return { data: await getAbilities(), expired: claim };
}

export default function AbilityDashboard({ claim }: { claim: boolean }) {
  const { language, user, status, refreshSession } = useApp();
  const a = authContent[language];
  const t = abilityCopy[language];
  if (status === "loading") return <p role="status">{a.loading}</p>;
  if (status === "error") return <div className="catalog-status" role="alert">
    <p>{a.network}</p>
    <button type="button" className="button pbt-secondary" onClick={refreshSession}>{a.retry}</button>
  </div>;
  if (!user) {
    const next = encodeURIComponent(localizedPath("/settings/ability", language) + (claim ? "?placement=1" : ""));
    return <div className="catalog-status">
      <p>{claim ? t.claim : t.signIn}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link className="button button-primary" onClick={() => track("login")}
          href={`${localizedPath("/login", language)}?next=${next}`}>{a.login}</Link>
        <Link className="button pbt-secondary" onClick={() => track("signup")}
          href={`${localizedPath("/signup", language)}?next=${next}`}>{a.signup}</Link>
      </div>
    </div>;
  }
  if (user.isDemo) return <p className="catalog-status">{t.demo}</p>;
  return <MemberDashboard key={`${user.id}-${claim}`} claim={claim} />;
}

function MemberDashboard({ claim }: { claim: boolean }) {
  const { language, refreshSession } = useApp();
  const p = pbtContent[language];
  const t = abilityCopy[language];
  const [result, setResult] = useState<Awaited<ReturnType<typeof loadAbilities>> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const request = useRef<ReturnType<typeof loadAbilities> | null>(null);

  useEffect(() => {
    let active = true;
    request.current ??= loadAbilities(claim);
    void request.current.then(value => {
      if (active) setResult(value);
    }).catch(cause => {
      if (!active) return;
      setError(cause);
      if (cause instanceof PbtError && cause.status === 401) void refreshSession();
    });
    return () => { active = false; };
  }, [claim, refreshSession, revision]);

  useEffect(() => {
    if (!result) return;
    const viewed = () => track("view");
    if ("gtag" in window) viewed();
    else window.addEventListener(GA_READY_EVENT, viewed, { once: true });
    return () => window.removeEventListener(GA_READY_EVENT, viewed);
  }, [result]);

  if (error) return <div className="catalog-status" role="alert">
    <p>{pbtErrorMessage(error, p)}</p>
    <button type="button" className="button pbt-secondary" onClick={() => {
      request.current = null;
      setError(null);
      setRevision(n => n + 1);
    }}>{p.retry}</button>
  </div>;
  if (!result) return <p role="status">{p.loading}</p>;

  const { data, expired } = result;
  const skills = [data.reading, data.listening];
  const started = skills.some(skill => skill.status !== "not_started");
  const complete = skills.every(skill => skill.status === "completed");
  return <div className={styles.dashboard}>
    {expired && <p className={styles.notice} role="alert">{t.expired}</p>}
    {data.guestResult && <>
      <GuestSummary guest={data.guestResult} />
      <h2 className={styles.heading}>{t.saved}</h2>
    </>}
    {data.topik ? <Estimate topik={data.topik} /> : complete ? <p className={styles.notice}>{t.unavailable}</p>
      : <section className={styles.start}>
        <div>
          <h2>{started ? t.continue : t.intro}</h2>
          <p>{started ? t.progress : t.instructions}</p>
        </div>
        <Link className="button button-primary" href={localizedPath("/pbt?diagnose=1#reading-level", language)}
          onClick={() => track(started ? "resume" : "start")}>
          {started ? t.resume : t.start}<ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>}
    {started && <>
      <div className={styles.sectionTitle}>
        <h2 className={styles.heading}>{t.skills}</h2>
        <Link className="text-link" href={localizedPath("/settings/exam-history", language)} onClick={() => track("history")}>
          <History size={16} aria-hidden="true" />{p.history}
        </Link>
      </div>
      <div className={styles.cards}>
        <SkillCard section="reading" skill={data.reading} />
        <SkillCard section="listening" skill={data.listening} />
      </div>
      <p className={styles.note}>{t.method}</p>
    </>}
  </div>;
}

function gradeText(t: typeof abilityCopy.ko, min: number, max: number) {
  const label = (n: number) => n === 0 ? t.below : t.grade.replace("{n}", String(n));
  return min === max ? label(min) : `${label(min)} – ${label(max)}`;
}

function GuestSummary({ guest }: { guest: NonNullable<Abilities["guestResult"]> }) {
  const { language } = useApp();
  const t = abilityCopy[language];
  const p = pbtContent[language];
  return <section className={styles.guest}>
    <h2>{t.guest}</h2>
    <div>
      <span>{p.reading} <b>Lv. {guest.reading.level}</b></span>
      {guest.listening && <span>{p.listening} <b>Lv. {guest.listening.level}</b></span>}
      {guest.topik && <span>TOPIK II PBT <b>{gradeText(t, guest.topik.minGrade, guest.topik.maxGrade)}</b> · {t.assumption}</span>}
    </div>
    <p>{t.retained}</p>
  </section>;
}

function Estimate({ topik }: { topik: NonNullable<Abilities["topik"]> }) {
  const { language } = useApp();
  const t = abilityCopy[language];
  const [writing, setWriting] = useState("");
  const result = projection(topik, writing);
  const edited = useRef(false);

  return <section className={styles.estimate}>
    <div>
      <h2><ChartNoAxesColumn size={20} aria-hidden="true" />TOPIK II PBT · {t.estimate}</h2>
      <div className={styles.output} aria-live="polite" aria-atomic="true">
        <strong>{result ? gradeText(t, result.minGrade, result.maxGrade) : "—"}</strong>
        <span>{t.total} <b>{result ? result.minScore === result.maxScore ? result.minScore
          : `${result.minScore}–${result.maxScore}` : "—"}</b> / 300</span>
      </div>
      <div className={styles.track} aria-hidden="true">
        {result && <>
          <div style={{ width: `${result.maxScore / 3}%` }} />
          <div style={{ width: `${result.minScore / 3}%` }} />
        </>}
        {[0, ...thresholds, 300].map(cutoff =>
          <span key={cutoff} style={{ left: `${cutoff / 3}%` }}>{cutoff}</span>)}
      </div>
      <p className={styles.subtotal}>{t.sum} <b>{topik.scoreSum} / 200</b></p>
    </div>
    <div className={styles.control}>
      <div>
        <label htmlFor="writing-score">{t.writing}</label>
        <button type="button" disabled={!writing} onClick={() => {
          setWriting("");
          edited.current = false;
          track("reset");
        }}><RotateCcw size={14} aria-hidden="true" />{t.reset}</button>
      </div>
      <div className={styles.input}>
        <input id="writing-score" type="text" inputMode="numeric" autoComplete="off" placeholder="30–60" value={writing}
          aria-invalid={!result} aria-describedby="writing-help" onChange={event => {
            const value = event.target.value;
            setWriting(value);
            if (!edited.current && value && projection(topik, value)) {
              edited.current = true;
              track("writing");
            }
          }} />
        <span>/ 100</span>
      </div>
      <p id="writing-help">
        {!result ? <strong role="alert">{t.invalid}</strong> : !writing && <b>{t.assumption}</b>}
        {t.writingHelp}
      </p>
    </div>
    <p className={styles.note}>{t.caveat}</p>
  </section>;
}

function SkillCard({ section, skill }: { section: Section; skill: AbilitySummary }) {
  const { language } = useApp();
  const t = abilityCopy[language];
  const p = pbtContent[language];
  const reading = section === "reading";
  const Icon = reading ? BookOpen : Headphones;
  const delta = skill.level !== null && skill.initialLevel !== null ? skill.level - skill.initialLevel : null;
  return <article className={styles.card} data-section={section}>
    <div className={styles.cardHeading}>
      <h3><Icon size={19} aria-hidden="true" />{p[section]}</h3>
      {skill.band && <span>{t.difficulty} · {t[skill.band]}</span>}
    </div>
    {skill.level === null ? <p className={styles.pending}>
      {skill.answeredCount > 0 && <b className="block">{t.answers} · {skill.answeredCount}</b>}
      {t.incomplete}
    </p> : <>
      <div className={styles.current}>
        <strong><small>Lv.</small> {skill.level}</strong>
        {delta !== null && <span className={delta < 0 ? styles.down : delta > 0 ? styles.up : undefined}>
          <small>{t.change}</small>
          {delta > 0 ? <TrendingUp size={16} aria-hidden="true" /> : delta < 0 ? <TrendingDown size={16} aria-hidden="true" /> : null}
          {delta > 0 ? "+" : ""}{delta}
        </span>}
      </div>
      <div className={styles.meter} aria-hidden="true">
        <div style={{ width: `${skill.level}%` }} />
      </div>
      <dl className={styles.stats}>
        <div><dt>{t.initial}</dt><dd>{skill.initialLevel ?? "—"}</dd></div>
        <div><dt>{t.answers}</dt><dd>{skill.answeredCount}</dd></div>
        <div><dt>{t.score}</dt><dd>{skill.expectedScore ?? "—"} <small>/ 100</small></dd></div>
      </dl>
    </>}
    <div className={styles.cardFooter}>
      {skill.updatedAt && <time dateTime={skill.updatedAt}>{t.updated} {new Date(skill.updatedAt).toLocaleDateString(languageTag(language))}</time>}
      {skill.recommendedExamId &&
        <Link className="text-link" href={localizedPath(`/pbt?section=${section}#exam-${skill.recommendedExamId}`, language)}
          onClick={() => track(section)}>
          {reading ? t.readingPractice : t.listeningPractice}<ArrowRight size={16} aria-hidden="true" />
        </Link>}
    </div>
  </article>;
}
