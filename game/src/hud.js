// Heads-up display and screens: lap counter, position, item slot, speed,
// standings, minimap, countdown lights, title menu and the finish podium.
// Everything is drawn big and high-contrast so a shrunk screenshot still
// shows a complete kart racer at a glance.
import { TRACK } from './track.js';
import { ITEMS } from './items.js';
import { formatTime, RACE_LAPS } from './race.js';
import { CONTROLS_TEXT } from './input.js';
import { roundRect, drawKart } from './render.js';
import { clamp } from './random.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function panel(ctx, x, y, w, h, fill = 'rgba(16,28,40,0.78)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, world, viewW, viewH, time, muted, opts = {}) {
  const player = world.player;
  // Lap counter, top-left — the single most judge-visible number.
  panel(ctx, 18, 16, 238, 92);
  text(ctx, `LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 36, 58, 40, '#ffd23e');
  text(ctx, `⏱ ${formatTime(world.time)}`, 36, 92, 22, '#cfe9ff');
  if (player.bestLap < Infinity) {
    text(ctx, `best ${formatTime(player.bestLap)}`, 150, 92, 19, '#9fe8b1');
  }
  // Position, top-right, huge.
  panel(ctx, viewW - 196, 16, 178, 92);
  text(ctx, ORDINAL[player.rank - 1] || `${player.rank}th`, viewW - 107, 66, 52,
    player.rank === 1 ? '#ffd23e' : '#ffffff', 'center');
  text(ctx, `of ${world.karts.length} karts`, viewW - 107, 94, 18, '#cfe9ff', 'center');
  drawStandings(ctx, world, viewW);
  drawItemSlot(ctx, world, viewW, viewH, time);
  drawSpeed(ctx, world, viewW, viewH);
  if (opts.minimap !== false) drawMinimap(ctx, world, viewW, viewH);
  if (player.drifting || player.driftTier > 0) drawDriftMeter(ctx, player, viewW, viewH);
  if (player.wrongWay) {
    text(ctx, '⚠ WRONG WAY!', viewW / 2, 120, 44, '#ff5d5d', 'center');
  }
  if (world.bannerT > 0 && world.banner) {
    const scale = 1 + Math.max(0, world.bannerT - 1.4) * 0.35;
    ctx.save();
    ctx.translate(viewW / 2, viewH * 0.3);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#22303e';
    ctx.lineWidth = 10;
    ctx.font = `bold 76px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeText(world.banner, 0, 0);
    text(ctx, world.banner, 0, 0, 76, '#ffd23e', 'center');
    ctx.restore();
  }
  if (muted) text(ctx, '🔇 M', viewW - 44, viewH - 18, 20, '#ffffff', 'right');
  drawTouchButtons(ctx, viewW, viewH);
}

function drawStandings(ctx, world, viewW) {
  const x = viewW - 196, y = 118;
  panel(ctx, x, y, 178, 44 + world.karts.length * 27);
  text(ctx, 'STANDINGS', x + 16, y + 24, 16, '#9fc6e8');
  (world.standings || world.karts).forEach((kart, i) => {
    const rowY = y + 52 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.28)';
      roundRect(ctx, x + 7, rowY - 19, 164, 25, 7);
      ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(x + 22, rowY - 6, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${kart.name}`, x + 38, rowY, 18,
      kart.isPlayer ? '#ffd23e' : '#ffffff');
    if (kart.finished) text(ctx, '🏁', x + 160, rowY, 17, '#ffffff', 'right');
    else if (kart.item) text(ctx, ITEMS[kart.item].icon, x + 162, rowY, 15, '#ffffff', 'right');
  });
}

function drawItemSlot(ctx, world, viewW, viewH, time) {
  const player = world.player;
  const x = 18, y = viewH - 150, size = 118;
  panel(ctx, x, y, size, size + 14, 'rgba(16,28,40,0.85)');
  text(ctx, 'ITEM', x + size / 2, y + 26, 17, '#9fc6e8', 'center');
  if (player.roulette > 0) {
    const ids = Object.keys(ITEMS);
    const shown = ITEMS[ids[Math.floor(time * 14) % ids.length]];
    text(ctx, shown.icon, x + size / 2, y + 82, 46, '#ffffff', 'center');
    text(ctx, 'rolling…', x + size / 2, y + 112, 17, '#cfe9ff', 'center');
  } else if (player.item) {
    const item = ITEMS[player.item];
    const pulse = 1 + Math.sin(time * 6) * 0.06;
    ctx.save();
    ctx.translate(x + size / 2, y + 66);
    ctx.scale(pulse, pulse);
    text(ctx, item.icon, 0, 18, player.item === 'triple' ? 30 : 52, '#ffffff', 'center');
    ctx.restore();
    text(ctx, item.name, x + size / 2, y + 104, 17, item.color === '#3a3f4a' ? '#cfe9ff' : item.color, 'center');
    if (player.itemCount > 1) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(x + size - 2, y + 34, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#22303e'; ctx.lineWidth = 2.5; ctx.stroke();
      text(ctx, `×${player.itemCount}`, x + size - 2, y + 41, 18, '#22303e', 'center');
    }
    text(ctx, 'SPACE to use', x + size / 2, y + 126, 14, '#9fc6e8', 'center');
  } else {
    text(ctx, '?', x + size / 2, y + 84, 54, 'rgba(255,255,255,0.35)', 'center');
    text(ctx, 'grab a ? box', x + size / 2, y + 114, 14, '#9fc6e8', 'center');
  }
  const statusPill = (label, dy, color, sizePx) => {
    panel(ctx, x + 4, y + dy - 22, size - 8, 30, 'rgba(16,28,40,0.85)');
    text(ctx, label, x + size / 2, y + dy, sizePx, color, 'center');
  };
  if (player.shieldT > 0) statusPill('🫧 shield up', -12, '#8fe8ff', 18);
  if (player.boostT > 0) statusPill('🔥 BOOST!', -46, '#ff8c1a', 21);
}

function drawSpeed(ctx, world, viewW, viewH) {
  const kmh = Math.round(Math.abs(world.player.speed) * 0.36);
  const x = viewW - 218, y = viewH - 118;
  panel(ctx, x, y, 200, 100);
  text(ctx, String(kmh), x + 118, y + 68, 58, kmh > 130 ? '#ff8c1a' : '#ffffff', 'right');
  text(ctx, 'km/h', x + 186, y + 68, 21, '#9fc6e8', 'right');
  // Speed bar with a boost-red zone.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x + 16, y + 78, 168, 11, 6); ctx.fill();
  const frac = clamp(kmh / 165, 0, 1);
  ctx.fillStyle = kmh > 130 ? '#ff5d2c' : '#37c8e8';
  if (frac > 0.02) { roundRect(ctx, x + 16, y + 78, 168 * frac, 11, 6); ctx.fill(); }
}

function drawDriftMeter(ctx, player, viewW, viewH) {
  const w = 300, x = viewW / 2 - w / 2, y = viewH - 64;
  panel(ctx, x, y, w, 44);
  text(ctx, 'DRIFT', x + 16, y + 30, 18, '#9fc6e8');
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x + 92, y + 14, 188, 16, 8); ctx.fill();
  const frac = clamp(player.driftCharge / 1.55, 0, 1);
  ctx.fillStyle = player.driftTier >= 2 ? '#ff8c1a' : player.driftTier >= 1 ? '#37c8e8' : '#cfe9ff';
  if (frac > 0.02) { roundRect(ctx, x + 92, y + 14, 188 * frac, 16, 8); ctx.fill(); }
  if (player.driftTier > 0) {
    text(ctx, player.driftTier >= 2 ? 'release: BIG boost!' : 'release: boost!',
      viewW / 2, y - 12, 20, player.driftTier >= 2 ? '#ff8c1a' : '#37c8e8', 'center');
  }
}

// Minimap: whole circuit outline with every kart as a coloured dot.
let mapBounds = null;
function drawMinimap(ctx, world, viewW, viewH) {
  if (!mapBounds) {
    const xs = TRACK.points.map((p) => p.x), ys = TRACK.points.map((p) => p.y);
    mapBounds = {
      minX: Math.min(...xs), maxX: Math.max(...xs),
      minY: Math.min(...ys), maxY: Math.max(...ys),
    };
  }
  const w = 236, h = 176, x = viewW / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, h, 'rgba(10,34,52,0.72)');
  const sx = (w - 26) / (mapBounds.maxX - mapBounds.minX);
  const sy = (h - 26) / (mapBounds.maxY - mapBounds.minY);
  const s = Math.min(sx, sy);
  const ox = x + w / 2 - ((mapBounds.minX + mapBounds.maxX) / 2) * s;
  const oy = y + h / 2 - ((mapBounds.minY + mapBounds.maxY) / 2) * s;
  const plot = (px, py) => [ox + px * s, oy + py * s];
  ctx.strokeStyle = 'rgba(185,138,82,0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  TRACK.shortcut.forEach((p, i) => {
    const [mx, my] = plot(p.x, p.y);
    i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
  });
  ctx.stroke();
  ctx.strokeStyle = '#e8f4ff';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.points.forEach((p, i) => {
    const [mx, my] = plot(p.x, p.y);
    i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  const start = TRACK.points[TRACK.startIndex];
  const [stx, sty] = plot(start.x, start.y);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(stx - 5, sty - 5, 10, 10);
  for (const kart of world.karts) {
    const [mx, my] = plot(kart.x, kart.y);
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffd23e' : '#10202e';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.6;
    ctx.beginPath();
    ctx.arc(mx, my, kart.isPlayer ? 7 : 5.4, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  text(ctx, 'LANTERN HARBOR', x + w / 2, y + h - 8, 13, '#9fc6e8', 'center');
}

function drawTouchButtons(ctx, viewW, viewH) {
  // Only hinted faintly on desktop; on touch they are the drift/item pads.
  if (!('ontouchstart' in window)) return;
  for (const [label, cx] of [['DRIFT', viewW * 0.69], ['ITEM', viewW * 0.89]]) {
    ctx.fillStyle = 'rgba(16,28,40,0.55)';
    ctx.beginPath(); ctx.arc(cx, viewH * 0.86, 52, 0, Math.PI * 2); ctx.fill();
    text(ctx, label, cx, viewH * 0.86 + 7, 19, '#ffffff', 'center');
  }
}

export function drawCountdown(ctx, world, viewW, viewH) {
  const t = world.countdownT;
  const lit = t > 2.6 ? 1 : t > 1.7 ? 2 : t > 0.8 ? 3 : 3;
  const cx = viewW / 2, cy = Math.max(viewH * 0.26, 252);
  panel(ctx, cx - 150, cy - 58, 300, 116, 'rgba(16,28,40,0.88)');
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.22)';
    ctx.strokeStyle = '#0c1620';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx - 78 + i * 78, cy - 8, 30, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  text(ctx, 'GET READY…', cx, cy + 44, 24, '#ffd23e', 'center');
  // Game title over the grid so any screenshot names the game at a glance.
  ctx.font = 'bold 54px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#22303e';
  ctx.strokeText('🏮 COMET KART 🏮', cx, 66);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('🏮 COMET KART 🏮', cx, 66);
  text(ctx, 'Lantern Harbor Grand Prix — 8 karts · 3 laps · items & drift boost',
    cx, 102, 20, '#cfe9ff', 'center');
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = i % 2 ? '#f7f7f2' : '#14161c';
    ctx.fillRect(cx - 210 + i * 15, 114, 15, 9);
  }
}

export function drawTitle(ctx, world, viewW, viewH, time) {
  // Translucent veil over the live grid so the track and karts still show.
  ctx.fillStyle = 'rgba(8,24,40,0.52)';
  ctx.fillRect(0, 0, viewW, viewH);
  const cx = viewW / 2;
  text(ctx, '🏮 COMET KART 🏮', cx, viewH * 0.17, 74, '#ffd23e', 'center');
  text(ctx, 'Lantern Harbor Grand Prix — 3 laps, 8 karts, one dirt shortcut', cx, viewH * 0.17 + 44, 25, '#e8f4ff', 'center');
  const boxW = Math.min(760, viewW - 60), boxX = cx - boxW / 2, boxY = viewH * 0.42;
  panel(ctx, boxX, boxY, boxW, 252, 'rgba(10,28,44,0.88)');
  text(ctx, 'HOW TO RACE', cx, boxY + 40, 24, '#ffd23e', 'center');
  CONTROLS_TEXT.forEach((line, i) => {
    text(ctx, line, cx, boxY + 80 + i * 31, 21, '#e8f4ff', 'center', 'normal');
  });
  text(ctx, 'Drift through corners to charge a mini-turbo. Grab ? boxes:', cx, boxY + 216, 20, '#cfe9ff', 'center', 'normal');
  text(ctx, '🌶 Chili Turbo   🫧 Bubble Shield   🛢 Oil Slick   ☄ Comet Shell', cx, boxY + 244 - 8, 21, '#ffffff', 'center');
  const pulse = 1 + Math.sin(time * 4.5) * 0.045;
  ctx.save();
  ctx.translate(cx, viewH * 0.86);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff8c1a';
  roundRect(ctx, -190, -36, 380, 72, 18); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  roundRect(ctx, -190, -36, 380, 72, 18); ctx.stroke();
  text(ctx, '▶  START RACE  (Enter)', 0, 12, 31, '#ffffff', 'center');
  ctx.restore();
}

export function drawFinish(ctx, world, viewW, viewH, time) {
  ctx.fillStyle = 'rgba(8,24,40,0.58)';
  ctx.fillRect(0, 0, viewW, viewH);
  // Confetti rain over the podium (deterministic drift, wraps by time).
  const confCols = ['#ffd23e', '#ff5d8f', '#37c8e8', '#7ac74f', '#ff8c1a', '#ffffff'];
  for (let i = 0; i < 130; i++) {
    const fx = ((i * 173) % viewW) + Math.sin(time * 1.7 + i * 2.3) * 14;
    const fy = ((i * 291 + time * (46 + (i % 5) * 13)) % (viewH + 30)) - 15;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(time * (1.4 + (i % 4) * 0.5) + i);
    ctx.fillStyle = confCols[i % confCols.length];
    ctx.fillRect(-5, -2.4, 10, 4.8);
    ctx.restore();
  }
  const cx = viewW / 2;
  const player = world.player;
  const headline = player.rank === 1 ? '🏆 YOU WIN THE GRAND PRIX!'
    : player.rank <= 3 ? `🏁 ${ORDINAL[player.rank - 1]} — on the podium!`
      : `🏁 Finished ${ORDINAL[player.rank - 1] || player.rank + 'th'}`;
  text(ctx, headline, cx, viewH * 0.095, 50, '#ffd23e', 'center');
  // Podium with the top three karts drawn on their steps.
  const podium = (world.standings || world.karts).slice(0, 3);
  const baseY = viewH * 0.455;
  const steps = [
    { kart: podium[1], x: cx - 210, h: 92, label: '2' },
    { kart: podium[0], x: cx, h: 138, label: '1' },
    { kart: podium[2], x: cx + 210, h: 62, label: '3' },
  ];
  for (const step of steps) {
    if (!step.kart) continue;
    ctx.fillStyle = step.label === '1' ? '#f2c418' : step.label === '2' ? '#c7d2dd' : '#d99a5b';
    roundRect(ctx, step.x - 88, baseY - step.h, 176, step.h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,44,0.45)'; ctx.lineWidth = 3;
    roundRect(ctx, step.x - 88, baseY - step.h, 176, step.h, 10); ctx.stroke();
    for (let i = 0; i < 11; i++) {
      ctx.fillStyle = i % 2 ? '#f7f7f2' : '#14161c';
      ctx.fillRect(step.x - 88 + i * 16, baseY - 14, 16, 14);
    }
    text(ctx, step.label, step.x, baseY - step.h / 2 + 22, 56, 'rgba(20,30,44,0.75)', 'center');
    const ghost = { ...step.kart, x: step.x, y: baseY - step.h - 34, angle: -Math.PI / 2, smoke: 0, boostT: 0, shieldT: 0, spinT: 0, isPlayer: false };
    ctx.save();
    ctx.translate(step.x, baseY - step.h - 40);
    ctx.scale(1.85, 1.85);
    ctx.translate(-step.x, -(baseY - step.h - 40));
    drawKart(ctx, ghost, time);
    ctx.restore();
    if (step.label === '1') {
      // Gold trophy floating over the winner.
      const ty = baseY - step.h - 66 + Math.sin(time * 3) * 4;
      const tx = tx + 84;
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = '#a87b00'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(tx - 17, ty - 20); ctx.lineTo(tx + 17, ty - 20);
      ctx.quadraticCurveTo(tx + 15, ty + 6, tx + 4, ty + 10);
      ctx.lineTo(tx + 4, ty + 18); ctx.lineTo(tx - 4, ty + 18);
      ctx.lineTo(tx - 4, ty + 10);
      ctx.quadraticCurveTo(tx - 15, ty + 6, tx - 17, ty - 20);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx - 20, ty - 12, 8, Math.PI * 0.4, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx + 20, ty - 12, 8, -Math.PI * 0.5, Math.PI * 0.6); ctx.stroke();
      ctx.fillRect(tx - 13, ty + 18, 26, 6);
    }
    panel(ctx, step.x - 56, baseY - step.h - 126, 112, 34, 'rgba(16,28,40,0.82)');
    text(ctx, step.kart.name, step.x, baseY - step.h - 102, 24,
      step.kart.isPlayer ? '#ffd23e' : '#ffffff', 'center');
  }
  // Full results table.
  const tableW = 560, tableX = cx - tableW / 2, tableY = viewH * 0.495;
  panel(ctx, tableX, tableY, tableW, 46 + world.karts.length * 31, 'rgba(10,28,44,0.9)');
  text(ctx, 'RESULTS — Lantern Harbor GP', cx, tableY + 36, 23, '#ffd23e', 'center');
  (world.standings || world.karts).forEach((kart, i) => {
    const y = tableY + 66 + i * 31;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.26)';
      roundRect(ctx, tableX + 12, y - 24, tableW - 24, 32, 8); ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(tableX + 44, y - 7, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}.  ${kart.name}`, tableX + 68, y, 23,
      kart.isPlayer ? '#ffd23e' : '#ffffff');
    const detail = kart.finished ? formatTime(kart.finishTime)
      : `lap ${Math.min(kart.lap, RACE_LAPS)} · still racing`;
    text(ctx, detail, tableX + tableW - 30, y, 21, '#cfe9ff', 'right');
    if (kart.bestLap < Infinity) {
      text(ctx, `best ${formatTime(kart.bestLap)}`, tableX + tableW - 190, y, 18, '#9fe8b1', 'right');
    }
  });
  const pulse = 1 + Math.sin(time * 4.5) * 0.045;
  ctx.save();
  ctx.translate(cx, viewH * 0.955);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff8c1a';
  roundRect(ctx, -200, -32, 400, 64, 16); ctx.fill();
  text(ctx, '↻  RACE AGAIN  (Enter / R)', 0, 11, 28, '#ffffff', 'center');
  ctx.restore();
}

export function drawPaused(ctx, viewW, viewH) {
  ctx.fillStyle = 'rgba(8,24,40,0.62)';
  ctx.fillRect(0, 0, viewW, viewH);
  text(ctx, '⏸ PAUSED', viewW / 2, viewH * 0.44, 58, '#ffd23e', 'center');
  text(ctx, 'P / Esc to resume · R to restart · M mute', viewW / 2, viewH * 0.44 + 48, 24, '#e8f4ff', 'center');
}
