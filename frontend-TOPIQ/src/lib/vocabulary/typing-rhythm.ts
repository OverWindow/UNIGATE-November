export const LANES = [
  { glyph: "ㄱ", code: "KeyR", key: "R" },
  { glyph: "ㄴ", code: "KeyS", key: "S" },
  { glyph: "ㅓ", code: "KeyJ", key: "J" },
  { glyph: "ㅏ", code: "KeyK", key: "K" },
] as const;

export const CONSONANTS = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
export const VOWELS = [..."ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅜㅠㅡㅣ"];
const legacyCompoundVowels = new Set("ㅘㅙㅚㅝㅞㅟㅢ");

// The second letter on a key is its distinct shifted form in Dubeolsik.
const keyboard: Record<string, string> = {
  KeyQ: "ㅂㅃ", KeyW: "ㅈㅉ", KeyE: "ㄷㄸ", KeyR: "ㄱㄲ", KeyT: "ㅅㅆ",
  KeyY: "ㅛ", KeyU: "ㅕ", KeyI: "ㅑ", KeyO: "ㅐㅒ", KeyP: "ㅔㅖ",
  KeyA: "ㅁ", KeyS: "ㄴ", KeyD: "ㅇ", KeyF: "ㄹ", KeyG: "ㅎ",
  KeyH: "ㅗ", KeyJ: "ㅓ", KeyK: "ㅏ", KeyL: "ㅣ",
  KeyZ: "ㅋ", KeyX: "ㅌ", KeyC: "ㅊ", KeyV: "ㅍ", KeyB: "ㅠ", KeyN: "ㅜ", KeyM: "ㅡ",
};
const keyLabels = new Map<string, string>();
for (const [code, glyphs] of Object.entries(keyboard)) {
  const key = code.slice(3);
  keyLabels.set(glyphs[0], key);
  if (glyphs[1]) keyLabels.set(glyphs[1], `Shift+${key}`);
}

export function glyphForKey(code: string, shiftKey: boolean): string | undefined {
  const glyphs = keyboard[code];
  return (shiftKey ? glyphs?.[1] : undefined) ?? glyphs?.[0];
}

export function keyLabelForGlyph(glyph: string): string {
  return keyLabels.get(glyph) ?? "";
}

export function replaceLaneGlyph(glyphs: readonly string[], index: number, glyph: string): string[] {
  const next = [...glyphs];
  if (!glyphs[index] || !keyLabels.has(glyph)) return next;
  const previousLane = glyphs.indexOf(glyph);
  if (previousLane !== -1) next[previousLane] = glyphs[index];
  next[index] = glyph;
  return next;
}

export function parseSavedGlyphs(raw: string | null): string[] {
  const defaults = LANES.map(lane => lane.glyph);
  try {
    const saved: unknown = JSON.parse(raw ?? "null");
    if (Array.isArray(saved) && saved.length === LANES.length &&
      saved.every(glyph => keyLabels.has(glyph) || legacyCompoundVowels.has(glyph)) &&
      new Set(saved).size === LANES.length) {
      for (const [index, glyph] of saved.entries()) {
        if (!legacyCompoundVowels.has(glyph)) continue;
        // Old settings allowed two-keystroke vowels. Keep every playable lane in place.
        saved[index] = saved.includes(defaults[index])
          ? defaults.find(candidate => !saved.includes(candidate))
          : defaults[index];
      }
      return saved;
    }
  } catch { /* Use the defaults if the stored JSON is corrupt. */ }
  return defaults;
}

export const APPROACH_SECONDS = 1.55;
export const HIT_WINDOW = 0.14;

// Recorded accent times in seconds for Pixel Party. Each row follows one bar.
const taps: [time: number, lane: number][] = [
  // The opening kick goes to lane 0 and the backbeat to lane 3.
  [2.598, 0], [2.898, 2], [3.202, 3], [3.502, 2], [3.802, 0], [4.402, 3],
  [4.998, 0], [5.598, 3], [6.198, 0], [6.502, 1], [6.798, 3], [7.102, 2],
  [7.398, 0], [7.998, 3], [8.298, 2], [8.598, 0], [9.198, 3],
  [9.798, 0], [10.398, 3], [10.698, 2], [10.998, 0], [11.298, 1], [11.598, 3],
  [12.198, 0], [12.498, 2], [12.798, 3], [13.290, 1], [13.998, 3],
  [14.598, 0], [14.898, 2], [15.198, 3], [15.794, 0], [16.098, 1], [16.398, 3], [16.698, 2],
  [16.998, 0], [17.298, 1], [17.598, 3], [18.198, 0], [18.798, 3],
  // The two middle lanes pick out the synth between the drum accents.
  [19.398, 0], [19.994, 3], [20.594, 0], [20.898, 2], [21.198, 3], [21.502, 1],
  [21.798, 0], [22.290, 2], [22.998, 0], [23.298, 1], [23.598, 3],
  [24.198, 0], [24.798, 3], [25.398, 0], [25.698, 2], [25.994, 3], [26.298, 1],
  [26.598, 0], [27.090, 1], [27.798, 0], [28.098, 2], [28.394, 3], [28.698, 2],
  [28.998, 0], [29.298, 2], [29.598, 3], [30.102, 1], [30.498, 2], [30.798, 3],
  [31.398, 0], [31.696, 2], [31.998, 3], [32.498, 1], [33.194, 3], [33.498, 2],
  [33.798, 0], [34.398, 3], [34.698, 2], [34.994, 0], [35.594, 3], [35.898, 2],
  [36.194, 0], [36.798, 3], [37.102, 1], [37.394, 0], [37.994, 3],
  // The hook returns with the same fingering.
  [38.598, 0], [39.198, 3], [39.794, 0], [40.094, 2], [40.398, 3], [40.694, 1],
  [40.994, 0], [41.494, 2], [42.194, 0], [42.494, 1], [42.798, 3],
  [43.398, 0], [43.998, 3], [44.594, 0], [44.898, 2], [45.194, 3], [45.498, 1],
  [45.798, 0], [46.286, 1], [46.998, 0], [47.294, 2], [47.598, 3], [47.894, 2],
  [48.198, 0], [48.498, 2], [48.798, 3], [49.290, 1], [49.694, 2], [49.994, 3],
  [50.594, 0], [50.892, 2], [51.194, 3], [51.690, 1], [52.394, 3], [52.698, 2],
  [52.994, 0], [53.594, 3], [53.898, 2], [54.194, 0], [54.794, 3],
  [55.398, 0], [55.994, 3], [56.594, 0], [57.194, 3], [57.494, 2],
  // The bridge answers the drums with a higher synth line.
  [57.794, 0], [58.094, 1], [58.394, 3], [58.694, 2], [58.994, 0], [59.294, 1], [59.594, 3], [59.894, 2],
  [60.194, 0], [60.494, 2], [60.990, 2], [61.286, 2], [61.998, 3],
  [62.594, 0], [62.894, 2], [63.194, 3], [63.494, 2], [63.794, 0], [64.094, 1], [64.398, 3],
  [64.994, 0], [65.594, 3], [65.894, 2], [66.398, 2], [66.794, 3], [67.094, 1],
  [67.394, 0], [67.694, 1], [67.994, 3], [68.294, 2], [68.594, 0], [68.894, 1], [69.194, 3], [69.494, 2],
  [69.794, 0], [70.094, 2], [70.590, 2], [70.886, 2], [71.594, 3],
  [72.194, 0], [72.498, 2], [72.794, 3], [73.094, 2], [73.394, 0], [73.994, 3], [74.294, 1],
  [74.594, 0], [74.894, 1], [75.194, 3], [75.494, 1], [75.794, 0], [76.694, 2],
  // Final hook repeats, each with its own turnaround.
  [76.994, 0], [77.594, 3], [78.194, 0], [78.494, 2], [78.798, 3], [79.098, 1],
  [79.390, 0], [79.886, 2], [80.594, 0], [80.894, 1], [81.194, 3],
  [81.794, 0], [82.394, 3], [82.994, 0], [83.294, 2], [83.594, 3], [83.894, 1],
  [84.194, 0], [84.686, 1], [85.394, 0], [85.694, 2], [85.994, 3], [86.294, 2],
  [86.594, 0], [86.894, 2], [87.194, 3], [87.686, 1], [88.094, 2], [88.394, 3],
  [88.994, 0], [89.292, 2], [89.594, 3], [90.086, 1], [90.794, 3], [91.094, 2],
  [91.394, 0], [91.994, 3], [92.594, 0], [92.890, 1], [93.194, 3], [93.490, 2],
  [93.794, 0], [94.590, 2], [94.994, 1], [95.594, 3],
  [96.194, 0], [96.794, 3], [97.394, 0], [97.694, 2], [97.994, 3], [98.294, 1],
  [98.594, 0], [99.086, 2], [99.794, 0], [100.094, 1], [100.394, 3],
  [100.994, 0], [101.594, 3], [102.194, 0], [102.494, 2], [102.794, 3], [103.094, 1],
  [103.394, 0], [103.886, 1], [104.594, 0], [104.898, 2], [105.194, 3], [105.490, 2],
  [105.794, 0], [106.094, 2], [106.394, 3], [106.886, 1], [107.290, 2], [107.594, 3],
  [108.194, 0], [108.492, 2], [108.794, 3], [109.286, 1], [109.994, 3], [110.290, 2],
  [110.594, 0], [111.194, 3], [111.490, 2], [111.794, 0], [112.394, 3],
  // The drums leave a break here while the lead plays on.
  [112.994, 0], [114.082, 2], [114.490, 1], [114.794, 3], [115.090, 2],
  [115.394, 0], [115.694, 2], [116.002, 3], [116.482, 1], [117.190, 3],
  [117.790, 0], [118.286, 2], [118.690, 1], [118.990, 0], [119.482, 2], [119.890, 1],
  // A, B-flat, A, E, then three repeated Cs before the final drum tail.
  [120.190, 0], [120.490, 0], [120.790, 1], [121.086, 0], [121.386, 3], [121.882, 2], [122.182, 2], [122.482, 2],
];

export const CHART = taps.map(([time, lane]) => ({ time, lane }));

export function judgeHit(deltaSeconds: number) {
  const distance = Math.abs(deltaSeconds);
  if (distance <= 0.065) return "perfect";
  if (distance <= HIT_WINDOW) return "good";
  return null;
}
