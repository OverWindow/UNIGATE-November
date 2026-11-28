const sampleCount = 4;
const sampleDuration = 0.16;
const popBankUrl = "/audio/bubble-typing/pop-bank.wav";

// An immediate, quiet pop while the local recording loads or audio decoding is unavailable.
function makeFallback(context: AudioContext) {
  const rate = 24000;
  const buffer = context.createBuffer(1, Math.round(rate * sampleDuration), rate);
  const pcm = buffer.getChannelData(0);
  let phase = 0;
  let low = 0;
  for (let i = 0; i < pcm.length; i++) {
    const time = i / rate;
    phase += 2 * Math.PI * (185 + 290 * Math.exp(-time / 0.006)) / rate;
    low += 0.23 * (Math.random() * 2 - 1 - low);
    pcm[i] = (1 - Math.exp(-time / 0.0015)) * (
      0.31 * Math.sin(phase) * Math.exp(-time / 0.017) + 0.58 * low * Math.exp(-time / 0.008)
    );
  }
  return buffer;
}

export function createBubbleAudio() {
  let context: AudioContext | null = null;
  let bank: AudioBuffer | null = null;
  let fallback: AudioBuffer | null = null;
  let load: AbortController | null = null;
  let lastSample = Math.floor(Math.random() * sampleCount);
  let muted = false;

  async function loadBank(current: AudioContext, signal: AbortSignal) {
    try {
      const response = await fetch(popBankUrl, { signal });
      if (!response.ok) return;
      const recording = await current.decodeAudioData(await response.arrayBuffer());
      if (!signal.aborted) bank = recording;
    } catch { /* The fallback remains playable. */ }
  }

  async function ready() {
    if (muted || typeof window === "undefined" || !window.AudioContext) return null;
    try {
      if (!context) {
        context = new window.AudioContext({ latencyHint: "interactive" });
        if (!bank) {
          load = new AbortController();
          void loadBank(context, load.signal);
        }
      }
      const current = context;
      if (current.state !== "running") await current.resume();
      return current === context && !muted && current.state === "running" ? current : null;
    } catch {
      return null;
    }
  }

  function dispose() {
    load?.abort();
    load = null;
    const previous = context;
    context = null;
    if (previous && previous.state !== "closed") void previous.close().catch(() => {});
  }

  return {
    unlock() { void ready(); },
    setMuted(value: boolean) {
      muted = value;
      if (muted) dispose();
      else void ready();
    },
    play(rowComplete: boolean) {
      const requested = performance.now();
      void ready().then(current => {
        if (!current || current !== context || performance.now() - requested > 350) return;
        const buffer = bank ?? (fallback ??= makeFallback(current));
        const first = (lastSample + 1 + Math.floor(Math.random() * (sampleCount - 1))) % sampleCount;
        const start = current.currentTime;

        for (let i = 0; i < (rowComplete ? sampleCount : 1); i++) {
          lastSample = (first + i) % sampleCount;
          const source = current.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = 0.97 + Math.random() * 0.06;
          const pan = rowComplete ? current.createStereoPanner?.() : null;
          if (pan) {
            pan.pan.value = (i - 1.5) * 0.35;
            source.connect(pan).connect(current.destination);
          } else {
            source.connect(current.destination);
          }
          source.onended = () => { source.disconnect(); pan?.disconnect(); };
          // The visual wave moves one ball every 58 ms.
          source.start(start + i * 0.058, bank ? lastSample * sampleDuration : 0, sampleDuration);
        }
      });
    },
    dispose,
  };
}
