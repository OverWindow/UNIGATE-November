import assert from "node:assert/strict";
import { test } from "node:test";
import { ORBIT_TIMES } from "../src/lib/vocabulary/orbit-chart.ts";
import { makeOrbitTiles, ORBIT_BEAT, orbitCountdown, orbitCountdownOpacity, orbitPose } from "../src/lib/vocabulary/orbit-rhythm.ts";

const tiles = makeOrbitTiles(ORBIT_TIMES);

function bendAt(i) {
  const a = tiles[i - 1], b = tiles[i], c = tiles[i + 1];
  const dx = b.x - a.x, dy = b.y - a.y;
  const ex = c.x - b.x, ey = c.y - b.y;
  return Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey) * 180 / Math.PI;
}

test("returning phrases repeat their fingering, rhythm and corners", () => {
  function phrase(start, count) {
    const first = ORBIT_TIMES.indexOf(start);
    assert.ok(first >= 0);
    return tiles.slice(first + 1, first + 1 + count).map((tile, offset) => {
      const i = first + offset;
      const duration = ORBIT_TIMES[i + 1] - ORBIT_TIMES[i];
      return [tile.glyph, Math.round(duration * 4 / ORBIT_BEAT), Math.round(bendAt(i + 1) / 45) || 0];
    });
  }

  assert.deepEqual(phrase(15.426, 3), phrase(45.430, 3));
  assert.deepEqual(phrase(16.834, 16), phrase(31.832, 16));
  assert.deepEqual(phrase(76.830, 18), phrase(106.830, 18));
  assert.deepEqual(makeOrbitTiles(ORBIT_TIMES), tiles);
  const glyphs = tiles.slice(1).map(tile => tile.glyph);
  assert.deepEqual(glyphs.slice(0, 4), [..."ㄱㅑㅏㅁ"]);
  assert.deepEqual(new Set(glyphs), new Set("ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅐㅑㅓㅔㅕㅗㅛㅜㅠㅡㅣ"));
});

test("the path keeps its distinct 45° and 90° corners between unit steps", () => {
  const corners = [];
  for (let i = 1; i < tiles.length - 1; i++) {
    const b = tiles[i], c = tiles[i + 1];
    const angle = bendAt(i);
    const nearest = Math.round(angle / 45) * 45;
    // A recorded attack can be a few milliseconds either side of the ideal sixteenth.
    assert.ok(Math.abs(angle - nearest) < 4 && Math.abs(nearest) <= 90);
    assert.ok(Math.abs(Math.hypot(c.x - b.x, c.y - b.y) - 1) < 1e-8);
    if (nearest) corners.push({ at: ORBIT_TIMES[i - 1], angle: nearest });
  }
  assert.equal(corners[0].at, 7.458);
  for (const direction of [-90, -45, 45, 90]) assert.ok(corners.some(c => c.angle === direction));
  assert.ok(corners.filter(c => c.at >= 15 && c.at < 73).length >= 16);
  for (const start of [76.830, 106.830]) {
    const hook = corners.filter(c => c.at >= start && c.at < start + 4);
    assert.ok(hook.filter(c => Math.abs(c.angle) === 90).length >= 4);
    assert.ok(hook.some(c => Math.abs(c.angle) === 45));
  }
});

test("nonadjacent segments leave room for the full road width", () => {
  function distanceToSegment(point, start, end) {
    const dx = end.x - start.x, dy = end.y - start.y;
    const projection = ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy);
    const t = Math.max(0, Math.min(1, projection));
    return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
  }
  for (let i = 0; i < tiles.length - 1; i++) {
    const a = tiles[i], b = tiles[i + 1];
    for (let j = i + 2; j < tiles.length - 1; j++) {
      const c = tiles[j], d = tiles[j + 1];
      const clearance = Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d),
        distanceToSegment(c, a, b), distanceToSegment(d, a, b));
      // If unit segments cross, at least one endpoint is within 0.5 of the crossing.
      assert.ok(clearance >= 0.62, `overlapping road edges at steps ${i} and ${j}`);
    }
  }
});

test("the tile positions and reversal arrows alone give the timing of every subdivision", () => {
  let direction = 1;
  for (let i = 1; i < ORBIT_TIMES.length; i++) {
    if (tiles[i].turn) direction = tiles[i].turn === "cw" ? 1 : -1;
    // A straight path takes half a revolution. Read the extra or missing angle from the road.
    const beatsFromPath = (180 + direction * bendAt(i)) / 180;
    const duration = ORBIT_TIMES[i] - ORBIT_TIMES[i - 1];
    assert.ok(Math.abs(beatsFromPath * ORBIT_BEAT - duration) < 1e-9, `landing at ${ORBIT_TIMES[i]}s`);
  }
});

test("each reversal icon matches the direction the ball actually takes on departure", () => {
  let previous = "cw";
  const changes = [];
  for (const [i, time] of ORBIT_TIMES.entries()) {
    const start = ORBIT_TIMES[i - 1] ?? 0;
    const a = orbitPose(tiles, ORBIT_TIMES, start + 0.020);
    const b = orbitPose(tiles, ORBIT_TIMES, start + 0.040);
    const tile = tiles[i];
    const cross = (a.x - tile.x) * (b.y - tile.y) - (a.y - tile.y) * (b.x - tile.x);
    const actual = cross > 0 ? "cw" : "ccw";
    assert.equal(tile.turn, previous === actual ? undefined : actual, `leaving ${start}s for ${time}s`);
    if (actual !== previous) changes.push([start, actual]);
    previous = actual;
  }
  assert.deepEqual(changes, [[78.002, "ccw"], [78.939, "cw"], [108.002, "ccw"], [108.939, "cw"]]);
  assert.equal(tiles.at(-1).turn, undefined);
});

test("the intro orbits from playback time zero and counts three full seconds into the first landing", () => {
  const first = ORBIT_TIMES[0];
  for (const [time, count] of [[0, null], [0.707, null], [0.708, 3], [1.707, 3], [1.708, 2],
    [2.707, 2], [2.708, 1], [first - 1e-9, 1], [first, null], [first + 1, null]]) {
    assert.equal(orbitCountdown(first, time), count);
  }
  const delta = 0.025;
  for (let time = 0; time + delta < first; time += delta) {
    const a = orbitPose(tiles, ORBIT_TIMES, time);
    const b = orbitPose(tiles, ORBIT_TIMES, time + delta);
    assert.equal(a.pivot, 0);
    const cross = a.x * b.y - a.y * b.x;
    const dot = a.x * b.x + a.y * b.y;
    assert.ok(Math.abs(Math.atan2(cross, dot) - delta * Math.PI / ORBIT_BEAT) < 1e-8);
  }
  const arrival = orbitPose(tiles, ORBIT_TIMES, first - 1e-12);
  assert.ok(Math.hypot(arrival.x - tiles[1].x, arrival.y - tiles[1].y) < 1e-8);
  assert.equal(orbitPose(tiles, ORBIT_TIMES, first).pivot, 1);
});

test("the countdown shade fades throughout all three seconds and clears on the first landing", () => {
  const first = ORBIT_TIMES[0];
  let opacity = orbitCountdownOpacity(first, 0);
  assert.equal(opacity, 0.4);
  assert.equal(orbitCountdownOpacity(first, first - 3), opacity);
  for (let step = 1; step <= 120; step++) {
    const next = orbitCountdownOpacity(first, first - 3 + step / 40);
    assert.ok(next >= 0 && next < opacity);
    opacity = next;
  }
  assert.equal(orbitCountdownOpacity(first, first), 0);
  assert.equal(orbitCountdownOpacity(first, first + 2), 0);
});

test("both orbit directions advance at 384 degrees per second on every landing interval", () => {
  for (const [index, time] of ORBIT_TIMES.entries()) {
    const start = ORBIT_TIMES[index - 1] ?? time - ORBIT_BEAT;
    const interval = time - start;
    const pivot = tiles[index];
    let previous = orbitPose(tiles, ORBIT_TIMES, start);
    for (const fraction of [0.2, 0.4, 0.6, 0.8]) {
      const sample = orbitPose(tiles, ORBIT_TIMES, start + interval * fraction);
      const ax = previous.x - pivot.x, ay = previous.y - pivot.y;
      const bx = sample.x - pivot.x, by = sample.y - pivot.y;
      const angle = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
      const degreesPerSecond = angle * 180 / Math.PI / (interval / 5);
      assert.ok(Math.abs(degreesPerSecond - Math.sign(pivot.sweep) * 384) < 1e-8, `speed at ${time}s`);
      previous = sample;
    }
    const arrival = orbitPose(tiles, ORBIT_TIMES, time - 1e-12);
    const next = tiles[index + 1];
    assert.ok(Math.hypot(arrival.x - next.x, arrival.y - next.y) < 1e-8);
  }
});
