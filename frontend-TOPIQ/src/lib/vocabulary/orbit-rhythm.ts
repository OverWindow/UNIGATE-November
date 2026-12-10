export const ORBIT_BEAT = 60 / 128;
const ANGULAR_SPEED = Math.PI / ORBIT_BEAT;
export const HIT_WINDOW = 0.105;
const PERFECT_WINDOW = 0.05;
const PHRASE = ["ㄱㅑㅏㅁ", "ㄴㅕㅓㄹ", "ㄷㅛㅗㅂ", "ㅅㅠㅜㅇ", "ㅈㅐㅡㅊ", "ㅋㅔㅣㅌ", "ㅍㅐㄱㅏ", "ㅎㅔㄴㅓ"];

export type OrbitGrade = "perfect" | "early" | "late" | "miss";
export type OrbitFeedback = OrbitGrade | "offbeat" | "wrong";
export type OrbitTile = {
  x: number;
  y: number;
  glyph: string;
  sweep: number;
  turn?: "cw" | "ccw";
};

function glyphAtTick(tick: number) {
  if (tick % 4 === 2) return Math.floor(tick / 16) % 2 === 0 ? "ㅈ" : "ㅗ";
  // A sixteenth-note displacement keeps the fingering of its nearest beat.
  const beat = Math.round(tick / 4);
  return PHRASE[Math.floor(beat / 4) % PHRASE.length][beat % 4];
}

export function makeOrbitTiles(times: readonly number[]): OrbitTile[] {
  const tiles: OrbitTile[] = [{ x: 0, y: 0, glyph: "○", sweep: 0 }];
  let previousWasEighth = false;
  let sign = 1;
  let heading = 0;
  times.forEach((time, index) => {
    const tick = Math.round((time - times[0]) * 4 / ORBIT_BEAT);
    const from = tiles[index];
    const duration = index ? time - times[index - 1] : ORBIT_BEAT;
    const isEighth = Math.round(duration * 4 / ORBIT_BEAT) === 2;
    // Reverse on the second of two eighth notes to fold the turn back onto the main path.
    if (previousWasEighth && isEighth) {
      sign *= -1;
      from.turn = sign < 0 ? "ccw" : "cw";
    }
    // Each moving ball starts behind its pivot. The recorded interval determines where it lands.
    from.sweep = sign * ANGULAR_SPEED * duration;
    heading += from.sweep - sign * Math.PI;
    previousWasEighth = isEighth;
    tiles.push({ x: from.x + Math.cos(heading), y: from.y + Math.sin(heading), glyph: glyphAtTick(tick), sweep: 0 });
  });
  return tiles;
}

export function orbitCountdown(firstTime: number, time: number): 3 | 2 | 1 | null {
  if (time < 0 || time >= firstTime) return null;
  // Compare whole microseconds so decimal attack times land on the exact displayed second.
  const microseconds = Math.round((firstTime - time) * 1_000_000);
  if (microseconds <= 1_000_000) return 1;
  if (microseconds <= 2_000_000) return 2;
  if (microseconds <= 3_000_000) return 3;
  return null;
}

export function orbitCountdownOpacity(firstTime: number, time: number) {
  const remaining = Math.min(1, Math.max(0, (firstTime - time) / 3));
  return 0.4 * remaining;
}

// The guide exchanges pivots on the attack even while a late input can still earn the tile.
export function orbitPose(tiles: readonly OrbitTile[], times: readonly number[], time: number) {
  let pivot = 0, end = times.length;
  while (pivot < end) {
    const mid = (pivot + end) >>> 1;
    if (times[mid] <= time) pivot = mid + 1;
    else end = mid;
  }
  const anchor = tiles[pivot];
  const previous = tiles[pivot - 1] ?? { x: anchor.x - 1, y: anchor.y };
  if (pivot === times.length) return { pivot, x: previous.x, y: previous.y, progress: 0 };
  const start = pivot === 0 ? times[0] - ORBIT_BEAT : times[pivot - 1];
  const elapsed = time - start;
  const progress = Math.max(0, Math.min(1, elapsed / (times[pivot] - start)));
  const from = Math.atan2(previous.y - anchor.y, previous.x - anchor.x);
  // Extend the first swing backwards through the intro, keeping the camera at its starting tile.
  const angle = from + Math.sign(anchor.sweep) * ANGULAR_SPEED * elapsed;
  return { pivot, x: anchor.x + Math.cos(angle), y: anchor.y + Math.sin(angle), progress };
}

export function createOrbitRound() {
  return { grades: [] as OrbitGrade[], comboBreaks: new Set<number>(), lastHitTile: 0 };
}

type OrbitRound = ReturnType<typeof createOrbitRound>;

export function expireOrbitNotes({ grades }: OrbitRound, times: readonly number[], time: number) {
  while (grades.length < times.length && time > times[grades.length] + HIT_WINDOW) grades.push("miss");
}

export function tapOrbitNote(
  round: OrbitRound, times: readonly number[], tiles: readonly OrbitTile[], time: number, glyph: string,
): OrbitFeedback | undefined {
  if (!Number.isFinite(time)) return;
  expireOrbitNotes(round, times, time);
  const { grades, comboBreaks } = round;
  // A delayed browser event can arrive after a frame has provisionally marked its note missed.
  const index = times.findIndex(note => Math.abs(time - note) <= HIT_WINDOW);
  if (index < 0) {
    const upcoming = times.findIndex(note => note > time);
    if (upcoming < 0 || time < times[0] - ORBIT_BEAT) return;
    // A stray press breaks the current combo. The upcoming tile still has its full hit window.
    if (upcoming > 0) comboBreaks.add(upcoming);
    return "offbeat";
  }
  if (grades[index] && grades[index] !== "miss") return;
  if (glyph !== tiles[index + 1].glyph) {
    comboBreaks.add(index);
    return "wrong";
  }
  const delta = time - times[index];
  const grade = Math.abs(delta) <= PERFECT_WINDOW ? "perfect" : delta < 0 ? "early" : "late";
  grades[index] = grade;
  round.lastHitTile = index + 1;
  return grade;
}

export function orbitScore({ grades, comboBreaks }: OrbitRound) {
  let hits = 0, score = 0, combo = 0, best = 0;
  for (const [index, grade] of grades.entries()) {
    if (comboBreaks.has(index)) combo = 0;
    if (grade === "miss") { combo = 0; continue; }
    hits++;
    combo++;
    best = Math.max(best, combo);
    score += grade === "perfect" ? 100 : 60;
  }
  return { hits, score, combo: comboBreaks.has(grades.length) ? 0 : combo, best };
}
