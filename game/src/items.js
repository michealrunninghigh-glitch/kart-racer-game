// Items that read before they hit and bend a race back toward the pack:
// the further behind you are, the stronger your roll. Five originals —
// Chili Turbo, Triple Chili, Bubble Shield, Oil Slick, Comet Shell.
import { clamp } from './random.js';
import { TRACK, pointAt } from './track.js';
import { hitKart } from './kart.js';

export const ITEMS = {
  chili: { name: 'Chili Turbo', icon: '🌶', color: '#e8412c', blurb: 'Instant boost' },
  triple: { name: 'Triple Chili', icon: '🌶🌶🌶', color: '#ff7a1a', blurb: 'Three boosts' },
  shield: { name: 'Bubble Shield', icon: '🫧', color: '#37c8e8', blurb: 'Blocks one hit' },
  oil: { name: 'Oil Slick', icon: '🛢', color: '#3a3f4a', blurb: 'Drops behind you' },
  comet: { name: 'Comet Shell', icon: '☄', color: '#ffd23e', blurb: 'Hunts the kart ahead' },
};

// Position-weighted roulette: leaders mostly defend, trailers mostly attack.
export function rollItem(rank, fieldSize, rng) {
  const behind = fieldSize <= 1 ? 0 : (rank - 1) / (fieldSize - 1); // 0 front, 1 last
  const table = [
    ['chili', 26 + behind * 10],
    ['triple', 2 + behind * 22],
    ['shield', 30 - behind * 14],
    ['oil', 26 - behind * 12],
    ['comet', 4 + behind * 26],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rng.next() * total;
  for (const [id, w] of table) { roll -= w; if (roll <= 0) return id; }
  return 'chili';
}

// Item boxes: rows across the road plus a pair on the shortcut, so the
// dirt line pays in items what it costs in grip.
export function makeItemBoxes() {
  const boxes = [];
  for (const row of TRACK.itemRows) {
    for (const lateral of [-34, 0, 34]) {
      const p = pointAt(row, lateral);
      boxes.push({ x: p.x, y: p.y, active: true, respawnT: 0, spin: lateral });
    }
  }
  for (const t of [0.38, 0.62]) {
    const p = TRACK.shortcut[Math.floor(t * (TRACK.shortcut.length - 1))];
    boxes.push({ x: p.x, y: p.y, active: true, respawnT: 0, spin: t * 9, shortcut: true });
  }
  return boxes;
}

export function stepItemBoxes(boxes, karts, dt, rng, events) {
  for (const box of boxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
      continue;
    }
    box.spin += dt * 2.4;
    for (const kart of karts) {
      if (kart.finished || kart.item || kart.roulette > 0) continue;
      const dx = kart.x - box.x, dy = kart.y - box.y;
      if (dx * dx + dy * dy < 30 * 30) {
        box.active = false;
        box.respawnT = 6;
        kart.roulette = 0.85; // the slot spins, then lands
        kart.pendingItem = rollItem(kart.rank, karts.length, rng);
        if (kart.isPlayer) events.push({ type: 'pickup', kart });
        break;
      }
    }
  }
  for (const kart of karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0 && kart.pendingItem) {
        kart.item = kart.pendingItem;
        kart.itemCount = kart.item === 'triple' ? 3 : 1;
        kart.pendingItem = null;
        if (kart.isPlayer) events.push({ type: 'itemReady', kart, item: kart.item });
      }
    }
  }
}

// Using an item mutates the world lists the race owns: slicks and comets.
export function useItem(kart, world, rng, events) {
  if (!kart.item || kart.spinT > 0 || kart.finished) return false;
  const id = kart.item;
  if (id === 'chili' || id === 'triple') {
    kart.boostT = Math.max(kart.boostT, 1.35);
    kart.itemCount -= 1;
    if (kart.itemCount <= 0) kart.item = null;
  } else if (id === 'shield') {
    kart.shieldT = 14;
    kart.item = null; kart.itemCount = 0;
  } else if (id === 'oil') {
    const back = 30;
    world.slicks.push({
      x: kart.x - Math.cos(kart.angle) * back,
      y: kart.y - Math.sin(kart.angle) * back,
      age: 0, owner: kart,
    });
    kart.item = null; kart.itemCount = 0;
  } else if (id === 'comet') {
    world.comets.push({
      x: kart.x + Math.cos(kart.angle) * 26,
      y: kart.y + Math.sin(kart.angle) * 26,
      angle: kart.angle, speed: 430, owner: kart, age: 0,
      target: kartAhead(kart, world.karts),
    });
    kart.item = null; kart.itemCount = 0;
  }
  events.push({ type: 'useItem', kart, item: id });
  return true;
}

export function kartAhead(kart, karts) {
  let best = null, bestGap = Infinity;
  for (const other of karts) {
    if (other === kart || other.finished) continue;
    const gap = other.totalProgress - kart.totalProgress;
    if (gap > 0 && gap < bestGap) { bestGap = gap; best = other; }
  }
  return best;
}

export function stepHazards(world, dt, rng, events) {
  // Oil: arms after a beat (never spins its owner on the drop), then any
  // kart crossing it spins exactly once via hitKart's invulnerability.
  world.slicks = world.slicks.filter((slick) => {
    slick.age += dt;
    if (slick.age > 26) return false;
    if (slick.age > 0.7) {
      for (const kart of world.karts) {
        if (kart === slick.owner && slick.age < 2.2) continue;
        const dx = kart.x - slick.x, dy = kart.y - slick.y;
        if (dx * dx + dy * dy < 24 * 24) {
          const result = hitKart(kart, rng);
          if (result !== 'immune') {
            events.push({ type: 'hit', kart, by: 'oil', result });
            return false; // one slick, one victim
          }
        }
      }
    }
    return true;
  });
  // Comet: steers toward its target with a capped turn rate, so a sharp
  // drift or a shield genuinely dodges it; fizzles after nine seconds.
  world.comets = world.comets.filter((comet) => {
    comet.age += dt;
    if (comet.age > 9) return false;
    if (!comet.target || comet.target.finished) comet.target = kartAhead(comet.owner, world.karts);
    const target = comet.target;
    if (target) {
      const want = Math.atan2(target.y - comet.y, target.x - comet.x);
      let turn = want - comet.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      comet.angle += clamp(turn, -2.5 * dt, 2.5 * dt);
    }
    comet.x += Math.cos(comet.angle) * comet.speed * dt;
    comet.y += Math.sin(comet.angle) * comet.speed * dt;
    for (const kart of world.karts) {
      if (kart === comet.owner && comet.age < 0.6) continue;
      const dx = kart.x - comet.x, dy = kart.y - comet.y;
      if (dx * dx + dy * dy < 26 * 26) {
        const result = hitKart(kart, rng);
        events.push({ type: 'hit', kart, by: 'comet', result });
        return false;
      }
    }
    return true;
  });
}

// Boost pads: crossing one is a short, loud shove — the fast line's reward.
export function makeBoostPads() {
  return TRACK.boostPads.map((index) => {
    const p = pointAt(index, 0);
    return { x: p.x, y: p.y, angle: p.angle, index };
  });
}

export function stepBoostPads(pads, karts, events) {
  for (const pad of pads) {
    for (const kart of karts) {
      const dx = kart.x - pad.x, dy = kart.y - pad.y;
      if (dx * dx + dy * dy < 44 * 44 && kart.boostT < 0.5) {
        kart.boostT = Math.max(kart.boostT, 0.85);
        if (kart.isPlayer) events.push({ type: 'boostPad', kart });
      }
    }
  }
}
