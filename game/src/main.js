// Comet Kart entry point: screens (title, countdown, racing, podium),
// a fixed-step simulation loop, event sounds, and deterministic ?shot=
// states so screenshots are real renders of this exact code.
import { makeRace, stepRace, startRacing, updateRanks } from './race.js';
import { aiInput } from './ai.js';
import { useItem } from './items.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeCamera, updateCamera, drawWorld } from './render.js';
import { drawHud, drawCountdown, drawTitle, drawFinish, drawPaused } from './hud.js';
import { TRACK, pointAt } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

let viewW = 1280, viewH = 800, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}
window.addEventListener('resize', resize);
resize();

const audio = makeAudio();
let screen = 'title'; // title -> countdown -> racing -> finished
let world = makeRace(seed);
let cam = makeCamera();
let paused = false;
let raceSeed = seed;
let lastCountBeep = 9;

function resetRace(nextSeed) {
  raceSeed = nextSeed;
  world = makeRace(raceSeed);
  cam = makeCamera();
  cam.x = world.player.x;
  cam.y = world.player.y;
  paused = false;
  lastCountBeep = 9;
}

function beginRace() {
  audio.unlock();
  resetRace(raceSeed);
  screen = 'countdown';
  status.textContent = 'Race starting. Three laps against seven rival karts.';
}

const input = makeInput(canvas, {
  onConfirm() {
    if (screen === 'title' || screen === 'finished') beginRace();
  },
  onPause() {
    if (screen === 'racing' || screen === 'countdown') paused = !paused;
  },
  onMute() { audio.toggleMute(); },
  onRestart() {
    if (screen !== 'title') { resetRace(raceSeed + 1); screen = 'countdown'; }
  },
  onPointer() {
    audio.unlock();
    if (screen === 'title' || screen === 'finished') beginRace();
  },
});

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'pickup') audio.pickup();
    else if (event.type === 'itemReady') audio.itemReady();
    else if (event.type === 'boostPad') audio.boost();
    else if (event.type === 'useItem' && event.kart.isPlayer) {
      if (event.item === 'shield') audio.shield();
      else audio.boost();
    } else if (event.type === 'hit' && event.kart.isPlayer) {
      audio.hit();
      cam.shake = 1;
    } else if (event.type === 'lap') audio.lap();
    else if (event.type === 'go') audio.count(true);
    else if (event.type === 'playerFinished') {
      audio.fanfare();
      screen = 'finished';
      status.textContent = `Finished in position ${world.player.rank} of ${world.karts.length}.`;
    }
  }
}

const STEP = 1 / 60;
let accumulator = 0, lastStamp = performance.now(), clock = 0;

function frame(stamp) {
  requestAnimationFrame(frame);
  let elapsed = Math.min(0.1, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  clock += elapsed;
  if (!paused && !shot) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      tick(STEP);
    }
  }
  draw();
}

function tick(dt) {
  if (screen === 'title') {
    // Idle grid behind the title: karts sit on their slots, lanterns glow.
    updateCamera(cam, world.player, dt, viewW, viewH);
    return;
  }
  if (screen === 'countdown') {
    const before = Math.ceil(world.countdownT);
    const events = stepRace(world, { throttle: 0, steer: 0, drift: false }, dt);
    const after = Math.ceil(world.countdownT);
    if (after !== before && after >= 1 && after <= 3) audio.count(false);
    handleEvents(events);
    if (world.phase === 'racing') screen = 'racing';
    updateCamera(cam, world.player, dt, viewW, viewH);
    return;
  }
  if (screen === 'racing') {
    const sampled = input.sample();
    if (sampled.itemPressed) useItem(world.player, world, world.rng, world.events);
    const events = stepRace(world, sampled, dt);
    handleEvents(events);
    updateCamera(cam, world.player, dt, viewW, viewH);
    audio.engine(Math.min(1, Math.abs(world.player.speed) / 450),
      world.player.drifting, true);
    return;
  }
  if (screen === 'finished') {
    // Rivals keep racing behind the podium so the table fills in live.
    const events = stepRace(world, aiInput(world.player, world, dt, world.rng), dt);
    handleEvents(events.filter((e) => e.type !== 'playerFinished'));
    updateCamera(cam, world.karts[0], dt, viewW, viewH);
    audio.engine(0, false, false);
  }
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawWorld(ctx, world, cam, viewW, viewH, clock);
  if (screen === 'title') {
    drawHud(ctx, world, viewW, viewH, clock, audio.muted);
    drawTitle(ctx, world, viewW, viewH, clock);
  } else if (screen === 'countdown') {
    drawHud(ctx, world, viewW, viewH, clock, audio.muted, { minimap: false });
    drawCountdown(ctx, world, viewW, viewH);
  } else if (screen === 'racing') {
    drawHud(ctx, world, viewW, viewH, clock, audio.muted);
  } else if (screen === 'finished') {
    drawFinish(ctx, world, viewW, viewH, clock);
  }
  if (paused) drawPaused(ctx, viewW, viewH);
}

// ---- deterministic screenshot states (?shot=grid|race|item|finish) ----
// Each stages a real race by simulating it, then freezes one readable
// moment: the grid under the gantry, a drifting pack fight, an item battle
// by the shortcut, and the podium. Same seed, same picture, every time.
function simulate(seconds, playerDrives = true) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const drive = playerDrives
      ? aiInput(world.player, world, STEP, world.rng)
      : { throttle: 0, steer: 0, drift: false };
    stepRace(world, drive, STEP);
  }
}

function stageShot(name) {
  resetRace(seed);
  if (name === 'grid') {
    screen = 'countdown';
    world.countdownT = 1.2; // two red lights lit, grid full, gantry overhead
    cam.x = world.player.x + 120;
    cam.y = world.player.y - 30;
    cam.zoom = Math.min(viewW / 1010, viewH / 650) * 1.02;
  } else if (name === 'race') {
    startRacing(world);
    screen = 'racing';
    simulate(91);
    // Just crossed the line into the final lap at full speed, chili held,
    // boost flames lit, the pack and the grandstand in frame.
    world.player.boostT = 0.85;
    world.player.item = 'chili';
    world.player.itemCount = 1;
    world.banner = 'FINAL LAP!';
    world.bannerT = 1.2;
    updateRanks(world);
    cam.x = world.player.x; cam.y = world.player.y;
    cam.zoom = Math.min(viewW / 1010, viewH / 650) * 0.98;
  } else if (name === 'item') {
    startRacing(world);
    screen = 'racing';
    simulate(27);
    // Simulated to the shortcut mouth: shield up, comet away, oil down,
    // triple chili held, the pack wherever the race put it.
    const p = world.player;
    p.shieldT = 9;
    p.drifting = true;
    p.driftCharge = 1.7;
    p.driftTier = 2;
    p.smoke = 1;
    p.item = 'triple';
    p.itemCount = 3;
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
    cam.x = p.x + 40; cam.y = p.y - 30;
    cam.zoom = Math.min(viewW / 1010, viewH / 650) * 0.98;
  } else if (name === 'finish') {
    startRacing(world);
    screen = 'racing';
    simulate(240);
    // A whole simulated race: real finish order, real times, real podium.
    updateRanks(world);
    world.phase = 'finished';
    screen = 'finished';
    cam.x = world.player.x; cam.y = world.player.y;
    cam.zoom = Math.min(viewW / 1010, viewH / 650);
  } else {
    screen = 'title';
    cam.x = world.player.x + 90;
    cam.y = world.player.y - 20;
    cam.zoom = Math.min(viewW / 1010, viewH / 650);
  }
  clock = 12.5;
  draw();
  document.title = `shot-ready:${name}`;
}

if (shot) {
  stageShot(shot);
  // Redraw a few frames so fonts and gradients settle before capture.
  let frames = 0;
  const settle = () => { draw(); if (++frames < 6) requestAnimationFrame(settle); };
  requestAnimationFrame(settle);
} else {
  resetRace(seed);
  screen = 'title';
  cam.x = world.player.x + 90;
  cam.y = world.player.y - 20;
  requestAnimationFrame(frame);
}
