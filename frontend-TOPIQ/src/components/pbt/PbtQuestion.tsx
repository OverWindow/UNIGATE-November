"use client";

import { Fragment } from "react";
import { useApp } from "@/app/providers";
import { answerText, type Answer, type Question } from "@/lib/exam/pbt-api";
import { pbtContent } from "@/lib/exam/pbt-content";
import SentenceOrderQuestion from "./SentenceOrderQuestion";

function Highlight({ text, highlight }: { text: string; highlight: string }) {
  if (!highlight || !text.includes(highlight)) return <>{text}</>;
  return <>{text.split(highlight).map((part, i) => <Fragment key={i}>{i > 0 && <u>{highlight}</u>}{part}</Fragment>)}</>;
}

export function QuestionMaterial({ question }: { question: Question }) {
  const { language } = useApp();
  const t = pbtContent[language];
  return <>
    {question.auxiliary && <div className="pbt-auxiliary" lang="ko">{question.auxiliary}</div>}
    {question.materialUrl ? <img className="pbt-material-image" src={question.materialUrl} lang={question.passage ? "ko" : undefined} alt={question.passage || t.material} />
      : question.passage && <div className="pbt-passage" lang="ko"><Highlight text={question.passage} highlight={question.highlight} /></div>}
  </>;
}

export default function PbtQuestion({ question, onAnswer, disabled, shared = false, review = false }: {
  question: Question; onAnswer?: (position: number, answer: Answer) => void; disabled?: boolean; shared?: boolean; review?: boolean;
}) {
  const { language } = useApp();
  const t = pbtContent[language];
  const ordering = question.answerMode === "sentence_order";
  const hasMaterial = !shared && !!(question.passage || question.auxiliary || question.materialUrl);
  const split = !review && hasMaterial && (!!question.materialUrl || question.passage.length > 180);
  return <article className={`pbt-question${split ? " pbt-question-split" : ""}`}>
    <h2 lang="ko"><span className="pbt-question-number">{question.position}</span>{question.prompt}</h2>
    {ordering ? <SentenceOrderQuestion question={question} disabled={disabled} review={review} onChange={order => onAnswer?.(question.position, { selectedOrder: order })} /> : <div className="pbt-question-body">
      {hasMaterial && <div className="pbt-question-material"><QuestionMaterial question={question} /></div>}
      <div className="pbt-question-answer">
        {shared && question.highlight && !question.passage.includes(question.highlight) && <p lang="ko"><u>{question.highlight}</u></p>}
        <fieldset className={`pbt-choices ${Object.keys(question.visuals).length ? "pbt-visual-choices" : ""}`} disabled={disabled || review}>
          <legend className="sr-only" lang="ko">{question.position}. {question.prompt}</legend>
          {question.choices.map((choice, i) => {
            const number = i + 1;
            return <label key={number} className={`pbt-choice ${question.selectedOption === number ? "is-selected" : ""} ${review && question.correctAnswer === number ? "is-correct" : ""} ${review && question.selectedOption === number && !question.isCorrect ? "is-wrong" : ""}`}>
              <input type="radio" name={`question-${question.position}`} value={number} checked={question.selectedOption === number} onChange={() => onAnswer?.(question.position, { selectedOption: number })} />
              <span className="pbt-choice-number">{["①", "②", "③", "④"][i]}</span><span className="pbt-choice-content" lang={question.visuals[number] ? undefined : "ko"}>
                {question.visuals[number] ? <img src={question.visuals[number]} alt={`${t.choice} ${number}`} /> : choice}
              </span>{review && question.correctAnswer === number && <span className="pbt-correct-label">{t.correct}</span>}
            </label>;
          })}
        </fieldset>
      </div>
    </div>}
    {review && <div className="pbt-explanation">
      <p><strong>{t.yourAnswer}: {ordering ? answerText(question) : question.selectedOption ?? t.noAnswer}</strong><span>{t.correct}: {ordering ? question.correctOrder?.join(" → ") : question.correctAnswer}</span></p>
      {question.stats && <dl className="pbt-item-stats">
        <div><dt>{t.correctRate}</dt><dd>{question.stats.correctRate === null ? t.noResponses
          : (question.stats.correctRate / 100).toLocaleString(language, { style: "percent", maximumFractionDigits: 2 })}</dd></div>
        <div><dt>{t.responseCount}</dt><dd>{question.stats.responseCount.toLocaleString(language)}</dd></div>
        {question.stats.irtDifficulty != null && <div><dt>{t.difficulty}</dt><dd>{question.stats.irtDifficulty.toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd></div>}
      </dl>}
      <h3>{t.explanation}</h3><div lang="ko">{question.explanation}</div>
      {question.transcript && <details><summary>{t.transcript}</summary><p lang="ko">{question.transcript}</p></details>}
    </div>}
  </article>;
}
