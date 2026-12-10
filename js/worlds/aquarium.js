// The aquarium, desktop size: Drip's home behind your icons.
//
// Painted at the screen's full resolution. The still parts (distant reef, sand, pebbles)
// are drawn once per size into cached layers; everything else moves: kelp and a garden
// that sway, light rays and caustics on the sand, fish, a school of minnows, a crab, a
// turtle now and then, jellyfish at night, bubbles and drifting specks. The water's
// surface shows the real sky and weather: rain ripples, snow sinking, lightning flashes,
// sunsets and moonlight.

import { TAU, clamp, hex, mix, rgb, rng, smoothstep } from '../util.js';
import { createView, outside } from './common.js';

const DAY_TOP = hex('#2fa6dc');
const DAY_BOT = hex('#0b3f6e');
const NIGHT_TOP = hex('#0c2350');
const NIGHT_BOT = hex('#020a1c');
const STORM_TOP = hex('#3d6680');
const DUSK = hex('#f0956a');

const R = rng(7);
const between = (a, b) => a + R() * (b - a);

// ---------- cached still layers ----------

function makeLayer(W, H, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * dpr));
  c.height = Math.max(1, Math.round(H * dpr));
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, g };
}

function ridge(g, W, base, amp, seed, color, step) {
  const r = rng(seed);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, base + 400);
  let y = base;
  for (let x = 0; x <= W + step; x += step) {
    y = base - Math.abs(Math.sin(x * 0.0021 + seed) * amp) - r() * amp * 0.35 - Math.sin(x * 0.0007 + seed * 2) * amp * 0.6;
    g.lineTo(x, y);
  }
  g.lineTo(W, base + 400);
  g.closePath();
  g.fill();
}

/** Distant reef: hazy rock ridges and coral silhouettes. */
function paintFar(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  ridge(g, W, H * 0.66, 120 * u, 3, 'rgba(20,80,130,0.35)', 14 * u);
  ridge(g, W, H * 0.72, 90 * u, 11, 'rgba(14,64,108,0.45)', 12 * u);
  // hazy sea fans and coral mounds on the far ridge
  const r = rng(21);
  for (let i = 0; i < 22; i++) {
    const x = r() * W;
    const base = H * 0.73 - r() * 50 * u;
    const s = (50 + r() * 70) * u;
    g.fillStyle = 'rgba(30,95,140,0.42)';
    if (r() < 0.5) seaFan(g, x, base, s, r, 'rgba(30,95,140,0.42)');
    else {
      g.beginPath();
      g.ellipse(x, base, s * 0.8, s * 0.5, 0, Math.PI, 0);
      g.fill();
    }
  }
  return c;
}

function seaFan(g, x, base, s, r, color) {
  g.save();
  g.strokeStyle = color;
  g.lineCap = 'round';
  branch(g, x, base, -Math.PI / 2 + (r() - 0.5) * 0.3, s * 0.45, 6, s * 0.07, r, 1.05);
  g.restore();
}

/** The reef between the props: brain coral, tube sponges, staghorn and sea fans in colour. */
function paintReef(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const r = rng(33);
  const keepOut = [[L.pipeX, 70 * u], [L.rockX, 150 * u], [L.clamX, 150 * u], [L.chestX, 80 * u]];
  const free = (x) => keepOut.every(([kx, kw]) => Math.abs(x - kx) > kw);
  const cols = ['#ff7a8a', '#c86bdf', '#ff9f5a', '#ffd166', '#5fd0c0', '#7a8cff'];
  for (let i = 0; i < 150; i++) {
    const x = r() * W;
    const back = r() < 0.55; // behind the props, a little higher up the dune
    if (!back && !free(x)) continue;
    const base = L.sandTop + (back ? -6 + r() * 12 : 14 + r() * 26) * u;
    const col = cols[Math.floor(r() * cols.length)];
    const kind = r();
    const s = (34 + r() * 50) * u;
    if (kind < 0.25) brainCoral(g, x, base, s, col);
    else if (kind < 0.5) tubes(g, x, base, s, col, r);
    else if (kind < 0.75) {
      g.strokeStyle = col;
      g.lineCap = 'round';
      branch(g, x, base, -Math.PI / 2, s * 0.5, 4, s * 0.12, r);
    } else seaFan(g, x, base, s * 1.4, r, col);
  }
  return c;
}

function brainCoral(g, x, base, s, col) {
  const bg = g.createRadialGradient(x - s * 0.3, base - s * 0.6, s * 0.1, x, base - s * 0.3, s);
  bg.addColorStop(0, '#fff0d8');
  bg.addColorStop(0.35, col);
  bg.addColorStop(1, 'rgba(40,20,40,0.9)');
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(x, base, s * 0.75, s * 0.62, 0, Math.PI, 0);
  g.fill();
  g.strokeStyle = 'rgba(60,20,40,0.35)';
  g.lineWidth = Math.max(1, s * 0.04);
  for (let k = 1; k < 5; k++) {
    g.beginPath();
    for (let a = Math.PI; a <= TAU; a += 0.12) {
      const rr = (k / 5) * s * 0.7 + Math.sin(a * 9 + k) * s * 0.03;
      g.lineTo(x + Math.cos(a) * rr, base + Math.sin(a) * rr * 0.82);
    }
    g.stroke();
  }
}

function tubes(g, x, base, s, col, r) {
  for (let k = 0; k < 4; k++) {
    const tx = x + (k - 1.5) * s * 0.28;
    const th = s * (0.6 + r() * 0.8);
    const tw = s * 0.16;
    const tg = g.createLinearGradient(tx - tw, 0, tx + tw, 0);
    tg.addColorStop(0, 'rgba(30,10,30,0.6)');
    tg.addColorStop(0.4, col);
    tg.addColorStop(1, 'rgba(30,10,30,0.6)');
    g.fillStyle = tg;
    g.fillRect(tx - tw, base - th, tw * 2, th);
    g.fillStyle = 'rgba(20,0,20,0.6)';
    g.beginPath();
    g.ellipse(tx, base - th, tw, tw * 0.4, 0, 0, TAU);
    g.fill();
  }
}

function branch(g, x, y, a, len, depth, width, r, spread = 1) {
  if (depth <= 0 || len < 4) return;
  const x2 = x + Math.cos(a) * len;
  const y2 = y + Math.sin(a) * len;
  g.lineCap = 'round';
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x2, y2);
  g.stroke();
  const n = 2;
  for (let i = 0; i < n; i++) branch(g, x2, y2, a + (i - 0.5) * (0.5 + r() * 0.6) * spread, len * (0.62 + r() * 0.18), depth - 1, width * 0.72, r, spread);
}

/** The sand bed: dunes, grains, pebbles, shells and a starfish or two. */
function paintSand(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const top = L.sandTop;
  const dune = (x) => top - Math.sin(x * 0.0026) * 22 * u - Math.sin(x * 0.0071 + 1) * 9 * u;
  const grad = g.createLinearGradient(0, top - 40 * u, 0, H);
  grad.addColorStop(0, '#e9d3a0');
  grad.addColorStop(0.35, '#d6b97f');
  grad.addColorStop(1, '#a88655');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W + 8; x += 8 * u) g.lineTo(x, dune(x));
  g.lineTo(W, H);
  g.closePath();
  g.fill();
  // ripples in the sand
  g.strokeStyle = 'rgba(140,105,60,0.22)';
  g.lineWidth = 2 * u;
  const r = rng(5);
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = dune(x) + 20 * u + r() * (H - top - 30 * u);
    const w = (30 + r() * 60) * u;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.quadraticCurveTo(x, y - 6 * u, x + w / 2, y);
    g.stroke();
  }
  // grains
  for (let i = 0; i < W * H * 0.0009; i++) {
    const x = r() * W;
    const y = dune(x) + r() * (H - dune(x));
    g.fillStyle = r() < 0.5 ? 'rgba(255,245,220,0.5)' : 'rgba(120,90,50,0.35)';
    g.fillRect(x, y, 1.4 * u, 1.4 * u);
  }
  // pebbles
  const pebbleCols = ['#8d9aa6', '#b4a08a', '#6f7b86', '#c9b8a0', '#9a8676'];
  for (let i = 0; i < 70; i++) {
    const x = r() * W;
    const y = dune(x) + (10 + r() * (H - top - 20 * u));
    const rr = (4 + r() * 12) * u;
    g.fillStyle = 'rgba(60,40,20,0.25)';
    g.beginPath();
    g.ellipse(x + 2 * u, y + rr * 0.4, rr, rr * 0.45, 0, 0, TAU);
    g.fill();
    const pg = g.createRadialGradient(x - rr * 0.3, y - rr * 0.4, rr * 0.1, x, y, rr);
    pg.addColorStop(0, '#f2eee8');
    pg.addColorStop(0.3, pebbleCols[i % pebbleCols.length]);
    pg.addColorStop(1, '#4a4a4a');
    g.fillStyle = pg;
    g.beginPath();
    g.ellipse(x, y, rr, rr * 0.7, r() * 0.5, 0, TAU);
    g.fill();
  }
  // shells
  for (let i = 0; i < 12; i++) {
    const x = r() * W;
    const y = dune(x) + (16 + r() * (H - top - 40 * u));
    shell(g, x, y, (9 + r() * 7) * u, r() * 0.8 - 0.4);
  }
  // starfish
  starfish(g, W * 0.86, H * 0.95, 26 * u, 0.3, '#ff8a5c');
  starfish(g, W * 0.12, H * 0.97, 20 * u, -0.5, '#ffb347');
  return { c, dune };
}

function shell(g, x, y, s, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = '#fbe3d0';
  g.beginPath();
  g.moveTo(0, s * 0.4);
  g.arc(0, 0, s, Math.PI * 1.05, Math.PI * 1.95);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(190,120,90,0.6)';
  g.lineWidth = s * 0.1;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.1 + i * 0.2);
    g.beginPath();
    g.moveTo(0, s * 0.35);
    g.lineTo(Math.cos(a) * s * 0.95, Math.sin(a) * s * 0.95);
    g.stroke();
  }
  g.restore();
}

function starfish(g, x, y, s, rot, col) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(1, 0.55);
  g.fillStyle = col;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2;
    const rr = i % 2 ? s * 0.42 : s;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    for (let k = 1; k <= 3; k++) {
      g.beginPath();
      g.arc(Math.cos(a) * s * 0.22 * k, Math.sin(a) * s * 0.22 * k, s * 0.05, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

// ---------- living things ----------

const SPECIES = [
  { body: '#ff8a3c', belly: '#ffd2a8', fin: '#ff6a1c', stripes: '#ffffff', len: 46 }, // clownfish
  { body: '#2f6fe0', belly: '#7fb2ff', fin: '#16224a', tail: '#ffd23f', len: 58 }, // blue tang
  { body: '#ffd23f', belly: '#fff1a8', fin: '#f2b400', len: 48 }, // yellow tang
  { body: '#c46cf0', belly: '#ffd0ff', fin: '#ffcf3f', len: 38 }, // royal gramma-ish
  { body: '#e24b5b', belly: '#ffb0b8', fin: '#b02838', len: 52 },
];

function drawFish(g, f, t, u) {
  const sp = f.sp;
  const L = sp.len * f.s * u;
  g.save();
  g.translate(f.x, f.y);
  g.scale(f.flip, 1);
  g.rotate(Math.sin(t * 1.3 + f.ph) * 0.06);
  const wag = Math.sin(t * f.wag + f.ph) * 0.35;
  // tail
  g.fillStyle = sp.tail || sp.fin;
  g.save();
  g.translate(-L * 0.45, 0);
  g.rotate(wag);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(-L * 0.25, -L * 0.32, -L * 0.36, -L * 0.3);
  g.quadraticCurveTo(-L * 0.26, 0, -L * 0.36, L * 0.3);
  g.quadraticCurveTo(-L * 0.25, L * 0.32, 0, 0);
  g.fill();
  g.restore();
  // fins
  g.fillStyle = sp.fin;
  g.beginPath();
  g.moveTo(-L * 0.25, -L * 0.2);
  g.quadraticCurveTo(0, -L * 0.48, L * 0.2, -L * 0.22);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(-L * 0.15, L * 0.2);
  g.quadraticCurveTo(0, L * 0.4, L * 0.12, L * 0.2);
  g.closePath();
  g.fill();
  // body
  const bg = g.createLinearGradient(0, -L * 0.3, 0, L * 0.3);
  bg.addColorStop(0, sp.body);
  bg.addColorStop(1, sp.belly);
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(0, 0, L * 0.5, L * 0.27, 0, 0, TAU);
  g.fill();
  if (sp.stripes) {
    g.save();
    g.clip();
    g.fillStyle = sp.stripes;
    for (const sx of [-0.18, 0.12]) {
      g.beginPath();
      g.ellipse(L * sx, 0, L * 0.06, L * 0.3, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  // pectoral fin flapping
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.save();
  g.translate(L * 0.1, L * 0.06);
  g.rotate(0.6 + Math.sin(t * 6 + f.ph) * 0.4);
  g.beginPath();
  g.ellipse(-L * 0.08, 0, L * 0.1, L * 0.04, 0, 0, TAU);
  g.fill();
  g.restore();
  // eye
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(L * 0.3, -L * 0.05, L * 0.075, 0, TAU);
  g.fill();
  g.fillStyle = '#0b1630';
  g.beginPath();
  g.arc(L * 0.32, -L * 0.05, L * 0.045, 0, TAU);
  g.fill();
  g.restore();
}

function drawMinnow(g, x, y, dir, s, t, ph) {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = 'rgba(210,235,250,0.85)';
  g.beginPath();
  g.ellipse(0, 0, s, s * 0.32, 0, 0, TAU);
  g.fill();
  const wag = Math.sin(t * 14 + ph) * s * 0.2;
  g.beginPath();
  g.moveTo(-s * 0.8, 0);
  g.lineTo(-s * 1.4, -s * 0.35 + wag);
  g.lineTo(-s * 1.4, s * 0.35 + wag);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(120,200,255,0.8)';
  g.fillRect(-s * 0.6, -s * 0.04, s * 1.2, s * 0.08);
  g.restore();
}

function drawTurtle(g, x, y, s, dir, t) {
  g.save();
  g.translate(x, y);
  g.scale(dir * s, s);
  const paddle = Math.sin(t * 2.2);
  g.fillStyle = '#7bb37a';
  // flippers
  for (const [fx, fy, a] of [[30, -22, -0.6 + paddle * 0.5], [30, 22, 0.6 - paddle * 0.5], [-34, -16, -2.4 - paddle * 0.3], [-34, 16, 2.4 + paddle * 0.3]]) {
    g.save();
    g.translate(fx, fy);
    g.rotate(a);
    g.beginPath();
    g.ellipse(18, 0, 26, 9, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  // head
  g.beginPath();
  g.ellipse(62, -2, 20, 14, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#0b1630';
  g.beginPath();
  g.arc(72, -6, 3.2, 0, TAU);
  g.fill();
  // shell
  const sg = g.createRadialGradient(-6, -10, 4, 0, 0, 56);
  sg.addColorStop(0, '#9c7b4f');
  sg.addColorStop(1, '#5a4326');
  g.fillStyle = sg;
  g.beginPath();
  g.ellipse(0, 0, 52, 36, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(40,28,12,0.55)';
  g.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    g.beginPath();
    g.moveTo(Math.cos(a) * 16, Math.sin(a) * 12);
    g.lineTo(Math.cos(a) * 48, Math.sin(a) * 33);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(0, 0, 18, 13, 0, 0, TAU);
  g.stroke();
  g.restore();
}

function drawCrab(g, x, y, s, t, walking, snap) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const step = walking ? Math.sin(t * 16) : 0;
  g.strokeStyle = '#c4452f';
  g.lineWidth = 4;
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const k = (i % 2 ? step : -step) * 4;
      g.beginPath();
      g.moveTo(side * 14, -6 + i * 4);
      g.lineTo(side * (28 + i * 3), -14 + i * 4 + k);
      g.lineTo(side * (36 + i * 4), 6 + i * 2);
      g.stroke();
    }
  }
  g.fillStyle = '#e2553b';
  g.beginPath();
  g.ellipse(0, -10, 24, 16, 0, 0, TAU);
  g.fill();
  // claws
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 26, -28);
    g.fillStyle = '#e2553b';
    g.beginPath();
    g.ellipse(0, 0, 10, 8, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#ff7a5a';
    g.beginPath();
    g.moveTo(0, -2);
    g.lineTo(side * 12, -10 - snap * 6);
    g.lineTo(side * 4, -4);
    g.closePath();
    g.fill();
    g.restore();
  }
  // eyes on stalks
  g.strokeStyle = '#c4452f';
  g.lineWidth = 3;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 6, -22);
    g.lineTo(side * 8, -34);
    g.stroke();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(side * 8, -36, 4.5, 0, TAU);
    g.fill();
    g.fillStyle = '#0b1630';
    g.beginPath();
    g.arc(side * 8, -36, 2.4, 0, TAU);
    g.fill();
  }
  g.restore();
}

function drawJelly(g, j, t, u, glow) {
  const s = j.s * u;
  const pulse = 1 + Math.sin(t * 2 + j.ph) * 0.12;
  g.save();
  g.translate(j.x, j.y);
  g.globalAlpha = j.a;
  if (glow > 0) {
    const gl = g.createRadialGradient(0, 0, 0, 0, 0, s * 3);
    gl.addColorStop(0, `rgba(200,120,255,${0.35 * glow})`);
    gl.addColorStop(1, 'rgba(200,120,255,0)');
    g.fillStyle = gl;
    g.fillRect(-s * 3, -s * 3, s * 6, s * 6);
  }
  g.strokeStyle = `rgba(230,190,255,${0.55 + glow * 0.3})`;
  g.lineWidth = 2 * u;
  for (let i = 0; i < 6; i++) {
    const tx = (i - 2.5) * s * 0.28;
    g.beginPath();
    g.moveTo(tx, 0);
    for (let k = 1; k <= 6; k++) g.lineTo(tx + Math.sin(t * 2 + k * 0.8 + i) * s * 0.14, k * s * 0.32);
    g.stroke();
  }
  const bell = g.createRadialGradient(0, -s * 0.3, s * 0.1, 0, 0, s);
  bell.addColorStop(0, 'rgba(255,230,255,0.9)');
  bell.addColorStop(1, 'rgba(190,120,255,0.45)');
  g.fillStyle = bell;
  g.beginPath();
  g.ellipse(0, 0, s * 0.95 * pulse, s * 0.7 / pulse, 0, Math.PI, 0);
  g.quadraticCurveTo(0, s * 0.2, -s * 0.95 * pulse, 0);
  g.fill();
  g.restore();
}

// ---------- the world ----------

export function createAquariumDesk() {
  const view = createView();
  let cache = null;
  let caustic = null;
  let fish = [];
  let minnows = null;
  const bubbles = [];
  const motes = [];
  const flakes = [];
  const ripples = [];
  const jellies = [];
  let crab = null;
  let turtle = null;
  let turtleAt = 40;
  let flash = 0;
  let flashTimer = 6;
  let chestOpen = 0;
  let chestTimer = 12;

  function setup(L) {
    const { W, H, u } = L;
    const far = paintFar(L);
    const sand = paintSand(L);
    cache = { W, H, dpr: L.dpr, far, sand: sand.c, dune: sand.dune, reef: paintReef(L) };
    caustic = document.createElement('canvas');
    caustic.width = Math.ceil(W / 10);
    caustic.height = Math.ceil(H / 10);
    fish = Array.from({ length: Math.max(5, Math.round(W / 300)) }, (_, i) => ({
      sp: SPECIES[i % SPECIES.length],
      s: between(0.9, 1.5),
      x: between(0, W),
      y: between(H * 0.22, H * 0.7),
      base: 0,
      vx: between(40, 90) * u * (R() < 0.5 ? -1 : 1),
      flip: 1,
      ph: R() * TAU,
      wag: between(5, 9),
    }));
    fish.forEach((f) => {
      f.base = f.y;
      f.flip = Math.sign(f.vx);
    });
    minnows = { cx: W * 0.5, cy: H * 0.35, dir: 1, members: Array.from({ length: 16 }, () => ({ dx: between(-90, 90) * u, dy: between(-40, 40) * u, ph: R() * TAU })) };
    motes.length = 0;
    for (let i = 0; i < 90; i++) motes.push({ x: R() * W, y: R() * H, r: between(0.8, 2.2) * u, v: between(3, 10) * u, ph: R() * TAU });
    jellies.length = 0;
    for (let i = 0; i < 3; i++) jellies.push({ x: between(W * 0.3, W * 0.9), y: between(H * 0.25, H * 0.55), s: between(26, 42), ph: R() * TAU, a: 0, vx: between(-8, 8) * u });
    crab = { x: W * 0.8, y: 0, dir: -1, walk: 0, rest: 4, snap: 0 };
  }

  return {
    id: 'aquarium',
    indoors: false,
    layout(W, H, dpr = 1) {
      const u = Math.min(H / 1080, W / 1500);
      const surfaceY = H * 0.085;
      const sandTop = H * 0.8;
      const ground = H * 0.885;
      const pipeX = W * 0.055;
      const rockX = W * 0.47;
      const clamX = W * 0.64;
      const board = { x: W - 400 * u, y: surfaceY + 60 * u, w: 340 * u };
      return {
        u, W, H, dpr, surfaceY, sandTop, ground, pipeX, rockX, clamX, board,
        gardenX: W * 0.17, gardenW: W * 0.15,
        chestX: W * 0.77,
        scale: 0.62 * u,
        spots: {
          hatch: { x: pipeX + 150 * u, y: ground },
          garden: { x: W * 0.245, y: ground },
          rock: { x: rockX, y: ground - 128 * u },
          bed: { x: clamX, y: ground - 34 * u },
          middle: { x: W * 0.37, y: ground },
          board: { x: board.x + board.w / 2, y: ground },
          rug: { x: W * 0.37, y: ground },
        },
      };
    },

    back(g, env, L) {
      const { t, dt } = env;
      const { W, H, u } = L;
      if (!cache || cache.W !== W || cache.H !== H || cache.dpr !== L.dpr) setup(L);
      const o = outside(env);
      L.o = o;
      const stormy = o.kind === 'storm' ? 1 : 0;
      const grey = clamp(o.cover * 0.35 + stormy * 0.4 + (o.kind === 'fog' ? 0.3 : 0), 0, 0.7);

      // ---- water ----
      let top = mix(mix(DAY_TOP, STORM_TOP, grey), NIGHT_TOP, o.dark);
      top = mix(top, DUSK, o.dusk * 0.35 * (1 - o.dark));
      const bot = mix(DAY_BOT, NIGHT_BOT, o.dark);
      const water = g.createLinearGradient(0, L.surfaceY, 0, H);
      water.addColorStop(0, rgb(top));
      water.addColorStop(0.65, rgb(mix(top, bot, 0.7)));
      water.addColorStop(1, rgb(bot));
      g.fillStyle = water;
      g.fillRect(0, 0, W, H);

      // ---- the sky above the surface ----
      g.save();
      g.beginPath();
      g.rect(0, 0, W, L.surfaceY + 6 * u);
      g.clip();
      g.filter = `blur(${Math.round(2 * u)}px)`; // seen through the water's surface
      view.draw(g, env, 0, -L.surfaceY * 1.6, W, L.surfaceY * 2.6 + W * 0.02, 230);
      g.filter = 'none';
      g.restore();

      // ---- light rays (by day, fewer when it's grey) ----
      const rayA = (1 - o.dark) * (1 - grey) * 0.14;
      if (rayA > 0.01) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) {
          const x = ((i * 0.13 + 0.05) * W + Math.sin(t * 0.13 + i) * 40 * u) % W;
          const w = (60 + (i % 3) * 50) * u;
          const a = rayA * (0.6 + 0.4 * Math.sin(t * 0.4 + i * 1.7));
          const rg = g.createLinearGradient(0, L.surfaceY, 0, H * 0.9);
          rg.addColorStop(0, `rgba(220,245,255,${a})`);
          rg.addColorStop(1, 'rgba(220,245,255,0)');
          g.fillStyle = rg;
          g.beginPath();
          g.moveTo(x, L.surfaceY);
          g.lineTo(x + w, L.surfaceY);
          g.lineTo(x + w - 260 * u, H * 0.9);
          g.lineTo(x - 380 * u, H * 0.9);
          g.closePath();
          g.fill();
        }
        g.restore();
      }

      // ---- far kelp in the haze, then the distant reef ----
      for (let i = 0; i < 16; i++) {
        const x = ((i * 0.0637 + 0.03) % 1) * W + Math.sin(i * 7) * 30 * u;
        const h = (300 + ((i * 53) % 200)) * u;
        kelp(g, x, H * 0.74, h, t * 0.7, i, u * 0.7, '#2a6f86', 0.55);
      }
      g.drawImage(cache.far, 0, 0, W, H);
      // ---- a few tall kelp nearer ----
      for (let i = 0; i < 7; i++) {
        const x = ((i * 0.149 + 0.09) % 1) * W;
        const h = (380 + ((i * 71) % 220)) * u;
        kelp(g, x, L.sandTop + 10 * u, h, t, i, u, ['#2f8a5a', '#3a9c63', '#4aa86a'][i % 3], 0.9);
      }

      // ---- sand and caustics ----
      g.drawImage(cache.sand, 0, 0, W, H);
      const causticA = (1 - o.dark * 0.9) * (1 - grey * 0.8);
      if (causticA > 0.03) {
        const cg = caustic.getContext('2d');
        const cw = caustic.width;
        const ch = caustic.height;
        cg.clearRect(0, 0, cw, ch);
        cg.globalCompositeOperation = 'lighter';
        cg.strokeStyle = 'rgba(255,255,240,0.22)';
        cg.lineWidth = 1.2;
        for (let k = 0; k < 3; k++) {
          for (let j = 0; j < 9; j++) {
            cg.beginPath();
            for (let x = 0; x <= cw; x += 2) {
              const y = (j / 9) * ch + Math.sin(x * 0.18 + t * (0.7 + k * 0.3) + j * 1.3 + k) * 3 + Math.sin(x * 0.07 - t * 0.5 + k * 2) * 4;
              if (x === 0) cg.moveTo(x, y);
              else cg.lineTo(x, y);
            }
            cg.stroke();
          }
        }
        g.save();
        g.globalAlpha = causticA;
        g.globalCompositeOperation = 'lighter';
        g.beginPath();
        g.rect(0, L.sandTop - 30 * u, W, H);
        g.clip();
        g.drawImage(caustic, 0, 0, W, H);
        g.restore();
      }

      g.drawImage(cache.reef, 0, 0, W, H);

      // ---- the pipe Drip travels through ----
      pipe(g, L, t);

      // ---- garden (grows as he waters it) ----
      const grow = env.home ? env.home.garden : 0.4;
      for (let i = 0; i < 11; i++) {
        const x = L.gardenX + (i / 10) * L.gardenW + Math.sin(i * 3.1) * 12 * u;
        const kind = i % 4;
        const h = (80 + ((i * 37) % 60)) * u * (0.55 + grow * 0.85);
        if (kind === 0) kelp(g, x, L.ground + 18 * u, h * 1.4, t, i + 40, u, '#45b36b', 1);
        else if (kind === 1) anemone(g, x, L.ground + 20 * u, 26 * u * (0.7 + grow * 0.5), t, i, '#ff7aa2');
        else if (kind === 2) seaGrass(g, x, L.ground + 22 * u, h, t, i, u);
        else anemone(g, x, L.ground + 22 * u, 22 * u * (0.7 + grow * 0.5), t, i, '#ffb347');
      }
      if (grow > 0.6) {
        for (let i = 0; i < 4; i++) flower(g, L.gardenX + (i + 0.5) * (L.gardenW / 4), L.ground - (40 + (i % 2) * 20) * u, 12 * u, t, i);
      }

      // ---- reading rock, clamshell bed, treasure chest ----
      rock(g, L.rockX, L.ground + 14 * u, 150 * u);
      clam(g, L.clamX, L.ground + 10 * u, 1.25 * u, t);
      chestTimer -= dt;
      if (chestTimer <= 0) {
        chestTimer = between(14, 30);
        chestOpen = 1;
      }
      chestOpen = Math.max(0, chestOpen - dt / 5);
      const lid = Math.sin(Math.min(1, chestOpen * 1.2) * Math.PI) * 0.9;
      chest(g, L.chestX, L.ground + 12 * u, 1.1 * u, lid, t);
      if (lid > 0.3 && R() < 0.4) bubbles.push({ x: L.chestX + between(-20, 20) * u, y: L.ground - 30 * u, r: between(3, 8) * u, v: between(60, 110) * u, ph: R() * TAU });

      // ---- crab ----
      crab.y = L.ground + 26 * u;
      if (crab.rest > 0) {
        crab.rest -= dt;
        crab.walk = 0;
        crab.snap = Math.max(0, Math.sin(t * 5)) * (crab.rest % 3 < 1 ? 1 : 0);
        if (crab.rest <= 0) crab.dir = crab.x > W * 0.85 ? -1 : crab.x < W * 0.55 ? 1 : R() < 0.5 ? -1 : 1;
      } else {
        crab.walk = 1;
        crab.x += crab.dir * 55 * u * dt;
        if (R() < dt * 0.3 || crab.x < W * 0.5 || crab.x > W * 0.97) crab.rest = between(3, 9);
      }
      drawCrab(g, crab.x, crab.y, 0.9 * u, t, crab.walk, crab.snap);

      // ---- fish ----
      for (const f of fish) {
        f.x += f.vx * dt;
        f.y = f.base + Math.sin(t * 0.6 + f.ph) * 26 * u;
        const want = Math.sign(f.vx);
        f.flip += (want - f.flip) * Math.min(1, dt * 5);
        const margin = 120 * u;
        if ((f.x > W + margin && f.vx > 0) || (f.x < -margin && f.vx < 0)) {
          f.vx = -f.vx;
          f.base = between(H * 0.2, H * 0.7);
        }
        drawFish(g, f, t, u);
      }

      // ---- the minnow school ----
      const m = minnows;
      m.cx += m.dir * 70 * u * dt;
      m.cy = H * 0.34 + Math.sin(t * 0.25) * H * 0.1;
      if (m.cx > W * 0.92) m.dir = -1;
      if (m.cx < W * 0.08) m.dir = 1;
      for (const k of m.members) {
        const x = m.cx + k.dx + Math.sin(t * 1.1 + k.ph) * 14 * u;
        const y = m.cy + k.dy + Math.cos(t * 1.4 + k.ph) * 10 * u;
        drawMinnow(g, x, y, m.dir, 11 * u, t, k.ph);
      }

      // ---- a turtle drifts by now and then ----
      turtleAt -= dt;
      if (!turtle && turtleAt <= 0) {
        const dir = R() < 0.5 ? 1 : -1;
        turtle = { x: dir > 0 ? -200 * u : W + 200 * u, y: between(H * 0.25, H * 0.5), dir };
      }
      if (turtle) {
        turtle.x += turtle.dir * 45 * u * dt;
        drawTurtle(g, turtle.x, turtle.y + Math.sin(t * 0.7) * 16 * u, 1.3 * u, turtle.dir, t);
        if (turtle.x < -260 * u || turtle.x > W + 260 * u) {
          turtle = null;
          turtleAt = between(120, 260);
        }
      }

      // ---- bubbles and specks ----
      if (R() < dt * 3) bubbles.push({ x: L.pipeX + between(-8, 8) * u, y: L.sandTop - 10 * u, r: between(2, 6) * u, v: between(50, 90) * u, ph: R() * TAU });
      if (R() < dt * 1.2) bubbles.push({ x: R() * W, y: H * 0.92, r: between(2, 5) * u, v: between(40, 80) * u, ph: R() * TAU });
      g.strokeStyle = 'rgba(220,245,255,0.7)';
      g.lineWidth = 1.5 * u;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.ph += dt * 3;
        b.r += dt * 0.6 * u;
        if (b.y < L.surfaceY + 4 * u) {
          ripples.push({ x: b.x, r: 2 * u, a: 0.6 });
          bubbles.splice(i, 1);
          continue;
        }
        const bx = b.x + Math.sin(b.ph) * 3 * u;
        g.beginPath();
        g.arc(bx, b.y, b.r, 0, TAU);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.6)';
        g.beginPath();
        g.arc(bx - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, TAU);
        g.fill();
      }
      if (bubbles.length > 220) bubbles.splice(0, bubbles.length - 220);
      g.fillStyle = 'rgba(230,245,255,0.35)';
      for (const p of motes) {
        p.y += p.v * dt * 0.3;
        p.x += Math.sin(t * 0.3 + p.ph) * 4 * u * dt;
        if (p.y > H) {
          p.y = L.surfaceY;
          p.x = R() * W;
        }
        g.fillRect(p.x, p.y, p.r, p.r);
      }

      // ---- weather in the water ----
      const raining = o.kind === 'rain' || o.kind === 'storm';
      if (raining) {
        const n = dt * (30 + o.intensity * 90) * (W / 1920);
        for (let i = 0; i < n; i++) ripples.push({ x: R() * W, r: 1 * u, a: 0.7 });
      }
      if (o.kind === 'snow' && R() < dt * (8 + o.intensity * 20)) flakes.push({ x: R() * W, y: L.surfaceY, r: between(2, 4.5) * u, v: between(14, 30) * u, ph: R() * TAU });
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.v * dt;
        f.ph += dt;
        if (f.y > L.ground + 20 * u) {
          flakes.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - smoothstep(L.ground - 60 * u, L.ground + 20 * u, f.y);
        g.beginPath();
        g.arc(f.x + Math.sin(f.ph) * 10 * u, f.y, f.r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      if (flakes.length > 400) flakes.splice(0, flakes.length - 400);

      // ---- the surface ----
      surface(g, L, t, o, u);
      g.strokeStyle = 'rgba(230,250,255,0.6)';
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += dt * 40 * u;
        r.a -= dt * 0.9;
        if (r.a <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        g.globalAlpha = r.a;
        g.lineWidth = 1.5 * u;
        g.beginPath();
        g.ellipse(r.x, L.surfaceY + 4 * u, r.r, r.r * 0.22, 0, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (ripples.length > 300) ripples.splice(0, ripples.length - 300);

      // ---- lightning ----
      if (stormy) {
        flashTimer -= dt;
        if (flashTimer <= 0) {
          flash = 1;
          flashTimer = between(5, 16);
        }
      }
      L.flash = flash;
      flash = Math.max(0, flash - dt * 3);

      // ---- jellyfish come out at night ----
      const nightA = smoothstep(0.3, 0.8, o.dark);
      for (const j of jellies) {
        j.a += ((nightA > 0 ? 1 : 0) * nightA - j.a) * Math.min(1, dt * 0.5);
        j.y += Math.sin(t * 0.4 + j.ph) * 6 * u * dt;
        j.x += j.vx * dt;
        if (j.x < W * 0.25 || j.x > W * 0.95) j.vx = -j.vx;
      }
    },

    /** Over Drip: night, glowing things and lightning. */
    front(g, env, L) {
      const { t } = env;
      const { W, H, u, o } = L;
      if (o.dark > 0.02) {
        g.fillStyle = `rgba(2,8,34,${0.42 * o.dark})`;
        g.fillRect(0, 0, W, H);
        // moonlight shimmer at the top
        const mg = g.createLinearGradient(0, L.surfaceY, 0, H * 0.5);
        mg.addColorStop(0, `rgba(170,200,255,${0.12 * o.dark})`);
        mg.addColorStop(1, 'rgba(170,200,255,0)');
        g.fillStyle = mg;
        g.fillRect(0, L.surfaceY, W, H * 0.5);
        // the garden glows
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 18; i++) {
          const x = L.gardenX + ((i * 0.618) % 1) * L.gardenW;
          const y = L.ground - ((i * 47) % 120) * u - 10 * u;
          const a = o.dark * (0.35 + 0.35 * Math.sin(t * 1.5 + i));
          const gl = g.createRadialGradient(x, y, 0, x, y, 14 * u);
          gl.addColorStop(0, `rgba(120,255,220,${a})`);
          gl.addColorStop(1, 'rgba(120,255,220,0)');
          g.fillStyle = gl;
          g.fillRect(x - 14 * u, y - 14 * u, 28 * u, 28 * u);
        }
        // pearl glow
        const px = L.clamX;
        const py = L.ground - 18 * u;
        const pg = g.createRadialGradient(px, py, 0, px, py, 60 * u);
        pg.addColorStop(0, `rgba(255,240,255,${0.4 * o.dark})`);
        pg.addColorStop(1, 'rgba(255,240,255,0)');
        g.fillStyle = pg;
        g.fillRect(px - 60 * u, py - 60 * u, 120 * u, 120 * u);
        g.restore();
      }
      for (const j of jellies) if (j.a > 0.02) drawJelly(g, j, t, u, o.dark);
      if (L.flash > 0.02) {
        g.fillStyle = `rgba(235,240,255,${L.flash * 0.35})`;
        g.fillRect(0, 0, W, H);
      }
    },

    boardStyle: { bg: '#2c3a4a', frame: '#7a5a3a', ink: '#f4f7fb', sub: '#b9c9da', empty: 'rgba(255,255,255,0.18)', rule: 'rgba(255,255,255,0.18)' },
  };
}

// ---------- scenery pieces ----------

function kelp(g, x, base, h, t, i, u, color, alpha) {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineCap = 'round';
  const seg = 10;
  const pts = [];
  for (let k = 0; k <= seg; k++) {
    const p = k / seg;
    pts.push([x + Math.sin(t * 0.8 + i + p * 3) * 22 * u * p + Math.sin(t * 0.3 + i) * 10 * u * p, base - h * p]);
  }
  g.lineWidth = 9 * u;
  g.beginPath();
  pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.stroke();
  // leaves
  g.fillStyle = color;
  for (let k = 2; k < seg; k += 1) {
    const [px, py] = pts[k];
    const side = k % 2 ? 1 : -1;
    g.save();
    g.translate(px, py);
    g.rotate(side * (0.9 + Math.sin(t + k + i) * 0.2));
    g.beginPath();
    g.ellipse(0, -16 * u, 7 * u, 18 * u, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  // float bulbs
  g.fillStyle = '#c9b24a';
  const [tx, ty] = pts[seg];
  g.beginPath();
  g.arc(tx, ty, 6 * u, 0, TAU);
  g.fill();
  g.restore();
}

function seaGrass(g, x, base, h, t, i, u) {
  g.save();
  g.strokeStyle = '#5cc27a';
  g.lineCap = 'round';
  g.lineWidth = 5 * u;
  for (let k = 0; k < 5; k++) {
    const bx = x + (k - 2) * 7 * u;
    const hh = h * (0.7 + (k % 3) * 0.15);
    g.beginPath();
    g.moveTo(bx, base);
    g.quadraticCurveTo(bx + Math.sin(t + k + i) * 14 * u, base - hh * 0.5, bx + Math.sin(t * 1.2 + k + i) * 24 * u, base - hh);
    g.stroke();
  }
  g.restore();
}

function anemone(g, x, base, s, t, i, color) {
  g.save();
  g.translate(x, base);
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = s * 0.18;
  for (let k = 0; k < 11; k++) {
    const a = -Math.PI / 2 + (k / 10 - 0.5) * 2.4;
    const len = s * 1.6;
    const wob = Math.sin(t * 2 + k + i) * 0.18;
    g.beginPath();
    g.moveTo(0, -s * 0.5);
    g.quadraticCurveTo(Math.cos(a + wob) * len * 0.6, -s * 0.5 + Math.sin(a + wob) * len * 0.6, Math.cos(a - wob) * len, -s * 0.5 + Math.sin(a - wob) * len);
    g.stroke();
    g.beginPath();
    g.arc(Math.cos(a - wob) * len, -s * 0.5 + Math.sin(a - wob) * len, s * 0.13, 0, TAU);
    g.fillStyle = '#fff0f5';
    g.fill();
  }
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(0, -s * 0.25, s * 0.55, s * 0.45, 0, 0, TAU);
  g.fill();
  g.restore();
}

function flower(g, x, y, s, t, i) {
  g.save();
  g.translate(x, y + Math.sin(t + i) * 3);
  g.fillStyle = ['#ffd166', '#ff9fd0', '#9fe7ff', '#c9a2ff'][i % 4];
  for (let k = 0; k < 6; k++) {
    g.rotate(TAU / 6);
    g.beginPath();
    g.ellipse(0, -s * 0.7, s * 0.38, s * 0.6, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fff6d6';
  g.beginPath();
  g.arc(0, 0, s * 0.35, 0, TAU);
  g.fill();
  g.restore();
}

function rock(g, x, base, s) {
  g.save();
  g.fillStyle = 'rgba(20,30,40,0.3)';
  g.beginPath();
  g.ellipse(x, base, s * 1.15, s * 0.16, 0, 0, TAU);
  g.fill();
  const rg = g.createRadialGradient(x - s * 0.35, base - s * 0.75, s * 0.1, x, base - s * 0.35, s * 1.2);
  rg.addColorStop(0, '#b9c3cc');
  rg.addColorStop(0.5, '#7c8a97');
  rg.addColorStop(1, '#3f4b57');
  g.fillStyle = rg;
  g.beginPath();
  g.moveTo(x - s * 1.05, base);
  g.bezierCurveTo(x - s * 1.1, base - s * 0.55, x - s * 0.7, base - s * 0.95, x - s * 0.1, base - s * 0.92);
  g.bezierCurveTo(x + s * 0.55, base - s * 0.95, x + s * 1.1, base - s * 0.6, x + s * 1.05, base);
  g.closePath();
  g.fill();
  // moss and spots
  g.fillStyle = 'rgba(90,170,90,0.75)';
  g.beginPath();
  g.ellipse(x - s * 0.15, base - s * 0.88, s * 0.5, s * 0.1, -0.05, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(x - s * 0.6 + i * s * 0.25, base - s * (0.3 + (i % 3) * 0.15), s * 0.05, 0, TAU);
    g.fill();
  }
  g.restore();
}

function clam(g, x, base, s, t) {
  g.save();
  g.translate(x, base);
  g.scale(s, s);
  g.fillStyle = 'rgba(20,30,40,0.3)';
  g.beginPath();
  g.ellipse(0, 4, 130, 16, 0, 0, TAU);
  g.fill();
  const scallop = (open, ys) => {
    const sg = g.createLinearGradient(0, -110, 0, 0);
    sg.addColorStop(0, '#ffd9e6');
    sg.addColorStop(1, '#e88fb0');
    g.fillStyle = sg;
    g.beginPath();
    g.moveTo(-120, 0);
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      g.quadraticCurveTo(Math.cos(a - 0.2) * 130, Math.sin(a - 0.2) * 100 * ys - open, Math.cos(a) * 120, Math.sin(a) * 92 * ys - open);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(170,70,110,0.45)';
    g.lineWidth = 4;
    for (let i = 1; i < 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      g.beginPath();
      g.moveTo(0, -open);
      g.lineTo(Math.cos(a) * 112, Math.sin(a) * 86 * ys - open);
      g.stroke();
    }
  };
  // lid, tipped back
  g.save();
  g.translate(0, -12);
  g.rotate(-0.12 + Math.sin(t * 0.5) * 0.02);
  scallop(40, 1.05);
  g.restore();
  // base with a pillow and a pearl
  g.fillStyle = '#e07ea3';
  g.beginPath();
  g.ellipse(0, -6, 122, 26, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = '#c9e7ff';
  g.beginPath();
  g.ellipse(-62, -22, 34, 15, -0.1, 0, TAU);
  g.fill();
  const pg = g.createRadialGradient(-6, -34, 2, 0, -28, 18);
  pg.addColorStop(0, '#ffffff');
  pg.addColorStop(1, '#d8cfe8');
  g.fillStyle = pg;
  g.beginPath();
  g.arc(70, -26, 15, 0, TAU);
  g.fill();
  g.restore();
}

function chest(g, x, base, s, lid, t) {
  g.save();
  g.translate(x, base);
  g.scale(s, s);
  g.rotate(-0.08);
  g.fillStyle = 'rgba(20,30,40,0.3)';
  g.beginPath();
  g.ellipse(0, 4, 80, 12, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#7a4a28';
  g.fillRect(-70, -70, 140, 72);
  g.fillStyle = '#c9a24a';
  g.fillRect(-70, -70, 140, 10);
  g.fillRect(-12, -62, 24, 30);
  g.fillRect(-58, -70, 10, 72);
  g.fillRect(48, -70, 10, 72);
  if (lid > 0.05) {
    const glow = g.createRadialGradient(0, -72, 0, 0, -72, 70);
    glow.addColorStop(0, `rgba(255,220,120,${0.7 * lid})`);
    glow.addColorStop(1, 'rgba(255,220,120,0)');
    g.fillStyle = glow;
    g.fillRect(-70, -140, 140, 80);
    g.fillStyle = '#ffd23f';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(-40 + i * 20, -72, 9, 0, TAU);
      g.fill();
    }
  }
  g.save();
  g.translate(-70, -70);
  g.rotate(-lid * 0.9);
  g.fillStyle = '#8a5530';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(140, 0);
  g.quadraticCurveTo(140, -46, 70, -50);
  g.quadraticCurveTo(0, -46, 0, 0);
  g.fill();
  g.fillStyle = '#c9a24a';
  g.fillRect(12, -44, 10, 44);
  g.fillRect(118, -44, 10, 44);
  g.restore();
  g.restore();
}

function pipe(g, L, t) {
  const { u, H } = L;
  const x = L.pipeX;
  const y = H * 0.5;
  const w = 54 * u;
  g.save();
  const pg = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  pg.addColorStop(0, '#7a4a2a');
  pg.addColorStop(0.4, '#e3a070');
  pg.addColorStop(1, '#8a5530');
  // down into the sand
  g.fillStyle = pg;
  g.fillRect(x - w / 2, y, w, L.sandTop - y + 10 * u);
  // in from the left wall
  const hg = g.createLinearGradient(0, y - w / 2, 0, y + w / 2);
  hg.addColorStop(0, '#7a4a2a');
  hg.addColorStop(0.4, '#e3a070');
  hg.addColorStop(1, '#8a5530');
  g.fillStyle = hg;
  g.fillRect(0, y - w / 2, x, w);
  // elbow
  g.fillStyle = '#c98658';
  g.beginPath();
  g.arc(x, y, w / 2, 0, TAU);
  g.fill();
  // collars and rivets
  g.fillStyle = '#b8743f';
  for (const cy of [y + 80 * u, L.sandTop - 30 * u]) g.fillRect(x - w / 2 - 6 * u, cy, w + 12 * u, 16 * u);
  g.fillRect(x * 0.45, y - w / 2 - 6 * u, 16 * u, w + 12 * u);
  g.fillStyle = '#ffd0a0';
  for (const cy of [y + 88 * u, L.sandTop - 22 * u]) {
    for (const cx of [x - w * 0.35, x, x + w * 0.35]) {
      g.beginPath();
      g.arc(cx, cy, 2.6 * u, 0, TAU);
      g.fill();
    }
  }
  // a little sign
  g.fillStyle = '#f4ead2';
  g.fillRect(x + w / 2 + 12 * u, y + 120 * u, 120 * u, 44 * u);
  g.fillStyle = '#7a4a2a';
  g.font = `900 ${22 * u}px Nunito, sans-serif`;
  g.textAlign = 'center';
  g.fillText('to cooler', x + w / 2 + 72 * u, y + 150 * u);
  g.fillRect(x + w / 2 + 2 * u, y + 138 * u, 10 * u, 4 * u);
  g.restore();
  void t;
}

function surface(g, L, t, o, u) {
  const { W } = L;
  const y0 = L.surfaceY;
  const chop = 1 + (o.kind === 'storm' ? 2 : o.kind === 'rain' ? 0.8 : 0);
  const wave = (x) => y0 + Math.sin(x * 0.012 + t * 1.6) * 3 * u * chop + Math.sin(x * 0.031 - t * 2.3) * 1.6 * u * chop;
  // underside of the surface: a bright band
  const band = g.createLinearGradient(0, y0 - 6 * u, 0, y0 + 46 * u);
  band.addColorStop(0, `rgba(210,245,255,${0.55 - o.dark * 0.3})`);
  band.addColorStop(1, 'rgba(210,245,255,0)');
  g.fillStyle = band;
  g.beginPath();
  g.moveTo(0, y0 + 46 * u);
  for (let x = 0; x <= W + 10; x += 10 * u) g.lineTo(x, wave(x));
  g.lineTo(W, y0 + 46 * u);
  g.closePath();
  g.fill();
  g.strokeStyle = `rgba(255,255,255,${0.75 - o.dark * 0.35})`;
  g.lineWidth = 2.5 * u;
  g.beginPath();
  for (let x = 0; x <= W + 10; x += 10 * u) {
    if (x === 0) g.moveTo(x, wave(x));
    else g.lineTo(x, wave(x));
  }
  g.stroke();
  // glints
  g.fillStyle = `rgba(255,255,255,${0.5 * (1 - o.dark)})`;
  for (let i = 0; i < 30; i++) {
    const x = ((i * 0.0331 * W + t * 30 * u * (i % 2 ? 1 : -0.6)) % (W + 40)) - 20;
    const a = Math.max(0, Math.sin(t * 2 + i * 1.3));
    if (a < 0.4) continue;
    g.fillRect(x, wave(x) + 6 * u, 14 * u * a, 2 * u);
  }
}
