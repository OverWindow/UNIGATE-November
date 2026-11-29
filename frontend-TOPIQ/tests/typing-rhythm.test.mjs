import assert from "node:assert/strict";
import { test } from "node:test";
import {
  APPROACH_SECONDS, CHART, CONSONANTS, HIT_WINDOW, LANES, VOWELS,
  glyphForKey, judgeHit, keyLabelForGlyph, parseSavedGlyphs, replaceLaneGlyph,
} from "../src/lib/vocabulary/typing-rhythm.ts";

test("changing or swapping lane glyphs also changes their playable keys", () => {
  const defaults = LANES.map(lane => lane.glyph);
  const changed = replaceLaneGlyph(defaults, 0, "ㅁ");
  assert.deepEqual(changed, ["ㅁ", "ㄴ", "ㅓ", "ㅏ"]);
  const swapped = replaceLaneGlyph(changed, 2, "ㅁ");
  assert.deepEqual(swapped, ["ㅓ", "ㄴ", "ㅁ", "ㅏ"]);
  assert.deepEqual(swapped.map(keyLabelForGlyph), ["J", "S", "A", "K"]);
  assert.equal(swapped.indexOf(glyphForKey("KeyA", false)), 2);
  assert.equal(swapped.indexOf(glyphForKey("KeyR", false)), -1);
  assert.deepEqual(replaceLaneGlyph(changed, 0, "A"), changed);
  assert.deepEqual(defaults, ["ㄱ", "ㄴ", "ㅓ", "ㅏ"]);
  assert.deepEqual(LANES.map(lane => lane.code), ["KeyR", "KeyS", "KeyJ", "KeyK"]);
});

test("every selectable glyph matches its physical Dubeolsik key and modifier", () => {
  assert.equal(CONSONANTS.length, 19);
  assert.equal(VOWELS.length, 14);
  const glyphs = [...CONSONANTS, ...VOWELS];
  assert.equal(new Set(glyphs).size, 33);
  const labels = glyphs.map(keyLabelForGlyph);
  assert.equal(new Set(labels).size, 33);
  for (const [index, label] of labels.entries()) {
    const code = "Key" + label.at(-1);
    assert.equal(glyphForKey(code, label.startsWith("Shift+")), glyphs[index]);
  }
  for (const [letter, glyph] of Object.entries({ Q:"ㅃ", W:"ㅉ", E:"ㄸ", R:"ㄲ", T:"ㅆ", O:"ㅒ", P:"ㅖ" })) {
    assert.equal(glyphForKey("Key" + letter, true), glyph);
    assert.equal(keyLabelForGlyph(glyph), "Shift+" + letter);
  }
  assert.equal(glyphForKey("KeyA", true), "ㅁ");
  assert.equal(glyphForKey("Space", false), undefined);
  assert.equal(keyLabelForGlyph("ㅘ"), "");
});

test("saved settings accept exactly four distinct supported Hangul letters", () => {
  const defaults = LANES.map(lane => lane.glyph);
  const custom = ["ㅉ", "ㅒ", "ㅎ", "ㅣ"];
  assert.deepEqual(parseSavedGlyphs(JSON.stringify(custom)), custom);
  for (const raw of [null, "{", "{}", "[]", '["ㄱ","ㄱ","ㅏ","ㅣ"]', '["ㄱ","ㄷ","ㅣ","가"]',
    '["ㄱ","ㄷ","ㅣ",1]', '["ㄱ","ㄷ","ㅣ","ㅓ","ㅕ"]']) {
    assert.deepEqual(parseSavedGlyphs(raw), defaults);
  }
});

test("legacy compound vowels use free defaults without changing playable lanes", () => {
  for (const glyph of [..."ㅘㅙㅚㅝㅞㅟㅢ"]) {
    assert.deepEqual(parseSavedGlyphs(JSON.stringify(["ㅁ", "ㅒ", glyph, "ㅃ"])), ["ㅁ", "ㅒ", "ㅓ", "ㅃ"]);
  }
  assert.deepEqual(parseSavedGlyphs('["ㅘ","ㄱ","ㅙ","ㅏ"]'), ["ㄴ", "ㄱ", "ㅓ", "ㅏ"]);
  assert.deepEqual(parseSavedGlyphs('["ㅘ","ㅙ","ㅚ","ㅟ"]'), ["ㄱ", "ㄴ", "ㅓ", "ㅏ"]);
});

test("the chart has a count-in, playable gaps and time to judge its last note", () => {
  assert.deepEqual(LANES.map(({ glyph, code }) => [glyph, code]), [
    ["ㄱ", "KeyR"], ["ㄴ", "KeyS"], ["ㅓ", "KeyJ"], ["ㅏ", "KeyK"],
  ]);
  assert.ok(CHART[0].time > APPROACH_SECONDS);
  assert.ok(CHART.at(-1).time + HIT_WINDOW < 124.0935);
  assert.equal(new Set(CHART.map(note => note.lane)).size, 4);
  for (const [index, note] of CHART.entries()) {
    assert.ok(LANES[note.lane]);
    if (index > 0) assert.ok(note.time - CHART[index - 1].time > 2 * HIT_WINDOW);
  }
});

test("the prominent recorded backbeats use the same lane on each return", () => {
  for (const attack of [5.598, 19.996, 21.196, 25.996, 39.196, 40.396, 59.592, 77.594, 78.796, 96.796, 97.994]) {
    assert.ok(CHART.some(note => note.lane === 3 && Math.abs(note.time - attack) < 0.015), `missing backbeat at ${attack}s`);
  }
});

test("lead notes land on the synth entrances across the hook, bridge and outro", () => {
  for (const attack of [3.494, 6.490, 20.896, 22.290, 27.090, 30.100, 32.490, 59.292,
    60.987, 64.092, 66.395, 114.080, 116.482, 118.282, 118.687, 119.480]) {
    assert.ok(CHART.some(note => Math.abs(note.time - attack) < 0.015), `missing lead at ${attack}s`);
  }
  const ending = CHART.slice(-3);
  for (const [index, attack] of [121.880, 122.180, 122.480].entries()) {
    assert.ok(Math.abs(ending[index].time - attack) < 0.015);
    assert.equal(ending[index].lane, ending[0].lane);
  }
});

test("all four statements of the six-bar hook share a rhythm and fingering", () => {
  const opening = 19.35;
  const phraseAt = start => CHART.filter(note => note.time >= start && note.time < start + 14.4);
  const hook = phraseAt(opening);
  assert.equal(hook.length, 35);
  for (const offset of [19.2, 57.6, 76.8]) {
    const reprise = phraseAt(opening + offset);
    assert.deepEqual(reprise.map(note => note.lane), hook.map(note => note.lane));
    for (const [index, note] of hook.entries()) {
      assert.ok(Math.abs(reprise[index].time - note.time - offset) < 0.020);
    }
  }
});

test("the hook C5 and bridge D5 pickups return on the same lead lane", () => {
  for (const attack of [31.696, 50.892, 89.292, 108.492, 62.894, 72.498]) {
    assert.ok(CHART.some(note => note.lane === 2 && Math.abs(note.time - attack) < 0.015),
      `missing synth pickup at ${attack}s`);
  }
});

test("early and late hits use the same inclusive timing windows", () => {
  assert.equal(judgeHit(0), "perfect");
  for (const sign of [-1, 1]) {
    assert.equal(judgeHit(sign * 0.065), "perfect");
    assert.equal(judgeHit(sign * 0.066), "good");
    assert.equal(judgeHit(sign * HIT_WINDOW), "good");
    assert.equal(judgeHit(sign * (HIT_WINDOW + 0.001)), null);
  }
});
