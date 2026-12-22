// Lantern Harbor circuit: one closed Catmull-Rom spline sampled into a
// centreline the physics, the AI racing line and the renderer all share.
// A dirt shortcut chords the lighthouse hairpin: shorter, slower, and the
// only place triple-chili boxes spawn, so trying it is a real decision.
import { clamp, wrapAngle } from './random.js';

// Control points in world units (1 unit ~ 1 metre). The loop runs clockwise:
// start straight along the south quay, harbour esses, lighthouse hairpin in
// the north-west, a fast sweep past the grandstand, then home.
const CONTROL = [
  [0, 620], [420, 640], [820, 600], [1120, 430], [1180, 140],
  [980, -60], [1040, -340], [820, -560], [460, -520], [300, -300],
  [60, -380], [-140, -620], [-520, -660], [-860, -520], [-980, -220],
  [-760, 40], [-880, 320], [-640, 540], [-320, 600],
];

export const TRACK = buildTrack();

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildTrack() {
  const per = 28; // samples per control segment
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) raw.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  const count = raw.length;
  const points = raw.map(([x, y], i) => {
    const prev = raw[(i - 1 + count) % count], next = raw[(i + 1) % count];
    const angle = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    return { x, y, angle, nx: -Math.sin(angle), ny: Math.cos(angle), curve: 0, width: 118 };
  });
  // Curvature from heading change, smoothed; width breathes: wide on the
  // straights for overtaking, pinched at the hairpin so the line matters.
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -6; k <= 6; k++) {
      const a = points[(i + k + count) % count].angle;
      const b = points[(i + k + 1 + count) % count].angle;
      sum += wrapAngle(b - a);
    }
    points[i].curve = sum / 13;
    points[i].width = clamp(126 - Math.abs(points[i].curve) * 900, 96, 132);
  }
  // Cumulative length for progress maths.
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % count];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Shortcut: a dirt chord from just before the hairpin to just after it.
  // Find the tightest point in the north-west quadrant to anchor it.
  let hairpin = 0, worst = 0;
  points.forEach((p, i) => {
    if (p.x < -300 && p.y < -300 && Math.abs(p.curve) > worst) { worst = Math.abs(p.curve); hairpin = i; }
  });
  const cutFrom = (hairpin - 34 + count) % count;
  const cutTo = (hairpin + 38) % count;
  const shortcut = [];
  for (let j = 0; j <= 40; j++) {
    const t = j / 40;
    const a = points[cutFrom], b = points[cutTo];
    // Bow the chord slightly so it reads as a worn dirt path, not a ruler line.
    const bow = Math.sin(t * Math.PI) * 46;
    shortcut.push({
      x: a.x + (b.x - a.x) * t + bow * 0.4,
      y: a.y + (b.y - a.y) * t - bow,
      t,
    });
  }
  // Boost pads on the two fast exits; item rows where a comeback can start.
  const frac = (f) => Math.floor(f * count) % count;
  return {
    points, count, length, hairpin, cutFrom, cutTo, shortcut,
    boostPads: [frac(0.16), frac(0.16) + 3, frac(0.62), frac(0.62) + 3].map((i) => i % count),
    itemRows: [frac(0.08), frac(0.34), frac(0.55), frac(0.8)],
    startIndex: frac(0.985),
  };
}

// Nearest centreline sample near a hint index (window search keeps it cheap
// and stops a kart across the infield snapping to the wrong straight).
export function nearestOnTrack(x, y, hint) {
  const { points, count } = TRACK;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = (hint + k + count * 2) % count;
    const p = points[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = points[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, point: p, lateral, dist: Math.sqrt(bestD) };
}

// Distance to the shortcut chord; inside its ribbon the dirt is drivable.
export function shortcutDistance(x, y) {
  let best = Infinity;
  for (const p of TRACK.shortcut) {
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Surface under a kart: 'road' | 'dirt' (shortcut) | 'grass' | 'wall'.
// The wall band sits beyond the grass so cutting a corner costs grip first
// and only a big excursion bounces off the tyre stacks.
export function surfaceAt(x, y, hint) {
  const near = nearestOnTrack(x, y, hint);
  const half = near.point.width / 2;
  const off = Math.abs(near.lateral);
  if (off <= half) return { kind: 'road', ...near };
  if (shortcutDistance(x, y) <= 34) return { kind: 'dirt', ...near };
  if (off <= half + 46) return { kind: 'grass', ...near };
  return { kind: 'wall', ...near };
}

// Racing-line offset: swing wide before a bend, kiss the apex inside it.
// Sign follows curvature so the AI (and the ghost line) teach the line.
export function racingLineOffset(index) {
  const { points, count } = TRACK;
  const wrapped = ((index % count) + count) % count;
  const ahead = points[(wrapped + 26) % count];
  const here = points[wrapped];
  const half = here.width / 2 - 17;
  return clamp(-ahead.curve * 2600, -half, half);
}

export function pointAt(index, lateral = 0) {
  const p = TRACK.points[((index % TRACK.count) + TRACK.count) % TRACK.count];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: p.angle };
}

// Grid slots: two columns behind the start line, pole on the inside.
export function gridSlot(slot) {
  const row = Math.floor(slot / 2), col = slot % 2;
  const idx = TRACK.startIndex - 6 - row * 7;
  const lateral = col === 0 ? -27 : 27;
  const p = pointAt(idx, lateral);
  return { x: p.x, y: p.y, angle: p.angle, index: ((idx % TRACK.count) + TRACK.count) % TRACK.count };
}
