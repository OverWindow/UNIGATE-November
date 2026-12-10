import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ORBIT_TIMES } from "../src/lib/vocabulary/orbit-chart.ts";

const audio = fileURLToPath(new URL("../public/audio/gayageum-arcade.mp3", import.meta.url));
const sixteenth = 60 / 128 / 4;

test("the orbit chart matches the authored recording, including its count-in and ending", () => {
  assert.equal(createHash("sha256").update(readFileSync(audio)).digest("hex"),
    "43624355edbb27d3924905314de804ef2525a510fed930d0df052fa87f726c7c");
  assert.equal(ORBIT_TIMES[0], 3.708);
  assert.equal(ORBIT_TIMES.at(-1), 118.078);
  assert.equal(ORBIT_TIMES.length, 249);

  const intervals = new Set();
  for (let i = 1; i < ORBIT_TIMES.length; i++) {
    const gap = ORBIT_TIMES[i] - ORBIT_TIMES[i - 1];
    const steps = Math.round(gap / sixteenth);
    assert.ok(Math.abs(gap - steps * sixteenth) < 0.010, `off-grid gap at ${ORBIT_TIMES[i]}s`);
    intervals.add(steps);
  }
  assert.deepEqual(intervals, new Set([2, 3, 4, 5, 6]));
});

test("syncopated motifs return on matching attacks, with space between runs of corners", () => {
  function pattern(start, length) {
    const i = ORBIT_TIMES.indexOf(start);
    assert.notEqual(i, -1);
    const notes = ORBIT_TIMES.slice(i, i + length + 1);
    return notes.slice(1).map((t, n) => Math.round((t - notes[n]) / sixteenth));
  }

  assert.deepEqual(pattern(7.458, 5), [6, 2, 4, 4, 4]);
  for (const time of [15.426, 45.430]) assert.deepEqual(pattern(time, 2), [3, 5]);
  for (const time of [26.680, 56.675]) assert.deepEqual(pattern(time, 2), [5, 3]);
  for (const time of [19.180, 34.178, 49.178, 64.178, 93.236]) {
    assert.deepEqual(pattern(time, 5), [3, 3, 6, 4, 4]);
  }
  assert.deepEqual(pattern(16.834, 15), pattern(31.832, 15));
  assert.deepEqual(pattern(76.830, 17), pattern(106.830, 17));
  for (const time of [77.768, 107.768]) {
    assert.deepEqual(pattern(time, 11), [2, 2, 4, 2, 2, 3, 5, 2, 6, 4, 4]);
  }
});

test("each landing aligns with an audible attack in the decoded MP3", t => {
  const decoded = spawnSync("ffmpeg", [
    "-v", "error", "-i", audio, "-map", "0:a:0", "-ac", "1", "-ar", "8000", "-f", "s16le", "pipe:1",
  ], { maxBuffer: 4 * 1024 * 1024 });
  if (decoded.error?.code === "ENOENT") return t.skip("FFmpeg is required to measure the waveform");
  assert.ifError(decoded.error);
  assert.equal(decoded.status, 0, decoded.stderr.toString());
  const pcm = decoded.stdout;

  // Find the sharpest energy rise between adjacent 8 ms windows around each landing.
  function attackGain(sample) {
    let before = 1e6;
    let after = 1e6;
    for (let i = 0; i < 64; i++) {
      before += pcm.readInt16LE((sample - 64 + i) * 2) ** 2;
      after += pcm.readInt16LE((sample + i) * 2) ** 2;
    }
    return 10 * Math.log10(after / before);
  }

  for (const start of [0, 40, 80]) {
    const errors = [];
    for (const time of ORBIT_TIMES.filter(time => time >= start && time < start + 40)) {
      let bestGain = -Infinity;
      let bestOffset = 0;
      for (let offset = -24; offset <= 24; offset++) {
        const gain = attackGain(Math.round(time * 8000) + offset * 8);
        if (gain > bestGain) {
          bestGain = gain;
          bestOffset = offset;
        }
      }
      assert.ok(bestGain >= 5, `weak attack at ${time}s`);
      assert.ok(Math.abs(bestOffset) <= 10, `attack is ${bestOffset}ms from ${time}s`);
      errors.push(Math.abs(bestOffset));
    }
    errors.sort((a, b) => a - b);
    const p95 = errors[Math.ceil(errors.length * 0.95) - 1];
    t.diagnostic(`${start}–${start + 40}s · ${errors.length} landings · p95 ${p95}ms · max ${errors.at(-1)}ms`);
  }
});
