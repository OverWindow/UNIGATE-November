"use client";

import { ArrowLeft, Music2, Pause, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useApp } from "@/app/providers";
import { trackEvent } from "@/lib/analytics";
import { localizedPath } from "@/lib/locale-path";
import { OrbitAudio } from "@/lib/vocabulary/orbit-audio";
import { ORBIT_TIMES } from "@/lib/vocabulary/orbit-chart";
import { createOrbitRound, expireOrbitNotes, makeOrbitTiles, orbitCountdown, orbitCountdownOpacity, orbitPose, orbitScore, tapOrbitNote, type OrbitFeedback } from "@/lib/vocabulary/orbit-rhythm";
import { glyphForKey, keyLabelForGlyph, VOWELS } from "@/lib/vocabulary/typing-rhythm";
import { drawOrbit } from "./draw-orbit";
import styles from "./OrbitRhythmGame.module.css";

const copy = {
  ko: {
    title: "도는 한글", back: "단어장", start: "연주 시작", loading: "음원 여는 중…", pause: "일시정지",
    paused: "잠시 멈춤", resume: "계속 연주", done: "연주 완료", again: "다시 연주", retry: "다시 시도",
    error: "음원을 열 수 없어요.", hint: "공이 닿는 순간 타일의 자음이나 모음을 입력하세요. 화면 자판도 사용할 수 있어요.",
    direction: "공은 일정한 속도로 돌아요. ↶·↷ 타일에 닿으면 회전 방향이 바뀌어요.",
    anyKey: "아무 키나 눌러 시작", tapStart: "보드를 탭해서 시작", keys: "두벌식 한글 자판", hits: "맞힌 타일", best: "최고 콤보", wrong: "글자를 확인하세요",
    score: "점수", combo: "콤보", perfect: "정확해요", early: "조금 빨라요", late: "조금 늦어요", miss: "놓쳤어요", offbeat: "박자보다 빨라요",
  },
  en: {
    title: "Hangul Orbit", back: "Vocabulary", start: "Play track", loading: "Loading track…", pause: "Pause",
    paused: "Paused", resume: "Resume", done: "Track complete", again: "Play again", retry: "Try again",
    error: "Couldn’t open the track.", hint: "Type the tile’s consonant or vowel as the ball lands, or tap its on-screen key.",
    direction: "The ball orbits at a constant speed. It reverses direction when it lands on a ↶ or ↷ tile.",
    anyKey: "Press any key to start", tapStart: "Tap the board to start", keys: "Korean keyboard", hits: "Tiles hit", best: "Best combo", wrong: "Check the letter",
    score: "Score", combo: "Combo", perfect: "Perfect", early: "A little early", late: "A little late", miss: "Miss", offbeat: "Wait for the beat",
  },
  id: {
    title: "Orbit Hangeul", back: "Kosakata", start: "Mulai bermain", loading: "Memuat lagu…", pause: "Jeda",
    paused: "Dijeda", resume: "Lanjutkan", done: "Lagu selesai", again: "Main lagi", retry: "Coba lagi",
    error: "Lagu tidak dapat diputar.", hint: "Ketik konsonan atau vokal pada ubin saat bola mendarat, atau ketuk huruf di layar.",
    direction: "Bola berputar dengan kecepatan tetap. Arah putarannya berbalik saat mendarat di ubin bertanda ↶ atau ↷.",
    anyKey: "Tekan tombol apa saja untuk mulai", tapStart: "Ketuk papan untuk mulai", keys: "Papan tombol Korea", hits: "Ubin tepat", best: "Kombo terbaik", wrong: "Periksa hurufnya",
    score: "Skor", combo: "Kombo", perfect: "Pas sekali", early: "Sedikit cepat", late: "Sedikit lambat", miss: "Terlewat", offbeat: "Tunggu ketukannya",
  },
  zh: {
    title: "韩文轨道", back: "单词本", start: "开始演奏", loading: "正在加载音乐…", pause: "暂停",
    paused: "已暂停", resume: "继续演奏", done: "演奏结束", again: "再玩一次", retry: "重试",
    error: "无法加载音乐。", hint: "小球落在方块上时，输入方块上的辅音或元音，也可以点击屏幕键盘。",
    direction: "小球匀速旋转。落在标有 ↶ 或 ↷ 的方块上时，旋转方向会反转。",
    anyKey: "按任意键开始", tapStart: "轻触游戏区开始", keys: "韩语两套式键盘", hits: "命中方块", best: "最高连击", wrong: "请检查字母",
    score: "得分", combo: "连击", perfect: "完美", early: "稍快", late: "稍慢", miss: "错过了", offbeat: "等节拍再按",
  },
  vi: {
    title: "Quỹ đạo Hangul", back: "Sổ từ vựng", start: "Bắt đầu", loading: "Đang tải nhạc…", pause: "Tạm dừng",
    paused: "Đã tạm dừng", resume: "Tiếp tục", done: "Hết bài", again: "Chơi lại", retry: "Thử lại",
    error: "Không mở được bản nhạc.", hint: "Khi bóng chạm ô, gõ phụ âm hoặc nguyên âm trên ô. Bạn cũng có thể chạm vào bàn phím trên màn hình.",
    direction: "Bóng quay với tốc độ không đổi và sẽ đổi chiều khi chạm ô ↶ hoặc ↷.",
    anyKey: "Nhấn phím bất kỳ để bắt đầu", tapStart: "Chạm vào bảng để bắt đầu", keys: "Bàn phím tiếng Hàn Dubeolsik", hits: "Ô trúng", best: "Combo cao nhất", wrong: "Kiểm tra chữ cái",
    score: "Điểm", combo: "Combo", perfect: "Chuẩn", early: "Hơi sớm", late: "Hơi muộn", miss: "Trượt", offbeat: "Chờ đúng nhịp",
  },
};
type Phase = "ready" | "loading" | "playing" | "paused" | "done" | "error";
type Cue = OrbitFeedback | number | null;
const tiles = makeOrbitTiles(ORBIT_TIMES);
const keyRows = ["ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ", "ㅁㄴㅇㄹㅎㅗㅓㅏㅣ", "ㅋㅌㅊㅍㅠㅜㅡ"];
const level = { level_name: "orbit_rhythm", track_name: "Gayageum Arcade" };
const freshRound = () => ({ ...createOrbitRound(), started: false });
const durationSeconds = 119.9735;

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export default function OrbitRhythmGame() {
  const { language } = useApp();
  const t = copy[language];
  const canvas = useRef<HTMLCanvasElement>(null);
  const countdownVeil = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const keyboard = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const player = useRef<OrbitAudio | null>(null);
  const round = useRef(freshRound());
  const playAttempt = useRef(0);
  const phaseRef = useRef<Phase>("ready");
  const feedback = useRef<{ grade: OrbitFeedback; until: number } | null>(null);
  const impact = useRef<{ tileIndex: number; at: number } | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(() => orbitScore(round.current));
  const [seconds, setSeconds] = useState(0);
  const [cue, setCue] = useState<Cue>(null);
  const [scenery, setScenery] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const skyline = new Image();
    skyline.onload = () => setScenery(skyline);
    skyline.src = "/images/orbit-seoul-sunset.webp";
    return () => { skyline.onload = null; };
  }, []);

  function switchPhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function pausePlayback() {
    if (phaseRef.current !== "playing" && phaseRef.current !== "loading") return;
    playAttempt.current++;
    player.current?.pause();
    switchPhase("paused");
  }

  useEffect(() => {
    const hide = () => { if (document.hidden) pausePlayback(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      playAttempt.current++;
      player.current?.dispose();
      player.current = null;
    };
  }, []);

  async function play() {
    if (phaseRef.current === "playing" || phaseRef.current === "loading") return;
    const attempt = ++playAttempt.current;
    if (phaseRef.current !== "paused" || !player.current) {
      player.current?.dispose();
      player.current = new OrbitAudio();
      round.current = freshRound();
      feedback.current = null;
      impact.current = null;
      setScore(orbitScore(round.current));
      setSeconds(0);
      setCue(null);
    }
    const audio = player.current;
    switchPhase("loading");
    try {
      await audio.play(() => {
        if (attempt !== playAttempt.current || phaseRef.current !== "playing") return;
        expireOrbitNotes(round.current, ORBIT_TIMES, Infinity);
        const result = orbitScore(round.current);
        setScore(result);
        switchPhase("done");
        trackEvent("level_end", { ...level, score: result.score, notes_hit: result.hits, max_combo: result.best });
      }, () => {
        if (attempt === playAttempt.current) pausePlayback();
      });
      if (attempt !== playAttempt.current) return;
      switchPhase("playing");
    } catch {
      if (attempt === playAttempt.current) switchPhase("error");
    }
  }

  useEffect(() => {
    if (phase === "playing") board.current?.focus({ preventScroll: true });
    if (phase === "paused" || phase === "done" || phase === "error") action.current?.focus({ preventScroll: true });
  }, [phase]);

  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    if (!surface || !ctx) return;
    let width = 0, height = 0, frame = 0;
    let previousSecond = -1;
    let previousOpacity = -1;
    let previousCue: Cue | undefined;
    const paint = () => {
      const audio = player.current;
      const time = audio?.time() ?? 0;
      const grades = round.current.grades;
      let nextCue: Cue = null;
      if (phase === "playing") {
        if (time > 0 && !round.current.started) {
          round.current.started = true;
          trackEvent("level_start", level);
        }
        const before = grades.length;
        expireOrbitNotes(round.current, ORBIT_TIMES, time);
        if (grades.length > before) {
          feedback.current = { grade: "miss", until: time + 0.36 };
          setScore(orbitScore(round.current));
        }
        nextCue = orbitCountdown(ORBIT_TIMES[0], time);
        if (nextCue === null && feedback.current && time < feedback.current.until) nextCue = feedback.current.grade;
      }
      if (nextCue !== previousCue) { previousCue = nextCue; setCue(nextCue); }
      const second = phase === "done" ? Math.round(time) : Math.floor(time);
      if (second !== previousSecond) { previousSecond = second; setSeconds(second); }
      if (progress.current) progress.current.value = time;
      const opacity = phase === "playing" || phase === "loading" || phase === "paused"
        ? orbitCountdownOpacity(ORBIT_TIMES[0], time) : 0;
      if (countdownVeil.current && opacity !== previousOpacity) {
        countdownVeil.current.style.opacity = String(opacity);
        previousOpacity = opacity;
      }
      drawOrbit(ctx, width, height, tiles, orbitPose(tiles, ORBIT_TIMES, time), grades, time, scenery, impact.current);
    };
    const resize = () => {
      const box = surface.getBoundingClientRect();
      width = box.width;
      height = box.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      surface.width = Math.max(1, Math.round(width * dpr));
      surface.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    const tick = () => { paint(); frame = requestAnimationFrame(tick); };
    if (phase === "playing") frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [phase, scenery]);

  function pressGlyph(glyph: string, stamp: number) {
    const audio = player.current;
    if (phaseRef.current !== "playing" || !audio) return;
    const time = audio.time(stamp);
    const grades = round.current.grades;
    const before = grades.length;
    const grade = tapOrbitNote(round.current, ORBIT_TIMES, tiles, time, glyph);
    if (grade === "perfect" || grade === "early" || grade === "late") {
      impact.current = { tileIndex: round.current.lastHitTile, at: audio.time() };
      audio.playHit();
    }
    if (grade || before !== grades.length) {
      feedback.current = { grade: grade ?? "miss", until: time + 0.36 };
      setScore(orbitScore(round.current));
    }
  }

  const onGameKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.key === "Tab") return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], dialog')) return;
    const activation = event.code === "Space" || event.key === " " || event.key === "Enter";
    const inKeyboard = !!target && keyboard.current?.contains(target);
    if (activation && target?.closest('button, a[href], [role="button"]') && !inKeyboard) return;
    if (phaseRef.current === "ready") {
      if (event.repeat) return;
      event.preventDefault();
      void play();
    } else if (phaseRef.current === "playing") {
      // Space/Enter on a focused touch key must not synthesize a matching letter.
      if (activation) { event.preventDefault(); return; }
      const glyph = keyLabelForGlyph(event.key) ? event.key : glyphForKey(event.code, event.shiftKey);
      if (!glyph) return;
      event.preventDefault();
      if (!event.repeat) pressGlyph(glyph, event.timeStamp);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onGameKey);
    return () => window.removeEventListener("keydown", onGameKey);
  }, []);

  const inPlay = phase === "playing";
  const actionText = { ready: t.start, loading: t.loading, playing: t.pause, paused: t.resume, done: t.again, error: t.retry }[phase];
  const status = phase === "done" ? t.done : phase === "paused" ? t.paused : phase === "error" ? t.error : "";
  const length = player.current?.duration || durationSeconds;
  return <section className={styles.shell} aria-labelledby="orbit-title">
    <Link className={styles.back} href={localizedPath("/vocabulary", language)}><ArrowLeft size={15} aria-hidden="true" />{t.back}</Link>
    <header className={styles.heading}>
      <div><h1 id="orbit-title">{t.title}</h1><p><Music2 size={15} aria-hidden="true" />Gayageum Arcade</p></div>
      <dl className={styles.stats}>
        <div><dt>{t.score}</dt><dd>{score.score.toLocaleString(language)}</dd></div>
        <div><dt>{t.combo}</dt><dd>{score.combo}<small>×</small></dd></div>
      </dl>
    </header>
    <div className={styles.stage}>
      <div ref={board} className={styles.board} tabIndex={-1} role="group" aria-label={t.title} aria-describedby="orbit-hint">
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <div ref={countdownVeil} className={styles.countdownVeil} aria-hidden="true" />
      {phase === "ready" && <button type="button" className={styles.startBoard} onClick={play}>
        <span className={styles.keyPrompt}>{t.anyKey}</span><span className={styles.touchPrompt}>{t.tapStart}</span>
      </button>}
      {inPlay && typeof cue === "number" && <div className={styles.countdown} role="status">{cue}</div>}
      {inPlay && typeof cue === "string" && <div className={styles.cue} data-tone={cue} aria-hidden="true">{t[cue]}</div>}
      {status && <div className={styles.overlay} role="status"><strong>{status}</strong>
        {phase === "done" && <p>{t.hits} <b>{score.hits} / {ORBIT_TIMES.length}</b><span>·</span>{t.best} <b>{score.best}</b></p>}
      </div>}
    </div>
    <div className={styles.keyboard} ref={keyboard} role="group" aria-label={t.keys}>
      {keyRows.map(row => <div className={styles.keyRow} key={row}>{[...row].map(glyph =>
        <button type="button" key={glyph} aria-label={glyph} data-vowel={VOWELS.includes(glyph)} disabled={!inPlay}
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault();
            pressGlyph(glyph, event.timeStamp);
          }}
          onClick={event => { if (event.detail === 0) pressGlyph(glyph, event.timeStamp); }}>
          <strong lang="ko">{glyph}</strong><kbd aria-hidden="true">{keyLabelForGlyph(glyph)}</kbd>
        </button>
      )}</div>)}
    </div>
    <div className={styles.controls}>
      <p id="orbit-hint">{t.hint}<span className={styles.rhythmHint}>{t.direction}</span></p>
      <button ref={action} className={styles.action} data-secondary={inPlay} type="button"
        disabled={phase === "loading"} onClick={inPlay ? pausePlayback : play}>
        {inPlay ? <Pause size={16} /> : phase === "done" || phase === "error" ? <RotateCcw size={16} /> : <Play size={16} />}
        {actionText}
      </button>
    </div>
    <div className={styles.timeline}>
      <span>{clock(seconds)}</span><progress ref={progress} max={length} aria-label="Gayageum Arcade" /><span>{clock(Math.round(length))}</span>
    </div>
  </section>;
}
