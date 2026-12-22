// Rival drivers: each follows the racing line with its own skill, nerve and
// item habits. Rubber-banding is deliberately small and capped — a rival
// far behind gains at most 4% top speed, so comebacks come from items and
// lines, not from the game quietly cheating the player.
import { clamp, wrapAngle } from './random.js';
import { TRACK, pointAt, racingLineOffset } from './track.js';
import { useItem } from './items.js';

export const RIVALS = [
  { name: 'Pippa', color: '#ff5d8f', accent: '#ffe3ee', number: 7, skill: 0.97 },
  { name: 'Bruno', color: '#3e9b4f', accent: '#e6f7df', number: 3, skill: 0.94 },
  { name: 'Suki', color: '#7a5cff', accent: '#ece6ff', number: 9, skill: 0.95 },
  { name: 'Marco', color: '#ff8c1a', accent: '#fff0dd', number: 5, skill: 0.92 },
  { name: 'Nadia', color: '#12b5a5', accent: '#dcfffa', number: 11, skill: 0.93 },
  { name: 'Otto', color: '#f2c418', accent: '#4a3a00', number: 2, skill: 0.9 },
  { name: 'Rhea', color: '#e23b3b', accent: '#ffe1e1', number: 13, skill: 0.96 },
];

// Decide one rival's pedals for this step. Returns a kart input object.
export function aiInput(kart, world, dt, rng) {
  const lookAhead = 16 + Math.abs(kart.speed) * 0.085;
  const targetIndex = kart.index + Math.round(lookAhead);
  // Personal line: racing offset plus a slow personal wobble, so rivals
  // do not queue nose-to-tail on one identical ribbon.
  kart.aiWobble += dt * 0.35;
  const wobble = Math.sin(kart.aiWobble + kart.number * 1.7) * 13;
  const lateral = clamp(racingLineOffset(targetIndex) + kart.aiOffset + wobble, -42, 42);
  const target = pointAt(targetIndex, lateral);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const steer = clamp(diff * 2.1, -1, 1);

  // Throttle by the tightest curvature in the braking zone ahead.
  let worstCurve = 0;
  for (let k = 4; k < 46; k += 5) {
    const c = Math.abs(TRACK.points[(kart.index + k) % TRACK.count].curve);
    if (c > worstCurve) worstCurve = c;
  }
  const cornerSpeed = clamp(360 - worstCurve * 5200, 150, 352) * (0.86 + kart.skill * 0.17);
  let throttle = kart.speed < cornerSpeed ? 1 : kart.speed > cornerSpeed + 46 ? -0.55 : 0.25;
  if (Math.abs(diff) > 1.15) throttle = kart.speed > 40 ? -0.7 : 0.7; // spun / facing wrong: recover
  if (kart.surface === 'grass') throttle = Math.max(throttle, 0.85);

  // Drift the fast sweepers: curvature ahead plus speed plus real lock.
  // (Steering error alone never grows large — the lookahead keeps it small.)
  const drift = worstCurve > 0.027 && kart.speed > 196 &&
    Math.abs(steer) > 0.3 && kart.surface === 'road';

  maybeUseItem(kart, world, dt, rng, worstCurve);
  return { throttle, steer, drift };
}

function maybeUseItem(kart, world, dt, rng, curveAhead) {
  if (!kart.item || kart.spinT > 0) return;
  kart.itemCooldown -= dt;
  if (kart.itemCooldown > 0) return;
  const straight = curveAhead < 0.016;
  let fire = false;
  if (kart.item === 'chili' || kart.item === 'triple') fire = straight && kart.surface === 'road';
  else if (kart.item === 'shield') fire = kart.rank <= 3 || rng.chance(0.01);
  else if (kart.item === 'oil') fire = straight && kart.rank < world.karts.length;
  else if (kart.item === 'comet') fire = kart.rank > 1 && straight;
  if (fire && rng.chance(0.06 + kart.skill * 0.05)) {
    useItem(kart, world, rng, world.events);
    kart.itemCooldown = 1.4;
  }
}

// Capped catch-up, applied as a gentle top-speed nudge in the race step:
// returns 1.0 for the leader, up to 1.04 for a rival half a lap down.
export function catchUpFactor(kart, leaderProgress) {
  const gap = leaderProgress - kart.totalProgress;
  return 1 + clamp(gap / (TRACK.count * 0.5), 0, 1) * 0.04;
}
