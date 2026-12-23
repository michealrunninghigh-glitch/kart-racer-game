// World rendering: a harbour at dusk seen from above — water, quay, grass,
// kerbed asphalt with clear edges, lanterns, tyre stacks and grandstand.
// Karts are drawn as little machines with drivers, distinct by colour and
// number, with drift smoke, boost flames and shield bubbles that read at
// a glance even when the screenshot is shrunk to a contact sheet.
import { TRACK } from './track.js';
import { clamp } from './random.js';

const WORLD = { minX: -1250, maxX: 1450, minY: -950, maxY: 950 };

export function makeCamera() {
  return { x: 0, y: 0, zoom: 1, shake: 0 };
}

export function updateCamera(cam, kart, dt, viewW, viewH) {
  const look = 90;
  const tx = kart.x + Math.cos(kart.angle) * look + kart.vx * 0.22;
  const ty = kart.y + Math.sin(kart.angle) * look + kart.vy * 0.22;
  const k = 1 - Math.exp(-dt * 4.2);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  const speedZoom = 1.12 - clamp(Math.abs(kart.speed) / 460, 0, 1) * 0.24;
  const fit = Math.min(viewW / 1010, viewH / 650);
  cam.zoom += (fit * speedZoom - cam.zoom) * Math.min(1, dt * 2.4);
  if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 2.6);
}

function pathFrom(points, close = true) {
  const path = new Path2D();
  points.forEach((p, i) => (i === 0 ? path.moveTo(p.x, p.y) : path.lineTo(p.x, p.y)));
  if (close) path.closePath();
  return path;
}

// Precomputed ribbons: kerb band, asphalt, shortcut dirt, centre dashes.
let ribbons = null;
function buildRibbons() {
  const pts = TRACK.points;
  const edge = (extra) => pts.map((p) => ({
    x: p.x + p.nx * (p.width / 2 + extra), y: p.y + p.ny * (p.width / 2 + extra),
  }));
  const edgeIn = (extra) => pts.map((p) => ({
    x: p.x - p.nx * (p.width / 2 + extra), y: p.y - p.ny * (p.width / 2 + extra),
  })).reverse();
  ribbons = {
    kerb: pathFrom([...edge(11), ...edgeIn(11)]),
    asphalt: pathFrom([...edge(0), ...edgeIn(0)]),
    shortcut: null,
  };
  const sc = TRACK.shortcut;
  const left = sc.map((p, i) => {
    const q = sc[Math.min(i + 1, sc.length - 1)], r = sc[Math.max(i - 1, 0)];
    const a = Math.atan2(q.y - r.y, q.x - r.x);
    return { x: p.x - Math.sin(a) * 34, y: p.y + Math.cos(a) * 34 };
  });
  const right = sc.map((p, i) => {
    const q = sc[Math.min(i + 1, sc.length - 1)], r = sc[Math.max(i - 1, 0)];
    const a = Math.atan2(q.y - r.y, q.x - r.x);
    return { x: p.x + Math.sin(a) * 34, y: p.y - Math.cos(a) * 34 };
  }).reverse();
  ribbons.shortcut = pathFrom([...left, ...right]);
}

export function drawWorld(ctx, world, cam, viewW, viewH, time) {
  if (!ribbons) buildRibbons();
  ctx.save();
  ctx.fillStyle = '#0a2e4a';
  ctx.fillRect(0, 0, viewW, viewH);
  const shakeX = cam.shake ? (Math.random() - 0.5) * cam.shake * 14 : 0;
  const shakeY = cam.shake ? (Math.random() - 0.5) * cam.shake * 14 : 0;
  ctx.translate(viewW / 2 + shakeX, viewH / 2 + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawHarbour(ctx, time);
  drawGround(ctx);
  drawShortcut(ctx);
  drawTrack(ctx, time);
  drawBoostPads(ctx, world, time);
  drawItemBoxes(ctx, world, time);
  drawSlicks(ctx, world);
  drawDecor(ctx, time);
  for (const comet of world.comets) drawComet(ctx, comet, time);
  const sorted = [...world.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  ctx.restore();
  // Dusk vignette: darkened corners make the lit track pop in thumbnails.
  const vg = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.42,
    viewW / 2, viewH / 2, viewH * 0.95);
  vg.addColorStop(0, 'rgba(4,12,28,0)');
  vg.addColorStop(1, 'rgba(4,12,28,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, viewW, viewH);
}

function drawHarbour(ctx, time) {
  // Water with slow-moving light streaks around the island circuit.
  ctx.fillStyle = '#0a2e4a';
  ctx.fillRect(WORLD.minX - 900, WORLD.minY - 900, 4800, 3800);
  ctx.strokeStyle = 'rgba(255,190,110,0.20)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = WORLD.minX - 500 + ((i * 389) % 3400);
    const y = WORLD.minY - 420 + ((i * 613) % 2800);
    const wob = Math.sin(time * 0.7 + i * 1.9) * 16;
    ctx.beginPath();
    ctx.moveTo(x + wob, y);
    ctx.lineTo(x + 74 + wob, y);
    ctx.stroke();
  }
  // Little moored boats with lanterns in the south harbour.
  for (const [x, y, a, c] of [[-260, 900, 0.3, '#e8b04b'], [180, 940, -0.2, '#d95f4b'], [640, 900, 0.15, '#4ba3e8'], [-820, 860, 0.5, '#7ac74f']]) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-52, 0); ctx.lineTo(40, -17); ctx.lineTo(62, 0); ctx.lineTo(40, 17); ctx.lineTo(-52, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-56, -8); ctx.lineTo(-96, -16);
    ctx.moveTo(-56, 8); ctx.lineTo(-96, 16); ctx.stroke();
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath();
    ctx.moveTo(2, 0); ctx.lineTo(-30, -26); ctx.lineTo(-30, 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a3a16'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(2, -30); ctx.lineTo(2, 8); ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(6, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawGround(ctx) {
  // Island: sand rim, then grass. The track ribbons paint over the middle.
  ctx.fillStyle = '#b98d5a';
  roundRect(ctx, WORLD.minX, WORLD.minY, WORLD.maxX - WORLD.minX, WORLD.maxY - WORLD.minY, 260);
  ctx.fill();
  ctx.fillStyle = '#1c6544';
  roundRect(ctx, WORLD.minX + 46, WORLD.minY + 46, WORLD.maxX - WORLD.minX - 92, WORLD.maxY - WORLD.minY - 92, 220);
  ctx.fill();
  // Mown stripes on the infield.
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, WORLD.minX + 46, WORLD.minY + 46, WORLD.maxX - WORLD.minX - 92, WORLD.maxY - WORLD.minY - 92, 220);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = WORLD.minX; x < WORLD.maxX; x += 190) ctx.fillRect(x, WORLD.minY, 95, WORLD.maxY - WORLD.minY);
  // Deterministic grass texture: tone patches, speckles, tiny flowers.
  // Painted before the track ribbon, so the road covers anything under it.
  for (let i = 0; i < 90; i++) {
    const x = WORLD.minX + 70 + ((i * 521) % 2560);
    const y = WORLD.minY + 70 + ((i * 887) % 1760);
    ctx.fillStyle = i % 2 ? 'rgba(10,60,36,0.13)' : 'rgba(70,170,100,0.08)';
    ctx.beginPath(); ctx.ellipse(x, y, 52 + (i % 5) * 16, 26 + (i % 3) * 11, i * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  const flower = ['#ffd23e', '#ff8fb3', '#ffffff', '#ffb347'];
  for (let i = 0; i < 700; i++) {
    const x = WORLD.minX + 56 + ((i * 613) % 2588);
    const y = WORLD.minY + 56 + ((i * 977) % 1788);
    ctx.fillStyle = i % 9 === 0 ? flower[i % 4] : 'rgba(190,255,205,0.16)';
    ctx.beginPath(); ctx.arc(x, y, i % 9 === 0 ? 2.6 : 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawShortcut(ctx) {
  ctx.fillStyle = '#b98a52';
  ctx.fill(ribbons.shortcut);
  ctx.strokeStyle = 'rgba(90,58,28,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 20]);
  ctx.stroke(ribbons.shortcut);
  ctx.setLineDash([]);
  // A hand-painted sign so players spot the dirt line on purpose.
  const mid = TRACK.shortcut[20];
  ctx.save();
  ctx.translate(mid.x - 66, mid.y - 58);
  ctx.rotate(-0.32);
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(-4, 0, 8, 44);
  ctx.fillStyle = '#ffd23e';
  roundRect(ctx, -62, -34, 124, 38, 7); ctx.fill();
  ctx.fillStyle = '#4a2c00';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHORTCUT →', 0, -8);
  ctx.restore();
}

function drawTrack(ctx, time) {
  // Kerbs: red band, then white dashes clipped to the same band.
  ctx.fillStyle = '#d93b3b';
  ctx.fill(ribbons.kerb);
  ctx.save();
  ctx.clip(ribbons.kerb);
  ctx.strokeStyle = '#f7f7f2';
  ctx.lineWidth = 24;
  ctx.setLineDash([34, 34]);
  ctx.lineDashOffset = 17;
  for (const side of [1, -1]) {
    ctx.beginPath();
    TRACK.points.forEach((p, i) => {
      const x = p.x + p.nx * side * (p.width / 2 + 5);
      const y = p.y + p.ny * side * (p.width / 2 + 5);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
  ctx.setLineDash([]);
  // Asphalt: darker than the grass so karts and kerbs pop, with a rubbered
  // racing line and speckle texture instead of one flat fill.
  ctx.fillStyle = '#3f465c';
  ctx.fill(ribbons.asphalt);
  ctx.save();
  ctx.clip(ribbons.asphalt);
  ctx.strokeStyle = 'rgba(12,14,22,0.20)';
  ctx.lineWidth = 40;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath(); ctx.stroke();
  for (let i = 0; i < TRACK.count; i += 2) {
    const p = TRACK.points[i];
    const off = ((i * 37) % 81) - 40;
    ctx.fillStyle = i % 4 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.arc(p.x + p.nx * off, p.y + p.ny * off, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  for (const side of [1, -1]) {
    ctx.beginPath();
    TRACK.points.forEach((p, i) => {
      const x = p.x + p.nx * side * (p.width / 2 - 5);
      const y = p.y + p.ny * side * (p.width / 2 - 5);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,210,62,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([30, 42]);
  ctx.beginPath();
  TRACK.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx);
  drawGridSlots(ctx);
  drawLanternString(ctx, time);
}

// Glowing paper lanterns strung along both kerbs: the harbour festival
// look that names the circuit, readable even in a shrunk screenshot.
function drawLanternString(ctx, time) {
  const cols = ['#ffb347', '#ff7a59', '#ffd23e', '#ff5d8f'];
  for (let i = 0; i < TRACK.count; i += 7) {
    const p = TRACK.points[i];
    for (const side of [1, -1]) {
      const x = p.x + p.nx * side * (p.width / 2 + 30);
      const y = p.y + p.ny * side * (p.width / 2 + 30);
      const glow = 0.65 + Math.sin(time * 2.6 + i * 1.3 + side) * 0.35;
      const halo = ctx.createRadialGradient(x, y, 2, x, y, 27);
      halo.addColorStop(0, `rgba(255,180,90,${0.42 * glow})`);
      halo.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(x, y, 27, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cols[((i / 7) | 0) % cols.length];
      ctx.beginPath(); ctx.ellipse(x, y, 9.5, 12.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,244,200,0.95)';
      ctx.beginPath(); ctx.ellipse(x, y, 4.4, 7.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a3a16';
      ctx.fillRect(x - 4.5, y - 15, 9, 3.4);
      ctx.fillRect(x - 4.5, y + 11.6, 9, 3.4);
    }
  }
}

function drawStartLine(ctx) {
  const p = TRACK.points[TRACK.startIndex];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const half = p.width / 2, cell = 15;
  for (let row = 0; row < 2; row++) {
    for (let y = -half; y < half; y += cell) {
      ctx.fillStyle = ((row + Math.round((y + half) / cell)) % 2 === 0) ? '#14161c' : '#f7f7f2';
      ctx.fillRect(row * cell - cell, y, cell, Math.min(cell, half - y));
    }
  }
  ctx.restore();
  // Start gantry: two posts and a banner naming the circuit.
  const a = { x: p.x + p.nx * (half + 26), y: p.y + p.ny * (half + 26) };
  const b = { x: p.x - p.nx * (half + 26), y: p.y - p.ny * (half + 26) };
  ctx.strokeStyle = '#22303e';
  ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  // Chequered trim along the gantry beam.
  for (let i = 0; i < 14; i++) {
    const t0 = i / 14;
    const x = a.x + (b.x - a.x) * t0, y = a.y + (b.y - a.y) * t0;
    ctx.fillStyle = i % 2 ? '#f7f7f2' : '#14161c';
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.angle);
    ctx.fillRect(0, -5, (half * 2 + 52) / 14, 10);
    ctx.restore();
  }
  // Lanterns on the gantry posts; the circuit name lives on the minimap,
  // title and results, so no banner ever covers the grid or the HUD.
  for (const post of [a, b]) {
    ctx.fillStyle = '#ffa642';
    ctx.beginPath(); ctx.arc(post.x, post.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffdc96';
    ctx.beginPath(); ctx.arc(post.x, post.y, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawGridSlots(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const idx = (TRACK.startIndex - 6 - row * 7 + TRACK.count) % TRACK.count;
    const p = TRACK.points[idx];
    const lateral = col === 0 ? -27 : 27;
    ctx.save();
    ctx.translate(p.x + p.nx * lateral, p.y + p.ny * lateral);
    ctx.rotate(p.angle);
    ctx.strokeRect(-24, -17, 48, 34);
    ctx.restore();
  }
}

function drawBoostPads(ctx, world, time) {
  for (const pad of world.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6) * 0.25;
    ctx.fillStyle = 'rgba(24,20,34,0.72)';
    roundRect(ctx, -28, -38, 56, 76, 9); ctx.fill();
    ctx.strokeStyle = `rgba(255,140,26,${pulse})`;
    ctx.lineWidth = 4;
    roundRect(ctx, -28, -38, 56, 76, 9); ctx.stroke();
    ctx.fillStyle = `rgba(255,122,26,${0.42 * pulse})`;
    roundRect(ctx, -24, -34, 48, 68, 7); ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (const dx of [-14, 8]) {
      ctx.beginPath();
      ctx.moveTo(dx - 10, -24); ctx.lineTo(dx + 12, 0); ctx.lineTo(dx - 10, 24);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawItemBoxes(ctx, world, time) {
  for (const box of world.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 3 + box.spin) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(box.spin) * 0.22);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, 20 - bob, 21, 7, 0, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(-20, -20, 20, 20);
    grad.addColorStop(0, '#7ef0ff');
    grad.addColorStop(0.5, '#2ea8ff');
    grad.addColorStop(1, '#7a5cff');
    ctx.fillStyle = grad;
    roundRect(ctx, -20, -20, 40, 40, 9); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.4;
    roundRect(ctx, -20, -20, 40, 40, 9); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, 11);
    ctx.restore();
  }
}

function drawSlicks(ctx, world) {
  for (const slick of world.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(18,18,26,0.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, 25, 17, slick.age, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(140,200,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-7, -5, 9, 4, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawDecor(ctx, time) {
  // Trees and lanterns sprinkled on the grass, clear of the road ribbon.
  let placed = 0;
  for (let i = 0; i < 260 && placed < 110; i++) {
    const x = WORLD.minX + 90 + ((i * 733) % (WORLD.maxX - WORLD.minX - 180));
    const y = WORLD.minY + 90 + ((i * 1049) % (WORLD.maxY - WORLD.minY - 180));
    let clear = true;
    for (let k = 0; k < TRACK.count; k += 9) {
      const p = TRACK.points[k];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 130 ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    placed++;
    if (i % 4 === 0) {
      // Paper lantern on a pole, glowing against the dusk.
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x, y - 14); ctx.stroke();
      const glow = 0.75 + Math.sin(time * 2.4 + i) * 0.25;
      const halo = ctx.createRadialGradient(x, y - 22, 2, x, y - 22, 46);
      halo.addColorStop(0, `rgba(255,170,80,${0.45 * glow})`);
      halo.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(x, y - 22, 46, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,166,66,${glow})`;
      ctx.beginPath(); ctx.ellipse(x, y - 22, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,150,0.9)';
      ctx.beginPath(); ctx.ellipse(x, y - 22, 5, 8, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(x + 8, y + 11, 26, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a3a16';
      ctx.fillRect(x - 3, y + 8, 6, 14);
      ctx.fillStyle = i % 3 ? '#12492a' : '#175c33';
      for (const [ox, oy, rr] of [[-13, 5, 16], [13, 5, 16], [0, -9, 19], [0, 8, 17]]) {
        ctx.beginPath(); ctx.arc(x + ox, y + oy, rr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#237a46';
      for (const [ox, oy, rr] of [[-9, -6, 8.5], [8, -11, 7.5], [1, 2, 8.5]]) {
        ctx.beginPath(); ctx.arc(x + ox, y + oy, rr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(190,255,205,0.5)';
      for (let d = 0; d < 5; d++) {
        ctx.beginPath();
        ctx.arc(x - 12 + ((i * 7 + d * 11) % 25), y - 14 + ((i * 5 + d * 9) % 22), 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Tyre stacks on corner outsides: instant "racetrack" read.
  for (let i = 20; i < TRACK.count; i += 44) {
    const p = TRACK.points[i];
    if (Math.abs(p.curve) < 0.004) continue;
    const side = p.curve > 0 ? -1 : 1;
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const q = TRACK.points[(i + sIdx * 2) % TRACK.count];
      const x = q.x + q.nx * side * (q.width / 2 + 54);
      const y = q.y + q.ny * side * (q.width / 2 + 54);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x + 3, y + 5, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sIdx % 2 ? '#f2f2ea' : '#d93b3b';
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c1f26';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a5064';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Lighthouse on the hairpin point, beam sweeping the harbour.
  const hp = TRACK.points[TRACK.hairpin];
  const lx = hp.x - 190, ly = hp.y - 150;
  ctx.save();
  ctx.translate(lx, ly);
  const beam = time * 0.55;
  const grad = ctx.createRadialGradient(0, -112, 6, 0, -112, 330);
  grad.addColorStop(0, 'rgba(255,240,170,0.34)');
  grad.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -112);
  ctx.arc(0, -112, 330, beam - 0.24, beam + 0.24);
  ctx.closePath(); ctx.fill();
  for (let band = 0; band < 5; band++) {
    ctx.fillStyle = band % 2 ? '#f2f2ea' : '#d93b3b';
    const w = 24 - band * 2.6;
    ctx.fillRect(-w, -band * 24, w * 2, 24);
  }
  ctx.fillStyle = '#22303e';
  ctx.fillRect(-15, -132, 30, 12);
  ctx.fillStyle = '#ffe98a';
  ctx.beginPath(); ctx.arc(0, -112, 9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Grandstand along the start straight: stepped tiers, two-tone crowd
  // (head + shirt), bunting and flag poles — a stand, not a dot matrix.
  ctx.save();
  ctx.translate(120, 790);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(ctx, -252, -38, 508, 92, 12); ctx.fill();
  ctx.fillStyle = '#2b3a4a';
  roundRect(ctx, -250, -46, 500, 92, 12); ctx.fill();
  const tierCols = ['#3a4c61', '#33445a', '#2d3e52'];
  for (let r = 0; r < 3; r++) {
    ctx.fillStyle = tierCols[r];
    ctx.fillRect(-244, -14 + r * 20, 488, 19);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(-244, -14 + r * 20, 488, 2.4);
  }
  ctx.fillStyle = '#ffd23e';
  roundRect(ctx, -250, -46, 500, 27, 10); ctx.fill();
  ctx.fillStyle = '#22303e';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ COMET KART GRAND PRIX ★', 0, -26);
  const crowd = ['#ff5d8f', '#3e9b4f', '#7a5cff', '#ff8c1a', '#12b5a5', '#f2c418', '#e23b3b', '#1e7bff'];
  const skin = ['#f2c49b', '#c98a5a', '#8a5a3a', '#f7d7b5'];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 34; c++) {
      if ((c * 7 + r * 13) % 17 === 0) continue; // a few empty seats
      const cx = -232 + c * 14 + (r % 2) * 5;
      const bounce = Math.abs(Math.sin(time * 3 + c * 0.8 + r)) * 2.6;
      const cy = -6 + r * 20 - bounce;
      ctx.fillStyle = crowd[(r * 34 + c * 3) % crowd.length];
      ctx.beginPath(); ctx.arc(cx, cy + 5.5, 5.6, Math.PI, 0); ctx.fill();
      ctx.fillStyle = skin[(c + r * 2) % skin.length];
      ctx.beginPath(); ctx.arc(cx, cy, 3.9, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Bunting under the banner + flags on both ends.
  for (let c = 0; c < 25; c++) {
    ctx.fillStyle = crowd[c % crowd.length];
    const bx = -240 + c * 20;
    ctx.beginPath();
    ctx.moveTo(bx, -18); ctx.lineTo(bx + 15, -18); ctx.lineTo(bx + 7.5, -7);
    ctx.closePath(); ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(side * 242, -44); ctx.lineTo(side * 242, -86); ctx.stroke();
    ctx.fillStyle = side < 0 ? '#e23b3b' : '#1e7bff';
    ctx.beginPath();
    ctx.moveTo(side * 242, -86);
    ctx.lineTo(side * 242 - side * 34, -78 + Math.sin(time * 5 + side) * 2.4);
    ctx.lineTo(side * 242, -68);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawComet(ctx, comet, time) {
  ctx.save();
  ctx.translate(comet.x, comet.y);
  ctx.rotate(comet.angle);
  const flame = 26 + Math.sin(time * 34) * 8;
  ctx.fillStyle = 'rgba(255,122,26,0.85)';
  ctx.beginPath();
  ctx.moveTo(-12, -8); ctx.lineTo(-12 - flame, 0); ctx.lineTo(-12, 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#7a4a00';
  ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('☄', 0, 6);
  ctx.restore();
}

// One kart, drawn facing +x: shadow, wheels, body, nose, seat, driver with
// helmet, spoiler and racing number; effects layer on top.
export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  const ks = kart.isPlayer ? 1.36 : 1.26;
  ctx.scale(ks, ks);
  // Headlight cone: dusk racing reads instantly, direction is obvious.
  ctx.save();
  ctx.rotate(kart.angle);
  const beam = ctx.createLinearGradient(24, 0, 108, 0);
  beam.addColorStop(0, 'rgba(255,236,170,0.13)');
  beam.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(24, -6); ctx.lineTo(94, -21); ctx.lineTo(94, 21); ctx.lineTo(24, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  if (kart.isPlayer) {
    // Double gold ring under the player kart, pulsing so it is never lost.
    ctx.strokeStyle = `rgba(255,210,62,${0.8 + Math.sin(time * 5) * 0.2})`;
    ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.ellipse(0, 4, 40, 28.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 4, 45, 32.5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Speed streaks trailing fast karts: motion you can see in a still.
  if (Math.abs(kart.speed) > 255 || kart.boostT > 0) {
    ctx.save();
    ctx.rotate(kart.angle);
    const len = 20 + Math.abs(kart.speed) * 0.11;
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineCap = 'round';
    for (const [oy, lw, shrink] of [[-19, 3.4, 0], [0, 2.6, 14], [19, 3.4, 6]]) {
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(-30, oy);
      ctx.lineTo(-30 - len + shrink, oy);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Drift smoke and boost flames sit under the body.
  if (kart.smoke > 0.05 || kart.drifting) {
    ctx.fillStyle = 'rgba(240,240,240,0.4)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-22, side * 15, 15 + kart.smoke * 9, 8 + kart.smoke * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (kart.driftTier > 0) {
      ctx.fillStyle = kart.driftTier >= 2 ? '#ff8c1a' : '#37c8e8';
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.arc(-24, side * 16, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (kart.boostT > 0) {
    const flame = 30 + Math.sin(time * 40 + kart.number) * 11;
    ctx.fillStyle = 'rgba(255,90,26,0.9)';
    ctx.beginPath();
    ctx.moveTo(-24, -9); ctx.lineTo(-24 - flame, 0); ctx.lineTo(-24, 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,210,62,0.95)';
    ctx.beginPath();
    ctx.moveTo(-24, -5); ctx.lineTo(-24 - flame * 0.62, 0); ctx.lineTo(-24, 5);
    ctx.closePath(); ctx.fill();
  }
  ctx.rotate(kart.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 6, 27, 18, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels: small fronts showing steering lock, fat rears.
  ctx.fillStyle = '#14161c';
  for (const [wx, wy, front] of [[16, -16, 1], [16, 16, 1], [-16, -18, 0], [-16, 18, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    const ww = front ? 15 : 19, wh = front ? 10.5 : 13.5;
    roundRect(ctx, -ww / 2, -wh / 2, ww, wh, 4.5); ctx.fill();
    ctx.fillStyle = '#c7d2dd';
    ctx.beginPath(); ctx.arc(0, 0, front ? 3 : 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14161c';
    ctx.restore();
  }
  // Tapered body shell: pointed nose, wide hips — a kart silhouette, not a
  // rectangle. Player gets a white keyline under the dark outline.
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-24, -14);
    ctx.quadraticCurveTo(-26, 0, -24, 14);
    ctx.lineTo(-4, 17);
    ctx.quadraticCurveTo(16, 15, 26, 6);
    ctx.quadraticCurveTo(34, 0, 26, -6);
    ctx.quadraticCurveTo(16, -15, -4, -17);
    ctx.closePath();
  };
  if (kart.isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6.5;
    bodyPath(); ctx.stroke();
  }
  ctx.fillStyle = kart.color;
  bodyPath(); ctx.fill();
  ctx.strokeStyle = 'rgba(10,16,26,0.9)';
  ctx.lineWidth = 2.8;
  bodyPath(); ctx.stroke();
  // Side pods in the accent colour + centre stripe to the nose.
  ctx.fillStyle = '#22303e';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(-9, side * 11.5, 10.5, 4.4, side * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = kart.accent;
  roundRect(ctx, -22, -3.4, 42, 6.8, 3.4); ctx.fill();
  // Front wing and exhausts.
  ctx.fillStyle = '#22303e';
  roundRect(ctx, 25, -15, 6.5, 30, 3); ctx.fill();
  ctx.fillStyle = '#9aa5b1';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(-26, side * 7, 3.1, 0, Math.PI * 2); ctx.fill();
  }
  // Spoiler on two struts.
  ctx.fillStyle = '#22303e';
  ctx.fillRect(-27, -13, 5, 5);
  ctx.fillRect(-27, 8, 5, 5);
  roundRect(ctx, -31, -19, 7.5, 38, 3); ctx.fill();
  ctx.fillStyle = kart.accent;
  roundRect(ctx, -31, -19, 7.5, 6, 3); ctx.fill();
  roundRect(ctx, -31, 13, 7.5, 6, 3); ctx.fill();
  // Seat, steering wheel, driver arms and a bigger striped helmet.
  ctx.fillStyle = '#22303e';
  roundRect(ctx, -15, -11.5, 21, 23, 7); ctx.fill();
  ctx.strokeStyle = kart.accent;
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-4, side * 8);
    ctx.lineTo(7, side * 4.5);
    ctx.stroke();
  }
  ctx.fillStyle = kart.accent;
  ctx.beginPath(); ctx.arc(-4, 0, 10.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-4, 0, 9.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.fillRect(-13.2, -1.9, 18.4, 3.8);
  ctx.fillStyle = '#bfe9ff';
  ctx.beginPath(); ctx.ellipse(2.2, 0, 4.0, 5.6, 0, 0, Math.PI * 2); ctx.fill();
  // Racing number on the nose.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(20, 0, 7.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22303e';
  ctx.font = 'bold 10.5px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kart.number), 20, 3.6);
  ctx.restore();

  // Shield bubble and spin stars float above the kart, unrotated.
  if (kart.shieldT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(120,225,255,0.22)';
    ctx.strokeStyle = 'rgba(190,245,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 34 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-12, -14, 9, 5, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (kart.spinT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 30);
    ctx.font = '17px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i * Math.PI * 2) / 3;
      ctx.fillText('⭐', Math.cos(a) * 17, Math.sin(a) * 6);
    }
    ctx.restore();
  }
  if (kart.isPlayer) {
    // Bouncing YOU pill so the player never loses their own kart.
    const bob = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#22303e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(kart.x, kart.y - 40 + bob);
    ctx.lineTo(kart.x - 10, kart.y - 54 + bob);
    ctx.lineTo(kart.x + 10, kart.y - 54 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    roundRect(ctx, kart.x - 28, kart.y - 82 + bob, 56, 28, 9);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#22303e';
    ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', kart.x, kart.y - 62 + bob);
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
