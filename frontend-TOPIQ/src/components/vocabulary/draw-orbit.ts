import { ORBIT_BEAT, type OrbitGrade, type OrbitTile } from "@/lib/vocabulary/orbit-rhythm";

type Pose = { pivot: number; x: number; y: number; progress: number };
type Box = { x: number; y: number; w: number; h: number };

const red = { rim: "#ffc6bd", light: "#fa8c87", color: "#cd2e3a", shade: "#842535", muted: "#aa5760" };
const blue = { rim: "#c4dcff", light: "#76a7ec", color: "#0047a0", shade: "#1c3469", muted: "#4b6799" };
const gradesInk = { perfect: "#fff0ad", early: "#ffd398", late: "#ffd398", miss: "#843f45" };
const lastCamera = new WeakMap<CanvasRenderingContext2D, { x: number; y: number; time: number }>();
const turn = 2 * Math.PI;

function paintScenery(
  ctx: CanvasRenderingContext2D, image: HTMLImageElement, width: number, height: number,
  travel: number, cameraY: number,
) {
  const iw = image.naturalWidth, ih = image.naturalHeight;
  const scale = 1.16 * Math.max(width / iw, height / ih);
  const cropW = width / scale, cropH = height / scale;
  // Keep the tower near the center of a portrait crop as the river pans past.
  const pan = Math.min(iw - cropW, cropW * .36);
  const left = Math.max(0, Math.min(iw - cropW - pan, iw * .53 - (cropW + pan) / 2));
  const sx = left + Math.max(0, Math.min(1, travel)) * pan;
  const drift = Math.max(-.025, Math.min(.025, cameraY * .004)) * cropH;
  const sy = Math.max(0, Math.min(ih - cropH, ih * .535 - cropH / 2 + drift));
  ctx.drawImage(image, sx, sy, cropW, cropH, 0, 0, width, height);
  ctx.fillStyle = "rgba(9, 22, 34, 0.17)";
  ctx.fillRect(0, 0, width, height);
}

// Boxes use a center and half-extents so tile and label collisions share one calculation.
function intersection(a: Box, b: Box) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x - a.w, b.x - b.w);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y - a.h, b.y - b.h);
  return Math.max(0, w) * Math.max(0, h);
}

function paintTurnMarkers(
  ctx: CanvasRenderingContext2D, tiles: readonly OrbitTile[], sections: readonly Section[], first: number, pivot: number, last: number,
  originX: number, originY: number, unit: number, width: number, height: number,
) {
  let firstTurn = pivot;
  while (firstTurn <= last && !tiles[firstTurn].turn) firstTurn++;
  if (firstTurn > last) return;
  const halfTile = unit * .33;
  // Leave space for the longest localized verdict even between hits so badges stay put.
  const cueWidth = width < 500 ? 164 : 212, cueHeight = width < 500 ? 30 : 38;
  const obstacles: Box[] = [{
    x: 8 + cueWidth / 2, y: height - 8 - cueHeight / 2, w: cueWidth / 2 + 3, h: cueHeight / 2 + 3,
  }];
  // Bound the actual road between sections, including its beveled underside.
  for (let j = 1; j < sections.length; j++) {
    const a = sections[j - 1], b = sections[j];
    const left = Math.min(a.lx, a.rx, b.lx, b.rx) - 2, right = Math.max(a.lx, a.rx, b.lx, b.rx) + 2;
    const top = Math.min(a.ly, a.ry, b.ly, b.ry) - 2, bottom = Math.max(a.ly, a.ry, b.ly, b.ry) + unit * .075 + 2;
    if (right < 0 || left > width || bottom < 0 || top > height) continue;
    obstacles.push({ x: (left + right) / 2, y: (top + bottom) / 2, w: (right - left) / 2, h: (bottom - top) / 2 });
  }
  const font = Math.max(14, Math.min(18, Math.round(unit * .24)));
  const w = Math.ceil(font * .73), h = Math.ceil(font * .66);
  ctx.font = `700 ${font}px Pretendard, "Malgun Gothic", "Segoe UI Symbol", sans-serif`;
  for (let i = firstTurn; i <= last; i++) {
    const tile = tiles[i];
    if (!tile.turn) continue;
    const x = originX + tile.x * unit, y = originY + tile.y * unit;
    if (x < halfTile || x > width - halfTile || y < halfTile || y > height - halfTile) continue;
    const gapX = halfTile + w + 4, gapY = halfTile + h + 4;
    const bend = sections[2 * (i - first) + 1];
    const span = Math.hypot(bend.lx - bend.rx, bend.ly - bend.ry);
    const nx = (bend.lx - bend.rx) / span, ny = (bend.ly - bend.ry) / span;
    const gap = span / 2 + Math.abs(nx) * w + Math.abs(ny) * h + 6;
    const candidates = [
      { x: x + nx * gap, y: y + ny * gap, w, h }, { x: x - nx * gap, y: y - ny * gap, w, h },
      { x, y: y - gapY, w, h }, { x, y: y + gapY, w, h },
      { x: x - gapX, y, w, h }, { x: x + gapX, y, w, h },
      { x, y: y - gapY - 2 * h - 3, w, h }, { x, y: y + gapY + 2 * h + 3, w, h },
    ];
    let box = candidates[0], best = Infinity;
    for (const candidate of candidates) {
      candidate.x = Math.max(w + 8, Math.min(width - w - 8, candidate.x));
      candidate.y = Math.max(h + 8, Math.min(height - h - 8, candidate.y));
      let cost = 0;
      for (const other of obstacles) cost += intersection(candidate, other);
      if (cost < best) { box = candidate; best = cost; }
      if (cost === 0) break;
    }
    // Farther previews can wait a frame rather than cover a nearer instruction.
    if (best > .5 && i > pivot + 1) continue;
    obstacles.push({ ...box, w: w + 2, h: h + 2 });
    // Land the pointer inside its own slab, even when two letters are close on screen.
    const distance = Math.hypot(x - box.x, y - box.y);
    const ux = (x - box.x) / distance, uy = (y - box.y) / distance;
    const tipX = x - ux * unit * .28, tipY = y - uy * unit * .28;
    const base = Math.min(w / Math.abs(ux), h / Math.abs(uy)) - 3;
    const baseX = box.x + ux * base, baseY = box.y + uy * base;
    ctx.fillStyle = "#382c36";
    ctx.strokeStyle = "#f3e5d2";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(baseX - uy * 3, baseY + ux * 3);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(baseX + uy * 3, baseY - ux * 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(box.x - w, box.y - h, 2 * w, 2 * h, h * .75);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f3e5d2";
    ctx.fillText(tile.turn === "cw" ? "↷" : "↶", box.x, box.y + .5);
  }
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, turn);
}

type Section = { lx: number; ly: number; rx: number; ry: number };

function roadSections(tiles: readonly OrbitTile[], first: number, last: number, ox: number, oy: number, unit: number) {
  const sections: Section[] = [];
  const halfWidth = unit * .31;
  function section(x: number, y: number, nx: number, ny: number) {
    const cx = ox + x * unit, cy = oy + y * unit;
    sections.push({ lx: cx + nx * halfWidth, ly: cy + ny * halfWidth, rx: cx - nx * halfWidth, ry: cy - ny * halfWidth });
  }
  for (let i = first; i <= last; i++) {
    const tile = tiles[i], prev = tiles[i - 1], next = tiles[i + 1];
    // Neighboring centers are one unit apart. Extend the end caps by half a cell.
    const ax = prev ? tile.x - prev.x : next ? next.x - tile.x : 1;
    const ay = prev ? tile.y - prev.y : next ? next.y - tile.y : 0;
    const bx = next ? next.x - tile.x : ax, by = next ? next.y - tile.y : ay;
    if (i === first) section(tile.x - ax / 2, tile.y - ay / 2, ay, -ax);
    // Intersect the parallel offset edges at this bend. The next seam is shared by both slabs.
    const miter = 1 / Math.max(.5, 1 + ax * bx + ay * by);
    section(tile.x, tile.y, (ay + by) * miter, -(ax + bx) * miter);
    section(tile.x + bx / 2, tile.y + by / 2, by, -bx);
  }
  return sections;
}

function roadFace(ctx: CanvasRenderingContext2D, sections: Section[], start: number, end: number, drop = 0) {
  ctx.beginPath();
  ctx.moveTo(sections[start].lx, sections[start].ly + drop);
  for (let i = start + 1; i <= end; i++) ctx.lineTo(sections[i].lx, sections[i].ly + drop);
  for (let i = end; i >= start; i--) ctx.lineTo(sections[i].rx, sections[i].ry + drop);
  ctx.closePath();
}

function paintRoad(
  ctx: CanvasRenderingContext2D, sections: Section[], first: number, pivot: number,
  grades: readonly OrbitGrade[], width: number, height: number, unit: number,
) {
  const end = sections.length - 1;
  const depth = Math.max(2, unit * .075);
  roadFace(ctx, sections, 0, end, depth + 2);
  ctx.fillStyle = "rgba(38, 27, 38, .38)";
  ctx.fill();
  roadFace(ctx, sections, 0, end, depth);
  ctx.fillStyle = "#795f5c";
  ctx.fill();
  ctx.strokeStyle = "#58474d";
  ctx.lineWidth = 1;
  ctx.stroke();
  // A continuous foundation beneath the touching slabs prevents translucent raster seams.
  roadFace(ctx, sections, 0, end);
  ctx.fillStyle = "#bd9e89";
  ctx.fill();
  for (let j = 0; j < end; j += 2) {
    const bend = sections[j + 1];
    const x = (bend.lx + bend.rx) / 2, y = (bend.ly + bend.ry) / 2;
    if (x < -unit || x > width + unit || y < -unit || y > height + unit) continue;
    const i = first + j / 2;
    const missed = grades[i - 1] === "miss", passed = i < pivot, target = i === pivot + 1;
    const face = ctx.createLinearGradient(x - unit * .24, y - unit * .28, x + unit * .24, y + unit * .28);
    face.addColorStop(0, missed ? "#bba8a6" : passed ? "#c6ae9f" : target ? "#fff0cb" : "#e6c9aa");
    face.addColorStop(1, missed ? "#9e8a8c" : passed ? "#a28b84" : target ? "#dbb994" : "#bc9c8b");
    roadFace(ctx, sections, j, j + 2);
    ctx.fillStyle = face;
    ctx.fill();
  }
  ctx.beginPath();
  for (let j = 2; j < end; j += 2) {
    const seam = sections[j];
    ctx.moveTo(seam.lx, seam.ly);
    ctx.lineTo(seam.rx, seam.ry);
  }
  ctx.strokeStyle = "#987b71";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sections[0].lx, sections[0].ly);
  for (let j = 1; j <= end; j++) ctx.lineTo(sections[j].lx, sections[j].ly);
  ctx.strokeStyle = "#f4d9b8";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sections[0].rx, sections[0].ry);
  for (let j = 1; j <= end; j++) ctx.lineTo(sections[j].rx, sections[j].ry);
  ctx.strokeStyle = "#9f7f73";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function trail(
  ctx: CanvasRenderingContext2D, px: number, py: number, mx: number, my: number,
  unit: number, swept: number, ink: typeof red,
) {
  const span = Math.sign(swept) * Math.min(.70, Math.abs(swept));
  if (Math.abs(span) < .12) return;
  const heading = Math.atan2(my - py, mx - px);
  const tx = px + Math.cos(heading - span) * unit, ty = py + Math.sin(heading - span) * unit;
  const dx = Math.cos(heading), dy = Math.sin(heading);
  const midX = Math.cos(heading - span / 2), midY = Math.sin(heading - span / 2);
  const control = unit / Math.cos(span / 2), band = unit * .105;
  const tint = ctx.createLinearGradient(tx, ty, mx, my);
  tint.addColorStop(0, ink.color + "00");
  tint.addColorStop(.52, ink.color + "65");
  tint.addColorStop(1, ink.color + "df");
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.quadraticCurveTo(px + midX * (control + band * .4), py + midY * (control + band * .4), mx + dx * band, my + dy * band);
  ctx.lineTo(mx - dx * band, my - dy * band);
  ctx.quadraticCurveTo(px + midX * (control - band * .4), py + midY * (control - band * .4), tx, ty);
  ctx.closePath();
  ctx.fillStyle = tint;
  ctx.fill();
}

function orb(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, ink: typeof red, squash: number, missed = false) {
  ctx.save();
  if (squash) {
    ctx.translate(x, y);
    ctx.scale(1 + squash, 1 - squash);
    ctx.translate(-x, -y);
  }
  const surface = ctx.createRadialGradient(x - radius * .33, y - radius * .4, 0, x, y, radius);
  surface.addColorStop(0, ink.light);
  surface.addColorStop(.55, missed ? ink.muted : ink.color);
  surface.addColorStop(1, ink.shade);
  circle(ctx, x, y, radius);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.strokeStyle = ink.rim;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}

function orbGlyph(ctx: CanvasRenderingContext2D, glyph: string, x: number, y: number, ink: typeof red) {
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink.shade;
  ctx.strokeText(glyph, x, y + 1);
  ctx.fillStyle = "#fff9f2";
  ctx.fillText(glyph, x, y + 1);
}

export function drawOrbit(
  ctx: CanvasRenderingContext2D, width: number, height: number, tiles: readonly OrbitTile[],
  pose: Pose, grades: readonly OrbitGrade[], songTime: number, scenery?: HTMLImageElement | null,
  hit?: { tileIndex: number; at: number } | null,
) {
  ctx.clearRect(0, 0, width, height);
  const pivot = tiles[pose.pivot];
  if (!pivot || width <= 0 || height <= 0) return;
  const next = tiles[pose.pivot + 1];
  const unit = Math.min(88, width / 5.8, height / 4.4);
  const goalX = pivot.x + ((next?.x ?? pivot.x) - pivot.x) * pose.progress;
  const goalY = pivot.y + ((next?.y ?? pivot.y) - pivot.y) * pose.progress;
  const camera = lastCamera.get(ctx);
  const elapsed = camera ? songTime - camera.time : -1;
  // Smooth only the scenery. Both balls stay at the exact audio-clock position.
  const blend = elapsed >= 0 ? 1 - Math.exp(-elapsed * 7) : 1;
  const cameraX = camera ? camera.x + (goalX - camera.x) * blend : goalX;
  const cameraY = camera ? camera.y + (goalY - camera.y) * blend : goalY;
  lastCamera.set(ctx, { x: cameraX, y: cameraY, time: songTime });
  const originX = width * .36 - cameraX * unit;
  const originY = height * .5 - cameraY * unit;
  const px = originX + pivot.x * unit;
  const py = originY + pivot.y * unit;
  const mx = originX + pose.x * unit;
  const my = originY + pose.y * unit;
  const anchor = pose.pivot % 2 === 0 ? red : blue;
  const moving = pose.pivot % 2 === 0 ? blue : red;

  ctx.save();
  if (scenery?.complete && scenery.naturalWidth && scenery.naturalHeight) {
    const distance = tiles[tiles.length - 1].x - tiles[0].x;
    const travel = distance === 0 ? 0 : (cameraX - tiles[0].x) / distance;
    paintScenery(ctx, scenery, width, height, travel, cameraY - tiles[0].y);
  }

  const span = Math.min(64, Math.ceil(width / unit * 1.8) + 6);
  const first = Math.max(0, pose.pivot - Math.ceil(span / 2));
  const last = Math.min(tiles.length - 1, pose.pivot + span);
  ctx.lineCap = "round";
  ctx.lineJoin = "miter";
  const sections = roadSections(tiles, first, last, originX, originY, unit);
  paintRoad(ctx, sections, first, pose.pivot, grades, width, height, unit);

  if (next) {
    circle(ctx, px, py, unit);
    ctx.setLineDash([1.4, 6]);
    ctx.strokeStyle = "rgba(247, 234, 219, .43)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    const swept = pivot.sweep * (pose.pivot === 0 ? Math.max(0, songTime) / ORBIT_BEAT : pose.progress);
    trail(ctx, px, py, mx, my, unit, swept, moving);
  }

  const side = unit * .66;
  let squash = 0;
  const age = hit ? (songTime - hit.at) / .105 : 1;
  const hitGrade = hit && grades[hit.tileIndex - 1];
  if (hit && hitGrade && hitGrade !== "miss" && age >= 0 && age < 1) {
    const landing = tiles[hit.tileIndex];
    circle(ctx, originX + landing.x * unit, originY + landing.y * unit, unit * (.28 + .23 * age));
    ctx.save();
    ctx.globalAlpha = 1 - age;
    ctx.strokeStyle = "#fff4dc";
    ctx.shadowColor = "#634857";
    ctx.shadowBlur = 2;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    squash = .20 * (1 - age) ** 2 * Math.cos(Math.PI * 1.6 * age);
  }
  const overTarget = next && Math.hypot(pose.x - next.x, pose.y - next.y) < .23;
  ctx.font = `700 ${Math.round(side * .49)}px Pretendard, "Malgun Gothic", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = first; i <= last; i++) {
    const tile = tiles[i];
    const x = originX + tile.x * unit, y = originY + tile.y * unit;
    if (x < -side || x > width + side || y < -side || y > height + side) continue;
    const target = i === pose.pivot + 1;
    const passed = i < pose.pivot;
    const grade = grades[i - 1];
    const lost = grade === "miss";
    if (target) {
      circle(ctx, x, y, unit * .27);
      ctx.strokeStyle = "rgba(98, 66, 73, .67)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.fillStyle = lost || passed ? "#59484e" : "#3a2c36";
    if (i !== pose.pivot && !(target && overTarget)) ctx.fillText(tile.glyph, x, y);

    if (lost) {
      const cx = x + side * .37, cy = y - side * .16;
      const arm = Math.max(2.5, side * .055);
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy - arm);
      ctx.lineTo(cx + arm, cy + arm);
      ctx.moveTo(cx + arm, cy - arm);
      ctx.lineTo(cx - arm, cy + arm);
      ctx.lineWidth = 2;
      ctx.strokeStyle = gradesInk.miss;
      ctx.stroke();
    } else if (grade) {
      ctx.fillStyle = gradesInk[grade];
      ctx.fillRect(x - side * .15, y + side * .36, side * .3, 2);
    }
  }
  const radius = side * .38;
  orb(ctx, px, py, radius, anchor, hit?.tileIndex === pose.pivot ? squash : 0, grades[pose.pivot - 1] === "miss");
  ctx.font = `700 ${Math.round(radius * 1.22)}px Pretendard, "Malgun Gothic", sans-serif`;
  orbGlyph(ctx, pivot.glyph, px, py, anchor);
  if (next) {
    orb(ctx, mx, my, radius, moving, hit?.tileIndex === pose.pivot + 1 ? squash : 0);
    if (overTarget) orbGlyph(ctx, next.glyph, mx, my, moving);
  }
  paintTurnMarkers(ctx, tiles, sections, first, pose.pivot, last, originX, originY, unit, width, height);
  ctx.restore();
}
