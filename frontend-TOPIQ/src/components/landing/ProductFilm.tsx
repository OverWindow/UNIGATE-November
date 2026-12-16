import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { trackEvent } from "@/lib/analytics";
import type { Language } from "@/lib/landing-content";
import styles from "./LandingPage.module.css";

const film = "/topiq-product-film.mp4";
const copy = {
  ko: { play: "재생", pause: "일시정지", seek: "재생 위치", mute: "음소거", unmute: "음소거 해제", fullscreen: "전체화면", exitFullscreen: "전체화면 닫기", loadError: "영상을 재생할 수 없습니다. 다시 시도해 주세요.", fullscreenError: "전체화면을 열 수 없습니다." },
  en: { play: "Play", pause: "Pause", seek: "Playback position", mute: "Mute", unmute: "Unmute", fullscreen: "Fullscreen", exitFullscreen: "Exit fullscreen", loadError: "The video could not play. Please try again.", fullscreenError: "Fullscreen could not open." },
  id: { play: "Putar", pause: "Jeda", seek: "Posisi pemutaran", mute: "Bisukan", unmute: "Aktifkan suara", fullscreen: "Layar penuh", exitFullscreen: "Keluar dari layar penuh", loadError: "Video tidak dapat diputar. Silakan coba lagi.", fullscreenError: "Layar penuh tidak dapat dibuka." },
  zh: { play: "播放", pause: "暂停", seek: "播放进度", mute: "静音", unmute: "取消静音", fullscreen: "全屏", exitFullscreen: "退出全屏", loadError: "无法播放视频，请重试。", fullscreenError: "无法进入全屏模式。" },
  vi: { play: "Phát", pause: "Tạm dừng", seek: "Vị trí phát", mute: "Tắt tiếng", unmute: "Bật tiếng", fullscreen: "Toàn màn hình", exitFullscreen: "Thoát toàn màn hình", loadError: "Không thể phát video. Vui lòng thử lại.", fullscreenError: "Không thể mở chế độ toàn màn hình." },
};

function formatTime(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function ProductFilm({ language }: { language: Language }) {
  const t = copy[language];
  const player = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement & { webkitEnterFullscreen?: () => void }>(null);
  const reported = useRef(new Set<"video_start" | "video_complete">());
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [error, setError] = useState<"loadError" | "fullscreenError" | null>(null);
  const progress = duration ? Math.min(position / duration * 100, 100) : 0;

  useEffect(() => {
    const updateFullscreen = () => setFullscreen(document.fullscreenElement === player.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  function report(event: "video_start" | "video_complete", element: HTMLVideoElement) {
    if (reported.current.has(event)) return;
    reported.current.add(event);
    trackEvent(event, {
      video_title: "TOPIQ Product Film",
      video_url: film,
      video_provider: "self-hosted",
      video_duration: Math.round(element.duration),
      video_current_time: Math.round(element.currentTime),
      video_percent: event === "video_complete" ? 100 : 0,
    });
  }

  async function togglePlayback() {
    const element = video.current;
    if (!element) return;
    if (!element.paused && !element.ended) {
      element.pause();
      return;
    }
    setError(null);
    if (element.error) element.load();
    try {
      await element.play();
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError")) setError("loadError");
    }
  }

  async function toggleFullscreen() {
    const element = video.current;
    const container = player.current;
    if (!element || !container) return;
    setError(null);
    try {
      if (document.fullscreenElement === container) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await container.requestFullscreen();
      else if (element.webkitEnterFullscreen) element.webkitEnterFullscreen();
      else setError("fullscreenError");
    } catch {
      setError("fullscreenError");
    }
  }

  return <div className={styles.filmPlayer} ref={player}>
    <video
      className={styles.film}
      ref={video}
      aria-labelledby="product-film-title"
      src={film}
      poster="/topiq-product-film-poster.jpg"
      playsInline
      preload="none"
      onDurationChange={({ currentTarget }) => setDuration(Number.isFinite(currentTarget.duration) ? currentTarget.duration : 0)}
      onTimeUpdate={({ currentTarget }) => setPosition(currentTarget.currentTime)}
      onVolumeChange={({ currentTarget }) => setMuted(currentTarget.muted)}
      onPlaying={({ currentTarget }) => { setStarted(true); setPlaying(true); report("video_start", currentTarget); }}
      onPause={() => setPlaying(false)}
      onEnded={({ currentTarget }) => { setPlaying(false); report("video_complete", currentTarget); }}
      onError={() => { setPlaying(false); setError("loadError"); }}
    />
    <div className={styles.filmControls} data-started={started}>
      <button type="button" aria-label={playing ? t.pause : t.play} onClick={togglePlayback}>
        {playing ? <Pause size={19} aria-hidden="true" /> : <Play size={19} fill="currentColor" aria-hidden="true" />}
        {!started && <span>{t.play}</span>}
      </button>
      {started && <>
        <input type="range" min="0" max={duration} step="any" value={Math.min(position, duration)} disabled={!duration}
          aria-label={t.seek} aria-valuetext={`${formatTime(position)} / ${formatTime(duration)}`}
          style={{ "--film-progress": `${progress}%` } as CSSProperties}
          onChange={event => {
            const element = video.current;
            if (!element) return;
            const time = event.currentTarget.valueAsNumber;
            element.currentTime = time;
            setPosition(time);
          }} />
        <span className={styles.filmTime} aria-hidden="true">{formatTime(position)} / {formatTime(duration)}</span>
        <button type="button" aria-label={muted ? t.unmute : t.mute} onClick={() => {
          const element = video.current;
          if (element) element.muted = !element.muted;
        }}>{muted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}</button>
        <button type="button" aria-label={fullscreen ? t.exitFullscreen : t.fullscreen} onClick={toggleFullscreen}>
          {fullscreen ? <Minimize size={19} aria-hidden="true" /> : <Maximize size={19} aria-hidden="true" />}
        </button>
      </>}
    </div>
    {error && <p className={styles.filmError} role="status">{t[error]}</p>}
  </div>;
}
