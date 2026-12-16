"use client";

import Link from "next/link";
import { ArrowLeft, Keyboard, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useApp } from "@/app/providers";
import { trackEvent } from "@/lib/analytics";
import { localizedPath } from "@/lib/locale-path";
import { bubbleRowIndex, bubbleRows as rows, commitBubbleDraft, matchBubbleWords, rowSize } from "@/lib/vocabulary/bubble-typing";
import { vocabularyContent } from "@/lib/vocabulary/vocabulary-content";
import { createBubbleAudio } from "./bubble-typing-audio";
import styles from "./BubbleTypingGame.module.css";

const duration = 30;
const level = { level_name: "bubble_typing" };

const copy = {
  ko: {
    back: "단어장",
    time: "남은 시간", lines: "완성한 줄", input: "단어 입력", placeholder: "여기에 첫 단어를 입력하세요",
    hint: "왼쪽부터 단어를 쳐 보세요. 네 단어를 다 치면 한 줄이 쫘르륵!",
    sound: "효과음", done: "시간 끝!", again: "다시 하기",
    result: (words: number) => `왁뿌볼 ${words}알을 터뜨렸어요.`,
  },
  en: {
    back: "Vocabulary",
    time: "Time left", lines: "Rows cleared", input: "Type in Korean", placeholder: "Type the first word here",
    hint: "Type the words from left to right. Finish all four for a ripple of pops!",
    sound: "Sound", done: "Time’s up!", again: "Play again",
    result: (words: number) => `You popped ${words} ${words === 1 ? "bubble" : "bubbles"}.`,
  },
  id: {
    back: "Kosakata",
    time: "Sisa waktu", lines: "Baris selesai", input: "Ketik dalam bahasa Korea", placeholder: "Ketik kata pertama di sini",
    hint: "Ketik kata dari kiri ke kanan. Selesaikan empat kata agar gelembung meletus beruntun!",
    sound: "Suara", done: "Waktu habis!", again: "Main lagi",
    result: (words: number) => `Kamu memecahkan ${words} gelembung.`,
  },
  zh: {
    back: "单词本",
    time: "剩余时间", lines: "已完成行数", input: "输入韩语单词", placeholder: "在这里输入第一个单词",
    hint: "从左往右输入单词。打完四个单词，整排泡泡就会接连爆开！",
    sound: "音效", done: "时间到！", again: "再玩一次",
    result: (words: number) => `你打破了 ${words} 个泡泡。`,
  },
  vi: {
    back: "Sổ từ vựng",
    time: "Thời gian còn lại", lines: "Số hàng đã xong", input: "Gõ từ tiếng Hàn", placeholder: "Gõ từ đầu tiên vào đây",
    hint: "Gõ các từ từ trái sang phải. Gõ đủ bốn từ để làm nổ cả hàng bong bóng!",
    sound: "Âm thanh", done: "Hết giờ!", again: "Chơi lại",
    result: (words: number) => `Bạn đã làm nổ ${words} bong bóng.`,
  },
};

function BubbleTray({ words, active, ripple = false }: {
  words: readonly string[]; active: number; ripple?: boolean;
}) {
  return <ol className={ripple ? `${styles.tray} ${styles.rippleTray}` : styles.tray}
    data-ripple={ripple} aria-hidden={ripple || undefined} lang="ko">
    {words.map((word, index) => <li key={word} className={styles.slot}
      data-state={index < active ? "popped" : index === active ? "active" : "waiting"}
      aria-current={!ripple && index === active ? "step" : undefined}>
      <span className={styles.ball} aria-hidden="true"><span className={styles.face} /></span>
      <span className={styles.word}>{word}</span>
    </li>)}
  </ol>;
}

export default function BubbleTypingGame() {
  const { language } = useApp();
  const t = copy[language];
  const [phase, setPhase] = useState<"ready" | "playing" | "finished">("ready");
  const [firstRow, setFirstRow] = useState(0);
  const [hits, setHits] = useState(0);
  const [remaining, setRemaining] = useState(duration);
  const [rippleRow, setRippleRow] = useState<number | null>(null);
  const [mistake, setMistake] = useState(false);
  const [muted, setMuted] = useState(false);
  const game = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const prefixMeasure = useRef<HTMLSpanElement>(null);
  const composing = useRef(false);
  const trimFrame = useRef<number | null>(null);
  const audio = useRef<ReturnType<typeof createBubbleAudio> | null>(null);
  const round = useRef({ hits: 0, deadline: 0, consumed: 0, finished: false });
  const cleared = Math.floor(hits / rowSize);
  const rowIndex = bubbleRowIndex(firstRow, hits);
  const active = hits % rowSize;
  const ready = phase === "ready";

  useEffect(() => {
    const viewport = window.visualViewport;
    const element = game.current;
    if (!viewport || !element) return;
    // A mobile keyboard can shrink the visual viewport alone. Leave pinch zoom to the browser.
    const fitToKeyboard = () => {
      element.style.setProperty("--bubble-viewport-height", viewport.scale === 1 ? `${viewport.height}px` : "");
    };
    fitToKeyboard();
    viewport.addEventListener("resize", fitToKeyboard);
    return () => viewport.removeEventListener("resize", fitToKeyboard);
  }, []);

  useEffect(() => {
    const sound = createBubbleAudio();
    audio.current = sound;
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
    return () => {
      sound.dispose();
      if (trimFrame.current !== null) window.cancelAnimationFrame(trimFrame.current);
    };
  }, []);

  function finish() {
    const state = round.current;
    if (state.finished) return;
    state.finished = true;
    setPhase("finished");
    setRemaining(0);
    trackEvent("level_end", { ...level, score: state.hits, rows_cleared: Math.floor(state.hits / rowSize) });
  }

  useEffect(() => {
    if (phase !== "playing") return;
    function tick() {
      const left = Math.ceil((round.current.deadline - Date.now()) / 1000);
      if (left <= 0) finish();
      else setRemaining(left);
    }
    const interval = window.setInterval(tick, 125);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [phase]);

  useEffect(() => {
    if (rippleRow === null) return;
    const id = window.setTimeout(() => setRippleRow(null), 440);
    return () => window.clearTimeout(id);
  }, [rippleRow]);

  function hidePrefix(field: HTMLInputElement, prefix: string) {
    const measure = prefixMeasure.current;
    if (!measure || measure.textContent === prefix) return;
    measure.textContent = prefix;
    field.style.setProperty("--scored-width", `${measure.getBoundingClientRect().width}px`);
  }

  function checkInput(field: HTMLInputElement, isComposing: boolean) {
    const state = round.current;
    if (state.finished) return;
    const text = field.value;
    if (!state.deadline) {
      if (!text.trim()) return;
      state.deadline = Date.now() + duration * 1000;
      setPhase("playing");
      audio.current?.unlock();
      trackEvent("level_start", level);
    }
    if (Date.now() >= state.deadline) { finish(); return; }

    const match = matchBubbleWords(text, state.consumed, state.hits, firstRow);
    for (let count = state.hits + 1; count <= match.hits; count++) {
      const complete = count % rowSize === 0;
      audio.current?.play(complete);
      if (complete) setRippleRow(bubbleRowIndex(firstRow, count - 1));
    }
    state.consumed = match.consumed;
    state.hits = match.hits;
    setHits(match.hits);
    setMistake(!isComposing && !match.target.normalize("NFD").startsWith(match.draft.normalize("NFD")));

    // Keep the native IME range and caret intact until its final input has arrived.
    const normalized = text.normalize("NFC");
    const prefixLength = normalized.length - match.draft.length;
    hidePrefix(field, normalized.slice(0, prefixLength));
    if (trimFrame.current !== null) window.cancelAnimationFrame(trimFrame.current);
    if (prefixLength && !isComposing) {
      trimFrame.current = window.requestAnimationFrame(() => {
        trimFrame.current = null;
        if (composing.current || round.current !== state || field.value !== text) return;
        commitBubbleDraft(field, match.draft);
        state.consumed = 0;
        hidePrefix(field, "");
      });
    }
  }

  function replay() {
    round.current = { hits: 0, deadline: 0, consumed: 0, finished: false };
    setFirstRow((firstRow + 1 + Math.floor(Math.random() * (rows.length - 1))) % rows.length);
    setHits(0);
    setRemaining(duration);
    setMistake(false);
    setRippleRow(null);
    // Reveal the field within the replay gesture so mobile keyboards can reopen.
    flushSync(() => setPhase("ready"));
    if (input.current) {
      input.current.value = "";
      hidePrefix(input.current, "");
      composing.current = false;
      input.current.focus();
    }
  }

  return <div className={styles.game} ref={game}>
    <div className={styles.topbar}>
      <Link className={styles.back} href={localizedPath("/vocabulary", language)}>
        <ArrowLeft size={16} aria-hidden="true" />{t.back}
      </Link>
      <button className={styles.sound} type="button" aria-pressed={!muted} onClick={() => {
        audio.current?.setMuted(!muted);
        setMuted(!muted);
        if (phase !== "finished") input.current?.focus({ preventScroll: true });
      }}>{muted ? <VolumeX size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}{t.sound}</button>
    </div>
    <section className={styles.cabinet} aria-label={vocabularyContent[language].bubbleTyping}>
      <div className={styles.stats}>
        <div className={styles.stat}><span>{t.time}</span><strong role="timer">0:{String(remaining).padStart(2, "0")}</strong></div>
        <div className={styles.stat}><span>{t.lines}</span><strong>{cleared}</strong></div>
      </div>
      <div className={styles.stage}>
        <BubbleTray words={rows[rowIndex]} active={active} />
        {rippleRow !== null && <BubbleTray key={rippleRow} words={rows[rippleRow]} active={rowSize} ripple />}
      </div>
      <div className={styles.controls} hidden={phase === "finished"}>
        <label className={styles.inputLabel} htmlFor="bubble-input">{t.input}</label>
        <div className={styles.inputWrap} data-error={mistake}>
          <Keyboard size={19} aria-hidden="true" />
          <div className={styles.inputViewport}>
            <span ref={prefixMeasure} className={styles.prefixMeasure} aria-hidden="true" />
            <input id="bubble-input" ref={input} lang="ko" autoComplete="off" autoCorrect="off" autoCapitalize="none"
              spellCheck={false} placeholder={ready ? t.placeholder : ""}
              readOnly={phase === "finished"} aria-invalid={mistake} aria-describedby={ready ? "bubble-hint" : undefined}
              onPointerDown={() => audio.current?.unlock()} onKeyDown={() => audio.current?.unlock()}
              onCompositionStart={() => { composing.current = true; }}
              onInput={event => checkInput(event.currentTarget, composing.current || (event.nativeEvent as InputEvent).isComposing)}
              onCompositionEnd={event => { composing.current = false; checkInput(event.currentTarget, false); }}
              onPaste={event => event.preventDefault()} onDrop={event => event.preventDefault()} />
          </div>
        </div>
        {ready && <p id="bubble-hint" className={styles.hint}>{t.hint}</p>}
      </div>
      {phase === "finished" && <div className={styles.result}>
        <div role="status"><h2>{t.done}</h2><p>{t.result(hits)}</p></div>
        <button className={styles.replay} type="button" onClick={replay}><RotateCcw size={16} aria-hidden="true" />{t.again}</button>
      </div>}
    </section>
  </div>;
}
