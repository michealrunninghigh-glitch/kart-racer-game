// Race control: grid, countdown lights, three laps, live ranking and the
// finish order. Pure simulation — the renderer and the headless tests both
// drive this same step function, so what tests prove is what players get.
import { makeRng } from './random.js';
import { gridSlot, TRACK } from './track.js';
import { makeKart, placeOnGrid, stepKart, collideKarts } from './kart.js';
import { RIVALS, aiInput, catchUpFactor } from './ai.js';
import { makeItemBoxes, makeBoostPads, stepItemBoxes, stepHazards, stepBoostPads } from './items.js';

export const RACE_LAPS = 3;
export const PLAYER_STYLE = { name: 'YOU', color: '#1e7bff', accent: '#ffd23e', number: 1 };

export function makeRace(seed = 1, playerStyle = PLAYER_STYLE) {
  const rng = makeRng(seed);
  const player = makeKart({ ...playerStyle, isPlayer: true, skill: 1 });
  const karts = [player, ...RIVALS.map((r) => makeKart(r))];
  // Player starts mid-grid: places to win ahead, mirrors to watch behind.
  const gridOrder = [karts[1], karts[2], karts[3], player, karts[4], karts[5], karts[6], karts[7]];
  gridOrder.forEach((kart, slot) => {
    placeOnGrid(kart, gridSlot(slot));
    kart.aiOffset = rng.range(-16, 16);
    kart.rank = slot + 1;
  });
  return {
    seed, rng, karts, player,
    boxes: makeItemBoxes(), pads: makeBoostPads(),
    slicks: [], comets: [], events: [],
    phase: 'countdown', // countdown -> racing -> finished
    countdownT: 3.6, time: 0, finishOrder: [], banner: '', bannerT: 0,
    playerFinishedAt: 0,
  };
}

export function startRacing(world) {
  world.phase = 'racing';
  world.time = 0;
  for (const kart of world.karts) kart.lapStart = 0;
}

// Advance the whole field one fixed step. playerInput drives the human kart.
export function stepRace(world, playerInput, dt) {
  world.events.length = 0;
  if (world.phase === 'countdown') {
    world.countdownT -= dt;
    // Revving on the grid: steering wiggles, nobody moves until green.
    if (world.countdownT <= 0) {
      startRacing(world);
      world.banner = 'GO!';
      world.bannerT = 0.9;
      world.events.push({ type: 'go' });
    }
    return world.events;
  }
  if (world.phase !== 'racing') return world.events;
  world.time += dt;
  if (world.bannerT > 0) world.bannerT -= dt;

  const leader = Math.max(...world.karts.map((k) => k.totalProgress));
  for (const kart of world.karts) {
    if (kart.finished) {
      // Finished karts cruise to a stop beyond the line, out of the way.
      stepKart(kart, { throttle: kart.speed > 60 ? -0.4 : 0, steer: 0, drift: false }, dt, world.time);
      continue;
    }
    const input = kart.isPlayer ? playerInput : aiInput(kart, world, dt, world.rng);
    // Rival catch-up is a speed nudge only, applied through boost-free means:
    // a trailing rival simply holds full throttle a touch longer.
    if (!kart.isPlayer && input.throttle > 0) {
      input.throttle *= catchUpFactor(kart, leader);
    }
    kart.justLapped = false;
    stepKart(kart, input, dt, world.time);
    if (kart.justLapped) onLap(world, kart);
  }
  for (let i = 0; i < world.karts.length; i++) {
    for (let j = i + 1; j < world.karts.length; j++) {
      collideKarts(world.karts[i], world.karts[j]);
    }
  }
  stepItemBoxes(world.boxes, world.karts, dt, world.rng, world.events);
  stepHazards(world, dt, world.rng, world.events);
  stepBoostPads(world.pads, world.karts, world.events);
  updateRanks(world);
  // The player crossing the line ends their race, not the simulation:
  // rivals keep racing so the results table fills with real finish times.
  if (world.player.finished && !world.playerDone) {
    world.playerDone = true;
    world.events.push({ type: 'playerFinished', rank: world.player.rank });
  }
  return world.events;
}

function onLap(world, kart) {
  if (kart.lap > RACE_LAPS && !kart.finished) {
    kart.finished = true;
    kart.finishTime = world.time;
    world.finishOrder.push(kart);
    if (kart.isPlayer) {
      world.playerFinishedAt = world.time;
      world.banner = 'FINISH!';
      world.bannerT = 2.2;
    }
    world.events.push({ type: 'finish', kart });
    return;
  }
  if (kart.isPlayer) {
    if (kart.lap === RACE_LAPS) { world.banner = 'FINAL LAP!'; world.bannerT = 1.8; }
    else if (kart.lap > 1) { world.banner = `LAP ${kart.lap}`; world.bannerT = 1.4; }
    world.events.push({ type: 'lap', kart, lap: kart.lap });
  }
}

// Ranking: finished karts by finish order, then everyone else by how far
// around the circuit they have travelled in total.
export function updateRanks(world) {
  const sorted = [...world.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((kart, i) => { kart.rank = i + 1; });
  world.standings = sorted;
  return sorted;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export { TRACK };
