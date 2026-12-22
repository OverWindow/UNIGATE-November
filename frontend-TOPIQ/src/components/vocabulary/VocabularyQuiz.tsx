"use client";

import Link from "next/link";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/app/providers";
import { getVocabularyAnswer, VocabularyError, vocabularyRequest, type MeaningLanguage, type VocabularyAnswer,
  type VocabularyQuestion, type VocabularyQuiz as QuizData } from "@/lib/vocabulary/vocabulary-api";
import { defaultMeaningLanguage, vocabularyContent } from "@/lib/vocabulary/vocabulary-content";
import { localizedPath } from "@/lib/locale-path";

export default function VocabularyQuiz({ id }: { id: string }) {
  const { language, user, status, isTestEnvironment } = useApp();
  const access = user?.isDemo ? "demo" : user?.plusEndsAt;
  const t = vocabularyContent[language];
  const [data, setData] = useState<QuizData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [questions, setQuestions] = useState<VocabularyQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answer, setAnswer] = useState<VocabularyAnswer | null>(null);
  const [wrong, setWrong] = useState<VocabularyQuestion[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<unknown>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<MeaningLanguage | null>(null);
  const meaningLanguage = selectedLanguage ?? defaultMeaningLanguage(language);
  const submission = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLElement>(null);

  useEffect(() => {
    setData(null); setError(null); setQuestions([]); setIndex(0); setSelected(null);
    setAnswer(null); setWrong([]); setReviewing(false); setCheckError(null); setChecking(false);
    if (status === "loading") return;
    if (!/^[1-9]\d{0,18}$/.test(id)) {
      setError(new VocabularyError("not_found", 404));
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => vocabularyRequest<QuizData>(`sets/${id}/questions/`, controller.signal))
      .then(result => {
        if (!controller.signal.aborted) { setData(result); setQuestions(result.questions); }
      }).catch(cause => { if (!controller.signal.aborted) setError(cause); });
    return () => { controller.abort(); submission.current?.abort(); submission.current = null; };
  }, [id, revision, status, user?.id, access]);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [index, questions]);

  useEffect(() => {
    if (!answer) return;
    feedback.current?.focus({ preventScroll: true });
    feedback.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  }, [answer]);

  const question = questions[index];
  const isCorrect = selected === answer?.correctAnswer;
  const finished = questions.length > 0 && index === questions.length;
  const changed = checkError instanceof VocabularyError && [404, 409].includes(checkError.status);

  async function check() {
    if (selected === null || !question || answer || submission.current || changed) return;
    const controller = new AbortController();
    submission.current = controller;
    setChecking(true); setCheckError(null);
    try {
      const result = await getVocabularyAnswer(id, question, controller.signal);
      if (controller.signal.aborted) return;
      setAnswer(result);
      if (selected !== result.correctAnswer) setWrong(previous => [...previous, question]);
    } catch (cause) {
      if (!controller.signal.aborted) setCheckError(cause);
    } finally {
      if (submission.current === controller) { submission.current = null; setChecking(false); }
    }
  }

  function next() {
    setIndex(value => value + 1); setSelected(null); setAnswer(null); setCheckError(null);
  }

  function retryWrong() {
    setQuestions(wrong); setWrong([]); setIndex(0); setSelected(null); setAnswer(null);
    setCheckError(null); setReviewing(true);
  }

  if (error instanceof VocabularyError && error.code === "plus_required") return <div className="page-container vocabulary-status">
    <p>{t.plusRequired}</p>
    {!isTestEnvironment && <Link className="button button-primary" href={localizedPath("/plans", language)}>{t.viewPlus}</Link>}
  </div>;
  return <div className="page-container vocabulary-quiz">
    <header className="vocabulary-quiz-header">
      <h1>{t.quizTitle}</h1>
      {!error && data && question && <div className="vocabulary-quiz-progress">
        <span>{reviewing ? t.reviewing : t.question} <strong>{index + 1} / {questions.length}</strong></span>
        <div className="vocabulary-quiz-progress-track" role="progressbar" aria-label={t.quizTitle} aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={index}>
          <span style={{ width: `${index / questions.length * 100}%` }} />
        </div>
      </div>}
    </header>
    {error ? <div className="vocabulary-status" role="alert">
      <p>{error instanceof VocabularyError && error.status === 404 ? t.notFound : t.quizError}</p>
      <button className="button vocabulary-secondary" onClick={() => setRevision(value => value + 1)}>{t.retry}</button>
    </div> : !data ? <p className="vocabulary-status" role="status">{t.quizLoading}</p>
      : !questions.length ? <div className="vocabulary-status"><p>{t.quizEmpty}</p><Link className="button vocabulary-secondary" href={localizedPath(`/vocabulary/sets/${id}`, language)}>{t.browse}</Link></div>
      : finished ? <section className="vocabulary-quiz-result" aria-labelledby="quiz-result">
        <h2 id="quiz-result" ref={heading} tabIndex={-1}>{reviewing ? t.reviewResult : t.quizResult}</h2>
        <p className="vocabulary-quiz-score"><strong>{questions.length - wrong.length}</strong> / {questions.length}<span>{t.correctCount}</span></p>
        {!wrong.length && <p>{t.allCorrect}</p>}
        <div className="vocabulary-quiz-actions">
          {!!wrong.length && <button className="button button-primary" onClick={retryWrong}><RotateCcw size={16} aria-hidden="true" /> {t.retryWrong} ({wrong.length})</button>}
          <button className="button vocabulary-secondary" onClick={() => setRevision(value => value + 1)}>{t.quizRestart}</button>
          <Link className="button vocabulary-secondary" href={localizedPath(`/vocabulary/sets/${id}`, language)}>{t.browse}</Link>
        </div>
      </section> : <>
        {!reviewing && questions.length < data.wordCount && <p className="vocabulary-quiz-note">{t.quizPartial}</p>}
        <form className="vocabulary-quiz-card" onSubmit={event => { event.preventDefault(); void check(); }}>
          <h2 ref={heading} tabIndex={-1} className="vocabulary-quiz-instruction" lang="ko">{question.instruction}</h2>
          <p className="vocabulary-quiz-stem" lang="ko">{question.stem}</p>
          <fieldset className="vocabulary-quiz-choices" disabled={checking || !!answer || changed}>
            <legend className="sr-only">{t.yourAnswer}</legend>
            {question.choices.map((choice, position) => {
              const option = position + 1;
              const correct = answer?.correctAnswer === option;
              const incorrect = !!answer && selected === option && !correct;
              return <label key={`${question.id}:${option}`} className={`vocabulary-quiz-choice${correct ? " is-correct" : incorrect ? " is-incorrect" : ""}`}>
                <input type="radio" name="quiz-choice" value={option} checked={selected === option} onChange={() => setSelected(option)} />
                <span className="vocabulary-quiz-option-number" aria-hidden="true">{option}</span><span lang="ko">{choice}</span>
                {(correct || incorrect) && <span className="sr-only">{correct ? t.correctAnswer : t.yourAnswer}</span>}
              </label>;
            })}
          </fieldset>
          {checkError != null && <div className="vocabulary-quiz-error" role="alert"><p>{changed ? t.questionChanged : t.checkError}</p>
            {changed && <button type="button" className="button vocabulary-secondary" onClick={() => setRevision(value => value + 1)}>{t.quizRestart}</button>}
          </div>}
          <div aria-live="polite">
            {answer && <section ref={feedback} tabIndex={-1} aria-labelledby="quiz-correct-answer quiz-explanation" className={`vocabulary-quiz-feedback${isCorrect ? " is-correct" : ""}`}>
              {isCorrect && <h3>{t.correct}</h3>}
              <div className="vocabulary-quiz-answer-details">
                <div><h4 id="quiz-correct-answer">{t.correctAnswer}</h4><p lang="ko">{answer.correctAnswer}. {question.choices[answer.correctAnswer - 1]}</p></div>
                <div><h4 id="quiz-explanation">{t.explanation}</h4><p lang="ko">{answer.explanation}</p></div>
              </div>
              <div className="vocabulary-toolbar"><strong lang="ko">{answer.word.korean}</strong>
                <label>{t.meaningLanguage}<select value={meaningLanguage} onChange={event => setSelectedLanguage(event.target.value as MeaningLanguage)}>
                  <option value="en" lang="en">English</option><option value="vi" lang="vi">Tiếng Việt</option><option value="ja" lang="ja">日本語</option>
                  <option value="zh-Hans" lang="zh-Hans">中文（简体）</option><option value="id" lang="id">Bahasa Indonesia</option>
                </select></label>
              </div>
              <p lang={answer.word.meanings[meaningLanguage]?.trim() ? meaningLanguage : undefined}>{answer.word.meanings[meaningLanguage]?.trim() || t.missingMeaning}</p>
            </section>}
          </div>
          <div className="vocabulary-quiz-bottom-bar">
            <div className="page-container vocabulary-quiz-actions">
              {answer ? <button type="button" className="button button-primary" onClick={next}>{index === questions.length - 1 ? t.showResult : t.next}<ArrowRight size={16} aria-hidden="true" /></button>
                : <button type="submit" className="button button-primary" disabled={selected === null || checking || changed}>{checking ? t.checking : t.checkAnswer}</button>}
            </div>
          </div>
        </form>
      </>}
  </div>;
}
