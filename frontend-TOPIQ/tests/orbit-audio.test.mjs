import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { OrbitAudio } from "../src/lib/vocabulary/orbit-audio.ts";
import { ORBIT_TIMES } from "../src/lib/vocabulary/orbit-chart.ts";

function fixture(t) {
  const sources = [];
  const context = {
    state: "suspended", currentTime: 5, destination: {}, sampleRate: 24000,
    baseLatency: 0.01, outputLatency: 0.04,
    stamp: { contextTime: 4.95, performanceTime: 1000 },
    getOutputTimestamp() { return this.stamp; },
    async resume() { this.state = "running"; },
    async close() { this.state = "closed"; },
    async decodeAudioData() { return { duration: 10 }; },
    createBuffer(channels, length, rate) {
      const samples = new Float32Array(length);
      assert.equal(channels, 1);
      return { duration: length / rate, getChannelData: () => samples, sampleRate: rate };
    },
    createBufferSource() {
      const source = {
        connect(destination) { this.destination = destination; },
        disconnected: 0, disconnect() { this.disconnected++; },
        stopped: 0, stop() { this.stopped++; },
        start(when, offset) { this.when = when; this.offset = offset; },
      };
      sources.push(source);
      return source;
    },
  };
  globalThis.AudioContext = class { constructor() { return context; } };
  t.after(() => { delete globalThis.AudioContext; });
  const fetch = t.mock.method(globalThis, "fetch", async path => {
    assert.equal(path, "/audio/gayageum-arcade.mp3");
    return new Response(new Uint8Array([1]));
  });
  t.mock.method(performance, "now", () => 1000);
  const audio = new OrbitAudio();
  t.after(() => audio.dispose());
  return { audio, context, sources, fetch };
}

const closeTo = (value, target) => assert.ok(Math.abs(value - target) < 0.000001, `${value} ≠ ${target}`);
const noop = () => {};

test("output clock maps queued input, clamps the count-in, and resumes at the heard sample", async t => {
  const { audio, context, sources, fetch } = fixture(t);
  const playing = audio.play(noop, noop);
  assert.equal(context.state, "running");
  await playing;
  const start = sources[0].when;
  assert.equal(audio.time(), 0);
  context.currentTime = start + 3.12;
  context.stamp.contextTime = start + 3;
  closeTo(audio.time(), 3);
  closeTo(audio.time(940), 2.94);
  const staleEnd = sources[0].onended;
  audio.pause();
  context.currentTime += 20;
  closeTo(audio.time(), 3);
  await audio.play(noop, noop);
  staleEnd();
  closeTo(sources[1].offset, 3);
  assert.equal(fetch.mock.callCount(), 1);
  context.currentTime = sources[1].when + 0.4;
  context.stamp.contextTime = sources[1].when + 0.3;
  closeTo(audio.time(), 3.3);
});

test("fallback subtracts device latency and freezes the audible position on interruption", async t => {
  const { audio, context, sources } = fixture(t);
  context.getOutputTimestamp = undefined;
  const interrupted = t.mock.fn();
  await audio.play(noop, interrupted);
  audio.playHit();
  context.currentTime = sources[0].when + 2.05;
  closeTo(audio.time(970), 1.97);
  context.state = "interrupted";
  context.onstatechange();
  assert.equal(interrupted.mock.callCount(), 1);
  assert.equal(sources[1].stopped, 1);
  context.currentTime += 5;
  closeTo(audio.time(), 2);
});

test("a rendered ending waits for the audible tail and is delivered only once", async t => {
  const { audio, context, sources } = fixture(t);
  const end = t.mock.fn();
  await audio.play(end, noop);
  audio.playHit();
  context.currentTime = sources[0].when + audio.duration;
  context.stamp.contextTime = context.currentTime - 0.05;
  const timer = t.mock.method(globalThis, "setTimeout", () => undefined);
  const finish = sources[0].onended;
  finish();
  assert.equal(end.mock.callCount(), 0);
  assert.ok(timer.mock.calls[0].arguments[1] >= 50);
  context.stamp.contextTime = context.currentTime;
  timer.mock.calls[0].arguments[0]();
  finish();
  assert.equal(end.mock.callCount(), 1);
  assert.equal(sources[1].disconnected, 1);
  audio.playHit();
  assert.equal(sources.length, 2);
  assert.equal(audio.time(), audio.duration);
});

test("disposing during decode prevents a superseded source from starting", async t => {
  const { audio, context, sources } = fixture(t);
  const decoding = Promise.withResolvers();
  const started = Promise.withResolvers();
  context.decodeAudioData = () => { started.resolve(); return decoding.promise; };
  const playing = audio.play(noop, noop);
  await started.promise;
  audio.dispose();
  decoding.resolve({ duration: 10 });
  await assert.rejects(playing, { name: "AbortError" });
  assert.equal(sources.length, 0);
  assert.equal(audio.duration, 0);
});

test("hit feedback starts immediately on the music context and releases each source", async t => {
  const { audio, context, sources } = fixture(t);
  audio.playHit();
  assert.equal(sources.length, 0);
  await audio.play(noop, noop);
  context.currentTime = sources[0].when + 3;
  const before = audio.time();
  audio.playHit();
  const first = sources[1];
  assert.equal(first.when, context.currentTime);
  assert.equal(first.destination, context.destination);
  assert.equal(first.buffer.duration, 0.032);
  assert.equal(audio.time(), before);
  first.onended();
  assert.equal(first.disconnected, 1);

  audio.playHit();
  audio.playHit();
  const pending = sources.slice(2);
  audio.pause();
  assert.equal(first.stopped, 0);
  for (const hit of pending) {
    assert.equal(hit.buffer, first.buffer);
    assert.equal(hit.stopped, 1);
    assert.equal(hit.disconnected, 1);
    assert.equal(hit.onended, null);
  }
  audio.playHit();
  assert.equal(sources.length, 4);
  await audio.play(noop, noop);
  audio.playHit();
  const resumed = sources.at(-1);
  assert.equal(resumed.buffer, first.buffer);
  audio.dispose();
  assert.equal(resumed.stopped, 1);
  assert.equal(resumed.disconnected, 1);
  audio.playHit();
  assert.equal(sources.length, 6);
});

test("the rendered wood tap sits under the gayageum at every charted landing", async t => {
  const { audio, context, sources } = fixture(t);
  await audio.play(noop, noop);
  audio.playHit();
  const hit = sources.at(-1).buffer.getChannelData(0);
  const path = fileURLToPath(new URL("../public/audio/gayageum-arcade.mp3", import.meta.url));
  const decoded = spawnSync("ffmpeg", ["-v", "error", "-i", path, "-map", "0:a:0",
    "-af", "pan=mono|c0=0.5*c0+0.5*c1", "-ar", String(context.sampleRate), "-f", "f32le", "pipe:1"],
  { maxBuffer: 16 * 1024 * 1024 });
  if (decoded.error?.code === "ENOENT") return t.skip("FFmpeg is required to measure the recorded mix");
  assert.ifError(decoded.error);
  assert.equal(decoded.status, 0, decoded.stderr.toString());
  const hitEnergy = hit.reduce((sum, sample) => sum + sample ** 2, 0);
  const relativeLevels = [];
  for (const time of ORBIT_TIMES) {
    const start = Math.round(time * context.sampleRate);
    let musicEnergy = 0, mixEnergy = 0;
    for (let i = 0; i < hit.length; i++) {
      const sample = decoded.stdout.readFloatLE((start + i) * 4);
      musicEnergy += sample ** 2;
      mixEnergy += (sample + hit[i]) ** 2;
    }
    const relative = 10 * Math.log10(hitEnergy / musicEnergy);
    assert.ok(relative < -16, `tap masks the music at ${time}s`);
    assert.ok(Math.abs(10 * Math.log10(mixEnergy / musicEnergy)) < 0.35, `mix level shifted at ${time}s`);
    relativeLevels.push(relative);
  }
  relativeLevels.sort((a, b) => a - b);
  const median = relativeLevels[Math.floor(relativeLevels.length / 2)];
  assert.ok(median > -32 && median < -22);
  t.diagnostic(`32 ms RMS relative to music · median ${median.toFixed(1)} dB · loudest ${relativeLevels.at(-1).toFixed(1)} dB`);
});
