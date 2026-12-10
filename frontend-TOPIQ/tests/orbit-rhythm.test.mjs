import assert from "node:assert/strict";
import { test } from "node:test";
import { ORBIT_TIMES } from "../src/lib/vocabulary/orbit-chart.ts";
import { glyphForKey, keyLabelForGlyph } from "../src/lib/vocabulary/typing-rhythm.ts";
import { createOrbitRound, expireOrbitNotes, HIT_WINDOW, makeOrbitTiles, ORBIT_BEAT, orbitPose, orbitScore, tapOrbitNote } from "../src/lib/vocabulary/orbit-rhythm.ts";

const tiles = makeOrbitTiles(ORBIT_TIMES);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test("the rotating ball reaches every glyph on its attack and becomes the pivot there", () => {
  for (const [index, time] of ORBIT_TIMES.entries()) {
    const arrival = orbitPose(tiles, ORBIT_TIMES, time - 1e-12);
    near(arrival.x, tiles[index + 1].x);
    near(arrival.y, tiles[index + 1].y);
    const next = orbitPose(tiles, ORBIT_TIMES, time);
    assert.equal(next.pivot, index + 1);
    near(next.x, tiles[index].x);
    near(next.y, tiles[index].y);
    assert.match(tiles[index + 1].glyph, /^[ㄱ-ㅎㅏ-ㅣ]$/u);
    const start = index ? ORBIT_TIMES[index - 1] : time - ORBIT_BEAT;
    const halfway = orbitPose(tiles, ORBIT_TIMES, (start + time) / 2);
    near(Math.hypot(halfway.x - tiles[index].x, halfway.y - tiles[index].y), 1);
  }
});

test("count-in, quick taps, and held beats preserve independent hit windows", () => {
  const round = createOrbitRound();
  assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, 0.192, tiles[1].glyph), undefined);
  for (const [index, time] of ORBIT_TIMES.entries()) {
    assert.ok(!index || time - ORBIT_TIMES[index - 1] > 2 * HIT_WINDOW);
    const glyph = tiles[index + 1].glyph;
    const label = keyLabelForGlyph(glyph);
    const physical = glyphForKey("Key" + label.at(-1), label.startsWith("Shift+"));
    assert.equal(physical, glyph);
    assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, time, physical), "perfect");
    assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, time + 0.01, glyph), undefined);
  }
  const count = ORBIT_TIMES.length;
  assert.deepEqual(orbitScore(round), { hits: count, score: count * 100, best: count, combo: count });
});

test("a tap before the attack waits to swap balls and an expired frame respects the input timestamp", () => {
  const times = [2, 2.234, 2.703, 3.641];
  const path = makeOrbitTiles(times);
  const round = createOrbitRound();
  assert.equal(tapOrbitNote(round, times, path, 1.92, path[1].glyph), "early");
  assert.equal(round.lastHitTile, 1);
  assert.equal(orbitPose(path, times, 1.92).pivot, 0);
  assert.equal(orbitPose(path, times, 2).pivot, 1);
  near(orbitPose(path, times, 2.100).progress, 0.100 / 0.234);
  expireOrbitNotes(round, times, 2.4);
  assert.deepEqual(round.grades, ["early", "miss"]);
  assert.equal(round.lastHitTile, 1);
  assert.equal(tapOrbitNote(round, times, path, 2.31, path[2].glyph), "late");
  assert.equal(round.lastHitTile, 2);
  expireOrbitNotes(round, times, 3.3);
  assert.equal(tapOrbitNote(round, times, path, 3.641, path[4].glyph), "perfect");
  assert.equal(tapOrbitNote(round, times, path, 3.9, path[4].glyph), undefined);
  assert.deepEqual(orbitScore(round), { hits: 3, score: 220, best: 2, combo: 1 });
});

test("an early tap gives feedback without consuming the next tile or erasing the combo break", () => {
  const round = createOrbitRound();
  const [first, second, third] = tiles.slice(1, 4);
  const [a, b, c] = ORBIT_TIMES;
  assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, a, first.glyph), "perfect");
  assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, a + 0.15, second.glyph), "offbeat");
  assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, b - 0.15, second.glyph), "offbeat");
  assert.deepEqual(round.grades, ["perfect"]);
  assert.deepEqual(orbitScore(round), { hits: 1, score: 100, best: 1, combo: 0 });
  assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, b, second.glyph), "perfect");
  assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, b + 0.01, second.glyph), undefined);
  assert.deepEqual(orbitScore(round), { hits: 2, score: 200, best: 1, combo: 1 });
  assert.equal(tapOrbitNote(round, ORBIT_TIMES, tiles, c, third.glyph), "perfect");
  assert.deepEqual(orbitScore(round), { hits: 3, score: 300, best: 2, combo: 2 });
});

test("each unshifted vowel requires its own letter inside its hit window", () => {
  for (const vowel of "ㅏㅐㅑㅓㅔㅕㅗㅛㅜㅠㅡㅣ") {
    const index = tiles.findIndex(tile => tile.glyph === vowel) - 1;
    assert.ok(index >= 0, `missing playable vowel ${vowel}`);
    const time = ORBIT_TIMES[index];
    const previousTime = ORBIT_TIMES[index - 1] ?? time - ORBIT_BEAT;
    const round = createOrbitRound();
    const press = (at, glyph) => tapOrbitNote(round, ORBIT_TIMES, tiles, at, glyph);
    assert.equal(press((previousTime + time) / 2, vowel), "offbeat");
    const other = vowel === "ㅐ" ? "ㅒ" : vowel === "ㅔ" ? "ㅖ" : "ㄱ";
    assert.equal(press(time - 0.025, other), "wrong");
    assert.equal(orbitScore(round).hits, 0);
    assert.equal(round.lastHitTile, 0);
    assert.equal(press(time + 0.01, vowel), "perfect");
    assert.equal(round.lastHitTile, index + 1);
    assert.equal(press(time + 0.02, vowel), undefined);
    assert.equal(orbitScore(round).score, 100);
  }
});

test("a different glyph on the beat earns nothing and the correct consonant can still land", () => {
  const round = createOrbitRound();
  const press = (offset, glyph) => tapOrbitNote(round, ORBIT_TIMES, tiles, ORBIT_TIMES[0] + offset, glyph);
  for (const glyph of [" ", "ㅏ", "ㄲ", "ㄴ"]) assert.equal(press(-0.025, glyph), "wrong");
  assert.equal(round.grades.length, 0);
  assert.equal(orbitScore(round).score, 0);
  assert.equal(press(0.015, "ㄱ"), "perfect");
  assert.equal(press(0.025, "ㄱ"), undefined);
  assert.deepEqual(orbitScore(round), { hits: 1, score: 100, combo: 1, best: 1 });
});
