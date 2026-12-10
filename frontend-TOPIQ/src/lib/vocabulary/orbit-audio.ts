const trackUrl = "/audio/gayageum-arcade.mp3";

function makeWoodTap(context: AudioContext) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * 0.032), rate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const time = i / rate;
    const fade = Math.min(1, time / 0.0008, (samples.length - 1 - i) / (rate * 0.001));
    const body = Math.sin(2 * Math.PI * 720 * time);
    const overtone = Math.sin(2 * Math.PI * 1710 * time);
    samples[i] = 0.06 * fade * Math.exp(-time / 0.0055) * (body + 0.38 * overtone);
  }
  return buffer;
}

export class OrbitAudio {
  private context: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private hitBuffer: AudioBuffer | null = null;
  private readonly hits = new Set<AudioBufferSourceNode>();
  private loading: Promise<AudioBuffer> | null = null;
  private source: AudioBufferSourceNode | null = null;
  private readonly abort = new AbortController();
  private generation = 0;
  private offset = 0;
  private startedAt = 0;
  private finishTimer: ReturnType<typeof setTimeout> | undefined;

  get duration() {
    return this.buffer?.duration ?? 0;
  }

  private async loadBuffer(context: AudioContext) {
    const response = await fetch(trackUrl, { signal: this.abort.signal });
    if (!response.ok) throw new Error("Could not load Gayageum Arcade.");
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    this.abort.signal.throwIfAborted();
    this.buffer = buffer;
    return buffer;
  }

  time(performanceTime = performance.now()) {
    const context = this.context;
    if (!context || !this.source) return this.offset;

    // Some older browsers report input timestamps relative to the Unix epoch.
    const eventTime = performanceTime > 1e12 ? performanceTime - performance.timeOrigin : performanceTime;
    const stamp = context.getOutputTimestamp?.();
    let heardAt: number;
    if (stamp?.performanceTime && stamp.contextTime !== undefined) {
      heardAt = stamp.contextTime + (eventTime - stamp.performanceTime) / 1000;
    } else {
      const latency = (context.baseLatency || 0) + (context.outputLatency || 0);
      heardAt = context.currentTime - latency + (eventTime - performance.now()) / 1000;
    }
    const elapsed = Math.max(0, Math.min(heardAt, context.currentTime) - this.startedAt);
    return Math.min(this.duration, this.offset + elapsed);
  }

  async play(onEnd: () => void, onInterrupted: () => void) {
    this.abort.signal.throwIfAborted();
    if (this.source) return;
    const generation = ++this.generation;
    const context = this.context ??= new AudioContext({ latencyHint: "interactive" });
    // Unlock in the input handler, before fetching or decoding yields to the event loop.
    const resume = context.state === "running" ? Promise.resolve() : context.resume();
    const load = this.buffer ?? (this.loading ??= this.loadBuffer(context).finally(() => { this.loading = null; }));
    const [, buffer] = await Promise.all([resume, load]);
    if (generation !== this.generation) throw new DOMException("Playback cancelled.", "AbortError");
    if (context.state !== "running") {
      onInterrupted();
      throw new DOMException("Audio output interrupted.", "AbortError");
    }

    this.hitBuffer ??= makeWoodTap(context);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    this.startedAt = context.currentTime + 0.025;
    source.start(this.startedAt, this.offset);
    this.source = source;

    context.onstatechange = () => {
      if (this.source === source && context.state !== "running") {
        this.pause();
        onInterrupted();
      }
    };
    const finishWhenHeard = () => {
      if (this.source !== source) return;
      // The source ends on the render clock; the last samples can still be in the device queue.
      const remaining = this.duration - this.time();
      if (remaining > 0) {
        this.finishTimer = setTimeout(finishWhenHeard, Math.max(4, Math.ceil(remaining * 1000)));
        return;
      }
      this.offset = this.duration;
      this.source = null;
      this.stopHits();
      context.onstatechange = null;
      source.disconnect();
      onEnd();
    };
    source.onended = finishWhenHeard;
  }

  playHit(): void {
    const context = this.context;
    if (!this.source || context?.state !== "running" || !this.hitBuffer) return;
    const hit = context.createBufferSource();
    hit.buffer = this.hitBuffer;
    hit.connect(context.destination);
    hit.onended = () => {
      this.hits.delete(hit);
      hit.disconnect();
    };
    this.hits.add(hit);
    hit.start(context.currentTime);
  }

  private stopHits() {
    for (const hit of this.hits) {
      hit.onended = null;
      hit.stop();
      hit.disconnect();
    }
    this.hits.clear();
  }

  pause() {
    this.generation++;
    clearTimeout(this.finishTimer);
    this.stopHits();
    this.offset = this.time();
    if (this.context) this.context.onstatechange = null;
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
  }

  dispose() {
    this.pause();
    this.abort.abort();
    const context = this.context;
    this.context = null;
    this.buffer = null;
    this.hitBuffer = null;
    if (context && context.state !== "closed") void context.close().catch(() => {});
  }
}
