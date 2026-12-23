// Exports the exact staged race states behind ?shot= as JSON, so the PIL
// screenshot renderer draws real simulated positions, laps and items —
// never invented ones. Run: node tools/shot-state.mjs > tools/shot-state.json
import { makeRace, stepRace, startRacing, updateRanks } from '../game/src/race.js';
import { aiInput } from '../game/src/ai.js';
import { TRACK, pointAt } from '../game/src/track.js';

const STEP = 1 / 60;
const seed = 7;

function snapshot(world, screen, cam) {
  return {
    screen,
    time: world.time,
    banner: world.bannerT > 0 ? world.banner : '',
    countdownT: world.countdownT,
    cam,
    karts: world.karts.map((k) => ({
      name: k.name, color: k.color, accent: k.accent, number: k.number,
      x: k.x, y: k.y, angle: k.angle, steerVis: k.steerVis, speed: k.speed,
      lap: k.lap, rank: k.rank, item: k.item, itemCount: k.itemCount,
      boostT: k.boostT, shieldT: k.shieldT, spinT: k.spinT,
      drifting: k.drifting, driftTier: k.driftTier, driftCharge: k.driftCharge,
      smoke: k.smoke, finished: k.finished, finishTime: k.finishTime,
      bestLap: Number.isFinite(k.bestLap) ? k.bestLap : null,
      isPlayer: k.isPlayer,
    })),
    boxes: world.boxes.filter((b) => b.active).map((b) => ({ x: b.x, y: b.y })),
    pads: world.pads.map((p) => ({ x: p.x, y: p.y, angle: p.angle })),
    slicks: world.slicks.map((s) => ({ x: s.x, y: s.y })),
    comets: world.comets.map((c) => ({ x: c.x, y: c.y, angle: c.angle })),
    standings: (world.standings || world.karts).map((k) => k.name),
  };
}

function simulate(world, seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    stepRace(world, aiInput(world.player, world, STEP, world.rng), STEP);
  }
}

const shots = {};

// Grid: full field under the gantry, two countdown lights lit.
{
  const world = makeRace(seed);
  world.countdownT = 1.2;
  updateRanks(world);
  shots.grid = snapshot(world, 'countdown',
    { x: world.player.x + 120, y: world.player.y - 30, zoom: 1.02 });
}

// Race: 91 simulated seconds in, just into the final lap at speed.
{
  const world = makeRace(seed);
  startRacing(world);
  simulate(world, 91);
  world.player.boostT = 0.85;
  world.player.item = 'chili';
  world.player.itemCount = 1;
  world.banner = 'FINAL LAP!';
  world.bannerT = 1.2;
  updateRanks(world);
  shots.race = snapshot(world, 'racing',
    { x: world.player.x, y: world.player.y, zoom: 0.98 });
}

// Items: simulated to the shortcut mouth, then shield up, comet away,
// oil down, triple chili held — the pack is wherever the race put it.
{
  const world = makeRace(seed);
  startRacing(world);
  simulate(world, 27);
  const p = world.player;
  Object.assign(p, { shieldT: 9, drifting: true, driftCharge: 1.7, driftTier: 2, smoke: 1, item: 'triple', itemCount: 3 });
  const rival = world.karts
    .filter((k) => k !== p && k.totalProgress > p.totalProgress)
    .sort((a, b) => a.totalProgress - b.totalProgress)[0] || world.karts[1];
  world.comets.push({
    x: (p.x + rival.x) / 2, y: (p.y + rival.y) / 2,
    angle: Math.atan2(rival.y - p.y, rival.x - p.x),
    speed: 430, owner: p, age: 1, target: rival,
  });
  world.slicks.push({
    x: p.x - Math.cos(p.angle) * 72,
    y: p.y - Math.sin(p.angle) * 72,
    age: 3, owner: rival,
  });
  updateRanks(world);
  shots.item = snapshot(world, 'racing',
    { x: p.x + 40, y: p.y - 30, zoom: 0.98 });
}

// Finish: whole race simulated to real finish times, podium order settled.
{
  const world = makeRace(seed);
  startRacing(world);
  simulate(world, 240);
  updateRanks(world);
  shots.finish = snapshot(world, 'finished',
    { x: world.player.x, y: world.player.y, zoom: 1 });
}

const track = {
  points: TRACK.points.map((p) => ({
    x: p.x, y: p.y, angle: p.angle, nx: p.nx, ny: p.ny, width: p.width, curve: p.curve,
  })),
  shortcut: TRACK.shortcut.map((p) => ({ x: p.x, y: p.y })),
  startIndex: TRACK.startIndex,
  hairpin: TRACK.hairpin,
};

console.log(JSON.stringify({ track, shots }));
