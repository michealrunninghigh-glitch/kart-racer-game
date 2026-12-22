// Kart physics: velocity split into forward and lateral parts so grip is a
// dial, not a switch. Drifting drops lateral grip and sharpens steering;
// holding a clean drift charges a mini-turbo in two readable tiers.
import { clamp, wrapAngle } from './random.js';
import { surfaceAt, TRACK } from './track.js';

export const KART = {
  topSpeed: 342,        // world units / second on road
  boostSpeed: 452,
  accel: 265,
  brake: 420,
  reverseTop: 105,
  turnRate: 2.55,       // rad / second at full lock, scaled by speed
  gripRoad: 9.5,        // lateral velocity decay / second
  gripDrift: 3.9,
  gripGrass: 5.2,
  radius: 17,
};

export function makeKart({ name, color, accent, number, isPlayer = false, skill = 0.9 }) {
  return {
    name, color, accent, number, isPlayer, skill,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, steerVis: 0,
    index: 0, lateral: 0, surface: 'road',
    lap: 1, checkpoint: 0, progress: 0, totalProgress: 0,
    finished: false, finishTime: 0, lapStart: 0, lapTimes: [], bestLap: Infinity,
    item: null, itemCount: 0, roulette: 0,
    boostT: 0, spinT: 0, shieldT: 0, invulnT: 0, offroadT: 0,
    drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
    speed: 0, rank: 1, aiOffset: 0, aiWobble: 0, itemCooldown: 0,
    smoke: 0, wrongWay: false,
  };
}

export function placeOnGrid(kart, slot) {
  kart.x = slot.x; kart.y = slot.y; kart.angle = slot.angle;
  kart.vx = 0; kart.vy = 0; kart.index = slot.index;
  kart.progress = slot.index; kart.totalProgress = slot.index - TRACK.count;
}

// One fixed step. input = { throttle -1..1, steer -1..1, drift bool }.
export function stepKart(kart, input, dt, raceTime) {
  const surf = surfaceAt(kart.x, kart.y, kart.index);
  kart.surface = surf.kind;
  kart.index = surf.index;
  kart.lateral = surf.lateral;

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fSpeed = kart.vx * fx + kart.vy * fy;
  let lSpeed = -kart.vx * fy + kart.vy * fx;
  kart.speed = fSpeed;

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += dt * 11 * (kart.spinDir || 1);
    fSpeed *= Math.max(0, 1 - dt * 3.2);
    lSpeed *= Math.max(0, 1 - dt * 3.2);
    kart.drifting = false; kart.driftCharge = 0; kart.driftTier = 0;
  } else {
    // Steering: full lock only once rolling; drift widens the arc control.
    const speedFactor = clamp(Math.abs(fSpeed) / 130, 0, 1) *
      (1 - clamp(Math.abs(fSpeed) / KART.boostSpeed, 0, 1) * 0.34);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 150;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = Math.sign(input.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!input.drift || fSpeed < 95) {
        // Release: pay out the mini-turbo the charge earned.
        if (kart.driftTier >= 2) kart.boostT = Math.max(kart.boostT, 1.05);
        else if (kart.driftTier >= 1) kart.boostT = Math.max(kart.boostT, 0.55);
        kart.drifting = false; kart.driftCharge = 0; kart.driftTier = 0;
      } else {
        kart.driftCharge += dt * (0.72 + Math.abs(input.steer) * 0.45);
        kart.driftTier = kart.driftCharge > 1.55 ? 2 : kart.driftCharge > 0.75 ? 1 : 0;
        kart.smoke = 1;
      }
    }
    const turn = input.steer * KART.turnRate * speedFactor *
      (kart.drifting ? 1.13 : 1) * (fSpeed < 0 ? -1 : 1);
    kart.angle = wrapAngle(kart.angle + turn * dt);
    kart.steerVis += ((input.steer) - kart.steerVis) * Math.min(1, dt * 10);

    // Engine, brake and reverse share one pedal axis.
    const boosting = kart.boostT > 0;
    let top = boosting ? KART.boostSpeed : KART.topSpeed;
    if (surf.kind === 'grass') top = Math.min(top, 168);
    if (surf.kind === 'dirt') top = Math.min(top, boosting ? 348 : 252);
    if (input.throttle > 0) {
      const pull = KART.accel * input.throttle * clamp(1 - fSpeed / (top * 1.12), 0.06, 1);
      fSpeed += pull * dt * (boosting ? 1.55 : 1);
    } else if (input.throttle < 0) {
      if (fSpeed > 8) fSpeed -= KART.brake * dt;
      else fSpeed = Math.max(-KART.reverseTop, fSpeed - KART.accel * 0.55 * dt);
    }
    // Rolling drag and surface drag pull speed toward the surface cap.
    const drag = surf.kind === 'grass' ? 1.5 : surf.kind === 'dirt' ? 0.42 : 0.16;
    fSpeed -= fSpeed * drag * dt * (Math.abs(fSpeed) > top ? 2.6 : 1);
    if (kart.drifting) fSpeed -= fSpeed * 0.1 * dt;
  }

  // Lateral grip: the heart of the drift feel.
  const grip = kart.drifting ? KART.gripDrift
    : surf.kind === 'grass' ? KART.gripGrass : KART.gripRoad;
  lSpeed *= Math.exp(-grip * dt);

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fSpeed - nfy * lSpeed;
  kart.vy = nfy * fSpeed + nfx * lSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Tyre-stack wall: push back inside, kill the outward component, scrub
  // speed once — a readable bounce, never a sticky trap.
  const after = surfaceAt(kart.x, kart.y, kart.index);
  if (after.kind === 'wall') {
    const half = after.point.width / 2 + 40;
    const side = Math.sign(after.lateral) || 1;
    kart.x = after.point.x + after.point.nx * half * side;
    kart.y = after.point.y + after.point.ny * half * side;
    const outward = kart.vx * after.point.nx * side + kart.vy * after.point.ny * side;
    if (outward > 0) {
      kart.vx -= after.point.nx * side * outward * 1.45;
      kart.vy -= after.point.ny * side * outward * 1.45;
      kart.vx *= 0.62; kart.vy *= 0.62;
    }
  }
  kart.index = after.index;
  kart.lateral = after.lateral;
  kart.offroadT = after.kind === 'grass' ? kart.offroadT + dt : 0;
  kart.wrongWay = Math.abs(wrapAngle(kart.angle - after.point.angle)) > 2.35 && fSpeed > 60;

  if (kart.boostT > 0) kart.boostT -= dt;
  if (kart.shieldT > 0) kart.shieldT -= dt;
  if (kart.invulnT > 0) kart.invulnT -= dt;
  if (kart.itemCooldown > 0) kart.itemCooldown -= dt;
  if (kart.smoke > 0) kart.smoke = Math.max(0, kart.smoke - dt * 2.2);
  updateProgress(kart, raceTime);
}

// Lap logic with two sector checkpoints, so the shortcut (which rejoins
// before checkpoint two) is legal but reversing over the line never counts.
const SECTORS = [0.34, 0.67];
function updateProgress(kart, raceTime) {
  const idx = kart.index;
  const prev = kart.progress;
  let delta = idx - prev;
  if (delta > TRACK.count / 2) delta -= TRACK.count;
  if (delta < -TRACK.count / 2) delta += TRACK.count;
  // Clamp teleport-sized jumps (wall push-outs) out of the ranking maths.
  kart.totalProgress += clamp(delta, -24, 24);
  kart.progress = idx;
  const frac = idx / TRACK.count;
  if (kart.checkpoint === 0 && frac > SECTORS[0] && frac < SECTORS[1]) kart.checkpoint = 1;
  if (kart.checkpoint === 1 && frac > SECTORS[1]) kart.checkpoint = 2;
  if (kart.checkpoint === 2 && frac < 0.06 && prev / TRACK.count > 0.9) {
    kart.checkpoint = 0;
    const lapTime = raceTime - kart.lapStart;
    if (kart.lap >= 1 && lapTime > 5) {
      kart.lapTimes.push(lapTime);
      kart.bestLap = Math.min(kart.bestLap, lapTime);
    }
    kart.lap += 1;
    kart.lapStart = raceTime;
    kart.justLapped = true;
  }
}

// Kart-to-kart contact: a soft shove both ways, heavier kart wins a little.
export function collideKarts(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy, min = KART.radius * 2;
  if (d2 > min * min || d2 === 0) return false;
  const d = Math.sqrt(d2), push = (min - d) / 2;
  const nx = dx / d, ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.62;
    a.vx -= nx * impulse; a.vy -= ny * impulse;
    b.vx += nx * impulse; b.vy += ny * impulse;
  }
  return true;
}

// A hit spins a kart exactly once; shield eats it, invulnerability after
// stops chain-spins from a second item landing in the same second.
export function hitKart(kart, rng) {
  if (kart.finished || kart.invulnT > 0 || kart.spinT > 0) return 'immune';
  if (kart.shieldT > 0) { kart.shieldT = 0; kart.invulnT = 1.2; return 'shielded'; }
  kart.spinT = 1.05;
  kart.spinDir = rng && rng.chance(0.5) ? -1 : 1;
  kart.invulnT = 2.4;
  kart.boostT = 0;
  kart.item = null; kart.itemCount = 0;
  return 'spun';
}
