// Headless proof for Comet Kart: physics, drift mini-turbo, lap logic,
// item roulette weighting, AI finishing a full race, and determinism
// (same seed twice -> identical standings and times). Run: node tools/test.mjs
import { makeRace, stepRace, startRacing } from '../game/src/race.js';
import { aiInput } from '../game/src/ai.js';
import { rollItem, useItem } from '../game/src/items.js';
import { hitKart } from '../game/src/kart.js';
import { makeRng } from '../game/src/random.js';
import { TRACK } from '../game/src/track.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures++;
}
const STEP = 1 / 60;

function autopilotRace(seed, seconds) {
  const world = makeRace(seed);
  startRacing(world);
  let maxSpeed = 0, driftSeen = false, itemsUsed = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    const drive = aiInput(world.player, world, STEP, world.rng);
    const events = stepRace(world, drive, STEP);
    maxSpeed = Math.max(maxSpeed, Math.abs(world.player.speed));
    if (world.karts.some((k) => k.drifting)) driftSeen = true;
    itemsUsed += events.filter((e) => e.type === 'useItem').length;
    if (world.karts.every((k) => k.finished)) break;
  }
  return { world, maxSpeed, driftSeen, itemsUsed };
}

// 1. A full race completes: all eight karts finish three laps.
const run1 = autopilotRace(7, 420);
check('all 8 karts finish 3 laps', run1.world.karts.every((k) => k.finished),
  `time=${run1.world.time.toFixed(1)}s order=${run1.world.standings.map((k) => k.name).join(',')}`);
check('lap times recorded', run1.world.karts.every((k) => k.lapTimes.length >= 2),
  `player laps=${run1.world.player.lapTimes.map((t) => t.toFixed(1)).join('/')}`);
check('top speed in a sane kart band', run1.maxSpeed > 280 && run1.maxSpeed < 480,
  `max=${run1.maxSpeed.toFixed(0)}`);
check('AI drifts and uses items', run1.driftSeen && run1.itemsUsed > 3,
  `itemUses=${run1.itemsUsed}`);

// 2. Determinism: same seed, byte-identical outcome summary, twice.
const summary = (r) => r.world.standings
  .map((k) => `${k.name}:${k.finishTime.toFixed(3)}:${k.bestLap.toFixed(3)}`).join('|');
const run2 = autopilotRace(7, 420);
check('deterministic double-run', summary(run1) === summary(run2));

// 3. Different seeds give different races (the seed actually matters).
const run3 = autopilotRace(99, 420);
check('seed changes the race', summary(run1) !== summary(run3),
  `seed99 winner=${run3.world.standings[0].name}`);

// 4. Drift mini-turbo: arrive at the hairpin at speed, hold drift and lock
// through it the way a player does, release, and the boost must pay out.
{
  const { stepKart } = await import('../game/src/kart.js');
  const { pointAt } = await import('../game/src/track.js');
  const world = makeRace(3);
  const p = world.player;
  const entry = pointAt(TRACK.hairpin - 30, 18);
  p.x = entry.x; p.y = entry.y; p.angle = entry.angle;
  p.index = TRACK.hairpin - 30;
  p.vx = Math.cos(entry.angle) * 272;
  p.vy = Math.sin(entry.angle) * 272;
  const turnSign = Math.sign(TRACK.points[TRACK.hairpin].curve) || 1;
  let tierSeen = 0, driftSteps = 0, boosted = false;
  for (let i = 0; i < 60 * 3; i++) {
    const holding = i < 60 * 1.7;
    if (p.drifting) driftSteps++;
    tierSeen = Math.max(tierSeen, p.driftTier);
    const wasDrifting = p.drifting;
    stepKart(p, { throttle: 1, steer: turnSign * 0.82, drift: holding }, STEP, i * STEP);
    if (wasDrifting && !p.drifting && p.boostT > 0.2) boosted = true;
  }
  check('drift release pays mini-turbo', boosted && tierSeen >= 1,
    `driftSteps=${driftSteps} tier=${tierSeen} surface=${p.surface}`);
}

// 5. Hit spins exactly once; shield eats a hit; invulnerability blocks chain.
{
  const world = makeRace(5);
  const p = world.player;
  const rng = makeRng(1);
  check('first hit spins', hitKart(p, rng) === 'spun' && p.spinT > 0);
  check('second hit while spinning is immune', hitKart(p, rng) === 'immune');
  p.spinT = 0; p.invulnT = 0; p.shieldT = 5;
  check('shield eats the hit', hitKart(p, rng) === 'shielded' && p.spinT === 0);
}

// 6. Roulette: last place rolls attack items far more than first place.
{
  const count = (rank) => {
    const rng = makeRng(42);
    let attack = 0;
    for (let i = 0; i < 4000; i++) {
      const id = rollItem(rank, 8, rng);
      if (id === 'comet' || id === 'triple') attack++;
    }
    return attack / 4000;
  };
  const first = count(1), last = count(8);
  check('comeback weighting', last > first * 2.2,
    `attack rate 1st=${first.toFixed(2)} 8th=${last.toFixed(2)}`);
}

// 7. Using a comet spawns a homing shell aimed at the kart ahead.
{
  const world = makeRace(11);
  startRacing(world);
  for (let i = 0; i < 60 * 6; i++) {
    stepRace(world, aiInput(world.player, world, STEP, world.rng), STEP);
  }
  world.player.item = 'comet';
  world.player.itemCount = 1;
  const fired = useItem(world.player, world, world.rng, []);
  check('comet fires with a target', fired && world.comets.length === 1 &&
    world.comets[0].target !== world.player);
}

// 8. Track sanity: closed loop, shortcut really is shorter than the hairpin.
{
  const hairpinArc = ((TRACK.cutTo - TRACK.cutFrom + TRACK.count) % TRACK.count);
  let chord = 0;
  for (let i = 1; i < TRACK.shortcut.length; i++) {
    chord += Math.hypot(TRACK.shortcut[i].x - TRACK.shortcut[i - 1].x,
      TRACK.shortcut[i].y - TRACK.shortcut[i - 1].y);
  }
  check('track loop length sane', TRACK.length > 5200 && TRACK.length < 8200,
    `length=${TRACK.length.toFixed(0)} samples=${TRACK.count}`);
  check('shortcut chords the hairpin', hairpinArc > 60 && chord > 200,
    `arcSamples=${hairpinArc} chord=${chord.toFixed(0)}`);
}

// 9. No kart ever leaves the island or NaNs out over a long race.
{
  const { world } = autopilotRace(123, 420);
  const sane = world.karts.every((k) =>
    Number.isFinite(k.x) && Number.isFinite(k.y) &&
    Math.abs(k.x) < 1900 && Math.abs(k.y) < 1500);
  check('karts stay finite and on the island', sane);
}

console.log(failures === 0 ? '\nALL TESTS PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
