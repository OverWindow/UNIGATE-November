"use client";

import { ArrowLeft, Pause, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/app/providers";
import { trackEvent } from "@/lib/analytics";
import { localizedPath } from "@/lib/locale-path";
import {
  APPROACH_SECONDS, CHART, glyphForKey, HIT_WINDOW, judgeHit, keyLabelForGlyph, LANES, parseSavedGlyphs,
} from "@/lib/vocabulary/typing-rhythm";
import TypingRhythmSettings from "./TypingRhythmSettings";
import styles from "./TypingRhythmGame.module.css";

const copy = {
  ko: {
    title: "한글 리듬 타자", back: "단어장", start: "게임 시작", loading: "음원 여는 중…",
    hint: "자모 타일이 아래쪽의 빈 테두리와 딱 겹칠 때 해당 키를 누르거나 패드를 탭하세요.",
    score: "점수", combo: "콤보", best: "최고 콤보", hits: "맞힌 노트",
    pause: "일시정지", paused: "잠시 멈춤", resume: "계속하기", done: "연주 완료!", again: "다시 연주",
    error: "음원을 재생할 수 없어요.", retry: "다시 시도", ready: "박자를 들어보세요",
    perfect: "정확해요!", early: "조금 빨라요", late: "조금 늦어요", miss: "놓쳤어요",
  },
  en: {
    title: "Hangul Rhythm Typing", back: "Vocabulary", start: "Start game", loading: "Loading track…",
    hint: "Press the key or tap its pad when the falling tile lines up exactly with the outline at the bottom.",
    score: "Score", combo: "Combo", best: "Best combo", hits: "Notes hit",
    pause: "Pause", paused: "Paused", resume: "Resume", done: "Track complete!", again: "Play again",
    error: "The track could not be played.", retry: "Try again", ready: "Listen for the beat",
    perfect: "Perfect!", early: "A little early", late: "A little late", miss: "Miss",
  },
  id: {
    title: "Ketik Irama Hangeul", back: "Kosakata", start: "Mulai bermain", loading: "Memuat lagu…",
    hint: "Saat ubin huruf tepat bertumpuk dengan bingkai di bawah, tekan tombolnya atau ketuk pad.",
    score: "Skor", combo: "Kombo", best: "Kombo terbaik", hits: "Not tepat",
    pause: "Jeda", paused: "Dijeda", resume: "Lanjutkan", done: "Lagu selesai!", again: "Main lagi",
    error: "Lagu tidak dapat diputar.", retry: "Coba lagi", ready: "Dengarkan iramanya",
    perfect: "Pas sekali!", early: "Terlalu cepat", late: "Terlalu lambat", miss: "Terlewat",
  },
  zh: {
    title: "韩文节奏打字", back: "单词本", start: "开始游戏", loading: "正在加载音乐…",
    hint: "当下落的字母方块与底部的空框完全重合时，按下对应按键或轻触屏幕上的按键。",
    score: "得分", combo: "连击", best: "最高连击", hits: "命中音符",
    pause: "暂停", paused: "已暂停", resume: "继续", done: "演奏结束！", again: "再玩一次",
    error: "无法播放音乐。", retry: "重试", ready: "听听节拍",
    perfect: "完美！", early: "稍快", late: "稍慢", miss: "错过了",
  },
  vi: {
    title: "Gõ Hangul theo nhịp", back: "Sổ từ vựng", start: "Bắt đầu", loading: "Đang tải nhạc…",
    hint: "Khi ô chữ rơi xuống vừa khớp với khung trống bên dưới, hãy nhấn phím tương ứng hoặc chạm vào ô phím trên màn hình.",
    score: "Điểm", combo: "Combo", best: "Combo cao nhất", hits: "Nốt trúng",
    pause: "Tạm dừng", paused: "Đã tạm dừng", resume: "Tiếp tục", done: "Hết bài!", again: "Chơi lại",
    error: "Không phát được nhạc.", retry: "Thử lại", ready: "Lắng nghe nhịp",
    perfect: "Chuẩn!", early: "Hơi sớm", late: "Hơi muộn", miss: "Trượt",
  },
};

type Phase = "ready" | "loading" | "playing" | "paused" | "done" | "error";
type HitTiming = "perfect" | "early" | "late";
type Feedback = HitTiming | "miss" | "ready";
const trackName = "Pixel Party";
const level = { level_name: "typing_rhythm", track_name: trackName };
const glyphStorageKey = "topiq.typing-rhythm.glyphs";
const newRound = () => ({
  next: 0, hits: 0, combo: 0, best: 0, score: 0, started: false, finished: false,
  feedback: "ready" as Feedback, feedbackUntil: CHART[0].time - 0.6,
  lane: -1, flashUntil: 0, hitTiming: null as HitTiming | null,
});

function skipExpired(round: ReturnType<typeof newRound>, time: number) {
  while (round.next < CHART.length && CHART[round.next].time + HIT_WINDOW < time) {
    round.feedbackUntil = CHART[round.next].time + HIT_WINDOW + 0.42;
    round.next++;
    round.combo = 0;
    round.feedback = "miss";
  }
}

function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function TypingRhythmGame() {
  const { language } = useApp();
  const t = copy[language];
  const audio = useRef<HTMLAudioElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const actionButton = useRef<HTMLButtonElement>(null);
  const round = useRef(newRound());
  const [view, setView] = useState(newRound);
  const [phase, setPhase] = useState<Phase>("ready");
  const [now, setNow] = useState(0);
  const [duration, setDuration] = useState(124.094);
  const [glyphs, setGlyphs] = useState<readonly string[]>(() => LANES.map(lane => lane.glyph));

  useEffect(() => {
    try {
      setGlyphs(parseSavedGlyphs(localStorage.getItem(glyphStorageKey)));
    } catch { /* Storage can be unavailable in private browsing. */ }
  }, []);

  function saveGlyphs(next: string[]) {
    if (next.every((glyph, index) => glyph === glyphs[index])) return;
    setGlyphs(next);
    try {
      localStorage.setItem(glyphStorageKey, JSON.stringify(next));
    } catch { /* Keep the selection for this session. */ }
    trackEvent("rhythm_glyphs_change", {
      ...level, layout_type: next.every((glyph, index) => glyph === LANES[index].glyph) ? "default" : "custom",
    });
  }

  useEffect(() => {
    if (phase === "paused" || phase === "done" || phase === "error") {
      actionButton.current?.focus({ preventScroll: true });
    }
  }, [phase]);

  useEffect(() => {
    const player = audio.current;
    const hide = () => { if (document.hidden) player?.pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      player?.pause();
    };
  }, []);

  const press = useCallback((lane: number) => {
    const player = audio.current;
    if (!player || player.paused || player.ended || !round.current.started) return;
    const state = round.current;
    const time = player.currentTime;
    skipExpired(state, time);
    state.lane = lane;
    state.flashUntil = time + 0.18;
    state.hitTiming = null;
    const note = CHART[state.next];
    const delta = note ? time - note.time : Infinity;
    const grade = judgeHit(delta);
    if (note && grade) {
      state.next++;
      state.feedbackUntil = time + 0.42;
      if (note.lane === lane) {
        state.hits++;
        state.combo++;
        state.best = Math.max(state.best, state.combo);
        state.score += grade === "perfect" ? 100 : 60;
        state.hitTiming = grade === "perfect" ? "perfect" : delta < 0 ? "early" : "late";
        state.feedback = state.hitTiming;
      } else {
        state.combo = 0;
        state.feedback = "miss";
      }
    }
    setNow(time);
    setView({ ...state });
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;
    function keydown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const glyph = glyphForKey(event.code, event.shiftKey);
      if (!glyph) return;
      const lane = glyphs.indexOf(glyph);
      if (lane < 0) return;
      event.preventDefault();
      press(lane);
    }
    let frame = 0;
    function draw() {
      const player = audio.current;
      if (!player) return;
      const time = player.currentTime;
      const state = round.current;
      const next = state.next;
      skipExpired(state, time);
      if (next !== state.next) setView({ ...state });
      setNow(time);
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    window.addEventListener("keydown", keydown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", keydown);
    };
  }, [glyphs, phase, press]);

  async function play() {
    const player = audio.current;
    if (!player || phase === "playing" || phase === "loading") return;
    if (phase !== "paused") {
      round.current = newRound();
      setView({ ...round.current });
      setNow(0);
      if (player.error) player.load();
      player.currentTime = 0;
    }
    setPhase("loading");
    try {
      await player.play();
    } catch (error) {
      if (audio.current !== player) return;
      if (error instanceof DOMException && error.name === "AbortError") {
        setPhase(round.current.started ? "paused" : "ready");
      } else {
        setPhase("error");
      }
    }
  }

  function playing() {
    const state = round.current;
    if (!state.started) {
      state.started = true;
      trackEvent("level_start", level);
    }
    setPhase("playing");
    board.current?.focus({ preventScroll: true });
  }

  function finish() {
    const state = round.current;
    if (!state.started || state.finished) return;
    state.finished = true;
    skipExpired(state, Infinity);
    setNow(audio.current?.currentTime ?? duration);
    setView({ ...state });
    setPhase("done");
    trackEvent("level_end", { ...level, score: state.score, notes_hit: state.hits, max_combo: state.best });
  }

  const inPlay = phase === "playing";
  const showBoard = inPlay || phase === "paused";
  const title = phase === "done" ? t.done : phase === "paused" ? t.paused : phase === "error" ? t.error : trackName;
  const action = phase === "done" ? t.again : phase === "paused" ? t.resume : phase === "error" ? t.retry : phase === "loading" ? t.loading : t.start;

  return <section className={styles.shell} aria-labelledby="rhythm-title">
    <audio ref={audio} src="/audio/pixel-party.mp3" preload="metadata" onPlaying={playing} onEnded={finish}
      onLoadedMetadata={event => {
        const length = event.currentTarget.duration;
        if (Number.isFinite(length)) setDuration(length);
      }}
      onPause={event => {
        if (round.current.started && !round.current.finished && !event.currentTarget.ended && !event.currentTarget.error) {
          setPhase("paused");
        }
      }}
      onError={() => setPhase("error")} />
    <div className={styles.topline}>
      <Link href={localizedPath("/vocabulary", language)}><ArrowLeft size={16} aria-hidden="true" />{t.back}</Link>
      <div className={styles.tools}>
        {inPlay && <button type="button" onClick={() => audio.current?.pause()}><Pause size={15} aria-hidden="true" />{t.pause}</button>}
        <TypingRhythmSettings language={language} glyphs={glyphs} disabled={phase === "loading"}
          onOpen={() => {
            if (inPlay) audio.current?.pause();
            trackEvent("rhythm_settings_open", level);
          }} onSave={saveGlyphs} />
      </div>
    </div>
    <h1 id="rhythm-title" className="sr-only">{t.title}</h1>
    <dl className={styles.hud}>
      <div><dt>{t.score}</dt><dd>{view.score}</dd></div>
      <div><dt>{t.combo}</dt><dd>{view.combo}</dd></div>
      <div><dt>{t.best}</dt><dd>{view.best}</dd></div>
    </dl>
    <div className={styles.board} ref={board} tabIndex={-1}>
      <div className={styles.track} aria-hidden="true">
        {glyphs.map((_, i) => <span key={i} className={styles.lane} data-lane={i} />)}
        {glyphs.map((_, i) => <span key={i} className={styles.target} data-lane={i}
          style={{ left: `${(i + 0.5) * 25}%` }}
          data-result={inPlay && view.lane === i && now < view.flashUntil ? view.hitTiming ?? undefined : undefined} />)}
        {showBoard && CHART.slice(view.next).map((note, index) => {
          const remaining = note.time - now;
          if (remaining > APPROACH_SECONDS) return null;
          return <span key={view.next + index} data-lane={note.lane} className={styles.note}
            style={{ left: `${(note.lane + 0.5) * 25}%`, top: `${100 * (1 - remaining / APPROACH_SECONDS)}%` }}>
            {glyphs[note.lane]}
          </span>;
        })}
      </div>
      {inPlay && now < view.feedbackUntil && <div className={styles.feedback} data-result={view.feedback}>{t[view.feedback]}</div>}
      <div className={styles.pads}>
        {glyphs.map((glyph, i) => {
          const key = keyLabelForGlyph(glyph);
          return <button key={i} type="button" data-lane={i} disabled={!inPlay}
            className={`${styles.pad} ${view.lane === i && now < view.flashUntil ? styles.activePad : ""}`}
            aria-label={`${glyph} (${key})`}
            onPointerDown={event => { if (event.button === 0) press(i); }}
            onClick={event => { if (event.detail === 0) press(i); }}>
            <strong lang="ko">{glyph}</strong><kbd>{key}</kbd>
          </button>;
        })}
      </div>
      {!inPlay && <div className={styles.overlay}><div className={styles.panel}>
        <h2>{title}</h2>
        {phase === "done" ? <p className={styles.summary}>{t.hits} <strong>{view.hits} / {CHART.length}</strong></p>
          : (phase === "ready" || phase === "loading") && <p className={styles.tip}>{t.hint}</p>}
        <button ref={actionButton} type="button" className={styles.action} onClick={play} disabled={phase === "loading"}>
          {phase === "done" ? <RotateCcw size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}{action}
        </button>
      </div></div>}
    </div>
    <div className={styles.bottomline}>
      <span>{clock(now)}</span><progress className={styles.progress} aria-label={trackName} max={duration} value={now} /><span>{clock(duration)}</span>
    </div>
  </section>;
}
