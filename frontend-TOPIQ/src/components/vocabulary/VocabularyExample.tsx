"use client";

import { Info, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/app/providers";
import { trackEvent } from "@/lib/analytics";
import { vocabularyContent } from "@/lib/vocabulary/vocabulary-content";
import { VocabularyError, vocabularyRequest, type ExampleMeaning, type MeaningLanguage, type VocabularyExample } from "@/lib/vocabulary/vocabulary-api";
import type { ExampleAnalysis, ExampleAnalyzer, ExampleSegment } from "@/lib/vocabulary/vocabulary-analysis";
import { closeWithMotion } from "@/lib/modal-motion";

type Selection = ExampleSegment & { trigger: HTMLButtonElement; version: string; exampleNumber: number };

function ExampleHint({ label, message }: { label: string; message: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function show() {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setOpen(true);
  }

  function hideSoon() {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (document.activeElement !== trigger.current) setOpen(false);
    }, 150);
  }

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  useLayoutEffect(() => {
    if (!open) return;
    function position() {
      if (!trigger.current || !tooltip.current) return;
      const anchor = trigger.current.getBoundingClientRect();
      const panel = tooltip.current;
      panel.style.left = `${Math.max(12, Math.min(anchor.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 12))}px`;
      const top = anchor.top - panel.offsetHeight - 8;
      panel.style.top = `${Math.max(12, Math.min(top >= 12 ? top : anchor.bottom + 8, window.innerHeight - panel.offsetHeight - 12))}px`;
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !tooltip.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, message]);

  return <span className="vocabulary-dictionary-hint" onMouseEnter={show} onMouseLeave={hideSoon}>
    <button ref={trigger} type="button" className="vocabulary-hint-trigger" aria-label={label}
      aria-describedby={open ? id : undefined} onFocus={show} onBlur={() => setOpen(false)} onClick={show}>
      <Info size={16} aria-hidden="true" />
    </button>
    {open && createPortal(<div ref={tooltip} id={id} className="vocabulary-hint-tooltip" role="tooltip"
      onMouseEnter={show} onMouseLeave={hideSoon}>{message}</div>, document.body)}
  </span>;
}

function MeaningPopup({ wordId, selection, meaningLanguage, close, reload }: {
  wordId: string; selection: Selection; meaningLanguage: MeaningLanguage;
  close: () => void; reload: () => void;
}) {
  const { language } = useApp();
  const t = vocabularyContent[language];
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [data, setData] = useState<ExampleMeaning | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const requestClose = useCallback(() => {
    if (panel.current?.dataset.closing) return;
    closeWithMotion(panel.current, close);
  }, [close]);

  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError(null);
    const params = new URLSearchParams({ start: String(selection.start), end: String(selection.end),
      surface: selection.text, candidates: JSON.stringify(selection.candidates), version: selection.version, lang: meaningLanguage });
    void vocabularyRequest<ExampleMeaning>(`words/${wordId}/example-meaning/?${params}`, controller.signal)
      .then(result => {
        if (controller.signal.aborted || panel.current?.dataset.closing) return;
        setData(result);
        trackEvent("vocabulary_lookup_result", { meaning_language: meaningLanguage,
          example_number: selection.exampleNumber, result_count: result.entries.length });
      })
      .catch(cause => { if (!controller.signal.aborted) setError(cause); });
    return () => controller.abort();
  }, [wordId, selection, meaningLanguage, revision]);

  useLayoutEffect(() => {
    const popup = panel.current;
    if (!popup) return;
    function position() {
      if (!popup) return;
      const anchor = selection.trigger.getBoundingClientRect();
      const height = popup.getBoundingClientRect().height;
      popup.style.left = `${Math.max(12, Math.min(anchor.left, window.innerWidth - popup.offsetWidth - 12))}px`;
      const top = anchor.bottom + 8 + height <= window.innerHeight - 12 ? anchor.bottom + 8 : anchor.top - height - 8;
      popup.style.top = `${Math.max(12, Math.min(top, window.innerHeight - height - 12))}px`;
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !popup?.contains(event.target) && !selection.trigger.contains(event.target)) requestClose();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); requestClose(); }
    }
    position();
    closeButton.current?.focus({ preventScroll: true });
    const observer = new ResizeObserver(position);
    observer.observe(popup);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      if (popup.contains(document.activeElement) && selection.trigger.isConnected) selection.trigger.focus({ preventScroll: true });
    };
  }, [selection.trigger, requestClose]);

  const changed = error instanceof VocabularyError && error.code === "example_changed";
  const busy = error instanceof VocabularyError && error.status === 429;
  const disabled = error instanceof VocabularyError && error.code === "dictionary_disabled";
  return createPortal(<div ref={panel} className="vocabulary-dictionary-popup" role="dialog" aria-labelledby={titleId}>
    <div className="vocabulary-dictionary-heading">
      <strong id={titleId} lang="ko">{selection.text}</strong>
      <button ref={closeButton} type="button" className="vocabulary-dictionary-close" onClick={requestClose} aria-label={t.dictionaryClose}><X size={18} aria-hidden="true" /></button>
    </div>
    {error ? <div role="alert"><p>{disabled ? t.dictionaryPreparing : changed ? t.dictionaryChanged : busy ? t.dictionaryBusy : t.dictionaryError}</p>
      {!disabled && <button type="button" className="vocabulary-dictionary-link" onClick={changed ? reload : () => setRevision(value => value + 1)}>{changed ? t.dictionaryReload : t.retry}</button>}
    </div> : !data ? <p role="status">{t.dictionaryLoading}</p> : <div aria-live="polite">
      {!data.entries.length && <p>{t.dictionaryEmpty}</p>}
      {data.entries.map(entry => <section className="vocabulary-dictionary-entry" key={entry.id}>
        <h4 lang="ko">{entry.headword} <span>{entry.partOfSpeech}</span></h4>
        <ol>{entry.senses.map((sense, index) => <li key={index}>
          {sense.translation && <strong lang={meaningLanguage}>{sense.translation}</strong>}
          <p lang="ko">{sense.definition}</p>
          {sense.translatedDefinition ? <p lang={meaningLanguage}>{sense.translatedDefinition}</p>
            : !sense.translation && <p className="vocabulary-dictionary-note">{t.dictionaryMissingTranslation}</p>}
        </li>)}</ol>
      </section>)}
    </div>}
  </div>, document.body);
}

export default function VocabularyExamples({ wordId, examples, analyzer, meaningLanguage, reload }: {
  wordId: string; examples: VocabularyExample[]; analyzer: ExampleAnalyzer; meaningLanguage: MeaningLanguage; reload: () => void;
}) {
  const { language } = useApp();
  const t = vocabularyContent[language];
  const [results, setResults] = useState<PromiseSettledResult<ExampleAnalysis>[]>([]);
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  // A previous popup's exit animation may finish after another term was selected.
  const close = useCallback(() => setSelection(current => current === selection ? null : current), [selection]);

  useEffect(() => {
    const controller = new AbortController();
    setResults([]); setSelection(null);
    void Promise.allSettled(examples.map(async ({ korean }) => {
      const result = await analyzer.analyze(korean, controller.signal);
      if (result.segments.map(segment => segment.text).join("") !== korean) throw new VocabularyError("example_changed", 409);
      return result;
    })).then(analyses => { if (!controller.signal.aborted) setResults(analyses); });
    return () => controller.abort();
  }, [analyzer, examples, revision]);

  function selectWord(next: Selection) {
    setSelection(next);
    trackEvent("select_content", { content_type: "vocabulary_example_word", content_id: `example_${next.exampleNumber}`,
      meaning_language: meaningLanguage });
  }

  const failed = results.find(result => result.status === "rejected");
  const changed = failed?.reason instanceof VocabularyError && failed.reason.code === "example_changed";
  return <>
    <ol className="vocabulary-examples" aria-label={t.example}>
      {examples.map(({ korean, translations }, index) => {
        const result = results[index];
        const analysis = result?.status === "fulfilled" ? result.value : null;
        const translation = translations[meaningLanguage]?.trim();
        const exampleNumber = index + 1;
        return <li key={index} className="vocabulary-example">
          <div className="vocabulary-example-line">
            <p lang="ko" className="vocabulary-example-text">{analysis ? analysis.segments.map(segment => !segment.candidates.length ? segment.text
              : <button key={segment.start} type="button" className="vocabulary-example-word" aria-label={`${segment.text}: ${t.dictionaryLookup}`}
                  aria-haspopup="dialog" aria-expanded={selection?.exampleNumber === exampleNumber && selection.start === segment.start}
                  onClick={event => selectWord({ ...segment, trigger: event.currentTarget, version: analysis.version, exampleNumber })}>
                  {segment.text}
                </button>) : korean}</p>
            {index === 0 && analysis?.segments.some(segment => segment.candidates.length) &&
              <ExampleHint label={`${t.example}: ${t.dictionaryLookup}`} message={t.dictionaryHint} />}
          </div>
          <p className="vocabulary-example-translation" lang={translation ? meaningLanguage : undefined}>
            {translation || t.dictionaryMissingTranslation}
          </p>
        </li>;
      })}
    </ol>
    {failed ? <div className="vocabulary-dictionary-status" role="status">
      {changed ? t.dictionaryChanged : t.dictionaryError}{" "}
      <button type="button" className="vocabulary-dictionary-link" onClick={changed ? reload : () => setRevision(value => value + 1)}>{changed ? t.dictionaryReload : t.retry}</button>
    </div> : !results.length && <div className="vocabulary-dictionary-status" role="status">{t.analysisLoading}</div>}
    {selection && <MeaningPopup key={`${selection.exampleNumber}:${selection.start}:${meaningLanguage}`} wordId={wordId}
      selection={selection} meaningLanguage={meaningLanguage} close={close} reload={reload} />}
  </>;
}
