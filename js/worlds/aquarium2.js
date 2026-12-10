// The water world v2 (mockup stage): Drip's home behind your icons.
//
// Art direction: calm and deep, like a scene from a game. Three planes with fog between
// them (a far reef in haze, a hero reef with an arch, a clean sand floor), soft
// foreground seagrass framing the edges, god rays and caustics, and a colour grade that
// follows the real time of day and weather. A glass tube brings coolant down from the
// surface (from the cooler) to a brass nozzle; Drip travels through it.
//
// The world reacts to Drip (fish dart off then come back, grass and kelp bend as he
// passes, landings puff up sand, the anemone pulls in, the crab hides) and gives him
// things to react to (a fish to watch, the turtle to wave at, lightning to flinch at).
//
// Two looks for now: 'lagoon' (sunlit turquoise, coral arch) and 'kelp' (a green-gold
// kelp forest with tall swaying stalks).

import { TAU, clamp, hex, mix, rgb, rng, smoothstep } from '../util.js';
import { createView, outside } from './common.js';

const THEMES = {
  lagoon: {
    dayTop: hex('#3fb4e0'), dayMid: hex('#1f86b8'), dayDeep: hex('#0d4f7e'),
    nightTop: hex('#11315e'), nightDeep: hex('#030d22'), stormTop: hex('#4f7a90'),
    dusk: hex('#ffa27a'), fog: hex('#5cc3e6'), far: ['rgba(70,150,190,0.35)', 'rgba(55,130,175,0.38)', 'rgba(45,120,165,0.45)'],
    sandLight: '#f3e1b8', sand: '#e2c592', sandDeep: '#b9955e',
    rockLight: '#b3c6d3', rock: ['#93a5b4', '#5f7383', '#34485a'],
    coral: ['#ff8fa3', '#ffb38a', '#c9a2ff', '#6fd6c7', '#ffd27a'],
    grass: '#56c27a', fgGrass: '#1f6b5a', moss: 'rgba(96,170,110,0.75)', kelp: false,
  },
  kelp: {
    dayTop: hex('#6cc4b4'), dayMid: hex('#2a8a86'), dayDeep: hex('#0c4048'),
    nightTop: hex('#0f3340'), nightDeep: hex('#02121a'), stormTop: hex('#557a7a'),
    dusk: hex('#ffb070'), fog: hex('#79cbb5'), far: ['rgba(60,140,120,0.35)', 'rgba(50,120,105,0.4)', 'rgba(40,105,95,0.48)'],
    sandLight: '#e6dcb8', sand: '#c9b98c', sandDeep: '#8f7f57',
    rockLight: '#a9b8a4', rock: ['#7f8f80', '#56665a', '#2f3d36'],
    coral: ['#f0907e', '#f2c26a', '#a8cf72', '#7fd0b8', '#e2a6c8'],
    grass: '#7cbf5a', fgGrass: '#2c5a2a', moss: 'rgba(140,170,80,0.75)', kelp: true,
  },
};
let C = THEMES.lagoon;

const R = rng(11);
const between = (a, b) => a + R() * (b - a);

function makeLayer(W, H, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * dpr));
  c.height = Math.max(1, Math.round(H * dpr));
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, g };
}

function mixCss(a, b, t) {
  return rgb(mix(hex(a), hex(b), t));
}

// ---------- the tube's path ----------

function tubePath(L) {
  const { H, u } = L;
  const x0 = L.tubeX;
  const pts = [];
  for (let y = -40 * u; y < H * 0.3; y += 10 * u) pts.push([x0, y]);
  const p0 = [x0, H * 0.3];
  const p1 = [x0, H * 0.48];
  const p2 = [L.nozzleX, L.nozzleTop - 130 * u];
  const p3 = [L.nozzleX, L.nozzleTop];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const a = (1 - t) ** 3;
    const b = 3 * (1 - t) ** 2 * t;
    const c = 3 * (1 - t) * t * t;
    const d = t ** 3;
    pts.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  const at = (s) => {
    const d = clamp(s) * len;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, a: Math.atan2(by - ay, bx - ax) };
  };
  return { pts, len, at };
}

function strokePath(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

// ---------- still layers ----------

function paintFar(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  g.filter = `blur(${(6 * u).toFixed(1)}px)`;
  const r = rng(4);
  const ridge = (base, amp, col, seed) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(-20, H);
    for (let x = -20; x <= W + 40; x += 30 * u) {
      const y = base - amp * (0.5 + 0.5 * Math.sin(x * 0.0018 + seed)) - amp * 0.4 * Math.sin(x * 0.0051 + seed * 3);
      g.lineTo(x, y);
    }
    g.lineTo(W + 40, H);
    g.closePath();
    g.fill();
  };
  ridge(H * 0.7, 110 * u, C.far[0], 1);
  if (C.kelp) {
    // a forest of kelp fading into the haze
    for (let i = 0; i < 16; i++) {
      const x = r() * W;
      const top = H * (0.05 + r() * 0.25);
      g.strokeStyle = C.far[1];
      g.lineWidth = (8 + r() * 8) * u;
      g.beginPath();
      g.moveTo(x, H * 0.8);
      g.bezierCurveTo(x + 30 * u, H * 0.6, x - 30 * u, H * 0.35, x + (r() - 0.5) * 60 * u, top);
      g.stroke();
      g.fillStyle = C.far[1];
      for (let k = 0; k < 8; k++) {
        const y = top + (k / 8) * (H * 0.8 - top);
        g.beginPath();
        g.ellipse(x + (k % 2 ? 18 : -18) * u, y, 24 * u, 7 * u, k % 2 ? 0.5 : -0.5, 0, TAU);
        g.fill();
      }
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const x = (0.08 + i * 0.14 + r() * 0.05) * W;
      const w = (40 + r() * 60) * u;
      const h = (140 + r() * 200) * u;
      g.fillStyle = C.far[1];
      g.beginPath();
      g.moveTo(x - w, H * 0.75);
      g.quadraticCurveTo(x - w * 0.8, H * 0.75 - h, x, H * 0.75 - h - 20 * u);
      g.quadraticCurveTo(x + w * 0.9, H * 0.75 - h, x + w, H * 0.75);
      g.fill();
    }
  }
  ridge(H * 0.76, 70 * u, C.far[2], 4);
  g.filter = 'none';
  return c;
}

function paintSand(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const top = L.floorY;
  const dune = (x) => top - Math.sin(x * 0.0019 + 0.6) * 16 * u - Math.sin(x * 0.0047 + 2) * 6 * u;
  const grad = g.createLinearGradient(0, top - 30 * u, 0, H);
  grad.addColorStop(0, C.sandLight);
  grad.addColorStop(0.4, C.sand);
  grad.addColorStop(1, C.sandDeep);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W + 10; x += 10 * u) g.lineTo(x, dune(x));
  g.lineTo(W, H);
  g.closePath();
  g.fill();
  for (let i = 0; i < 5; i++) {
    const y = top + (30 + i * 38) * u;
    const sh = g.createLinearGradient(0, y - 18 * u, 0, y + 18 * u);
    sh.addColorStop(0, 'rgba(120,90,50,0)');
    sh.addColorStop(0.5, `rgba(120,90,50,${0.06 + i * 0.012})`);
    sh.addColorStop(1, 'rgba(120,90,50,0)');
    g.fillStyle = sh;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= W + 20; x += 20 * u) g.lineTo(x, y + Math.sin(x * 0.004 + i * 1.7) * 10 * u);
    g.lineTo(W, y + 30 * u);
    g.lineTo(0, y + 30 * u);
    g.closePath();
    g.fill();
  }
  g.strokeStyle = 'rgba(255,250,235,0.26)';
  g.lineWidth = 2 * u;
  const r = rng(9);
  for (let i = 0; i < 12; i++) {
    const x = r() * W;
    const y = top + (40 + r() * (H - top - 60 * u));
    const w = (90 + r() * 140) * u;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.bezierCurveTo(x - w / 4, y - 7 * u, x + w / 4, y - 7 * u, x + w / 2, y);
    g.stroke();
  }
  const groups = [[L.rockX - 190 * u, 3], [L.rockX + 170 * u, 2], [L.clamX + 170 * u, 3], [L.nozzleX + 90 * u, 2], [W * 0.95, 2]];
  for (const [gx, n] of groups) {
    for (let k = 0; k < n; k++) stone(g, gx + (k - n / 2) * 26 * u + r() * 10 * u, L.ground + (18 + r() * 22) * u, (8 + r() * 10) * u);
  }
  shell(g, W * 0.45, L.ground + 52 * u, 13 * u, -0.3);
  shell(g, W * 0.71, L.ground + 66 * u, 11 * u, 0.4);
  starfish(g, W * 0.53, H * 0.965, 22 * u, 0.2, '#ff9a6b');
  return c;
}

function stone(g, x, y, rr) {
  g.fillStyle = 'rgba(90,60,30,0.22)';
  g.beginPath();
  g.ellipse(x + rr * 0.2, y + rr * 0.45, rr * 1.15, rr * 0.4, 0, 0, TAU);
  g.fill();
  const pg = g.createRadialGradient(x - rr * 0.35, y - rr * 0.45, rr * 0.1, x, y, rr * 1.1);
  pg.addColorStop(0, '#f4f1ea');
  pg.addColorStop(0.45, '#a9b2b8');
  pg.addColorStop(1, '#5d6870');
  g.fillStyle = pg;
  g.beginPath();
  g.ellipse(x, y, rr * 1.05, rr * 0.72, 0, 0, TAU);
  g.fill();
}

function shell(g, x, y, s, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const sg = g.createLinearGradient(0, -s, 0, s * 0.4);
  sg.addColorStop(0, '#fff3ea');
  sg.addColorStop(1, '#f2b9a0');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(0, s * 0.4);
  g.arc(0, 0, s, Math.PI * 1.05, Math.PI * 1.95);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(200,120,90,0.5)';
  g.lineWidth = s * 0.08;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.12 + i * 0.19);
    g.beginPath();
    g.moveTo(0, s * 0.35);
    g.lineTo(Math.cos(a) * s * 0.92, Math.sin(a) * s * 0.92);
    g.stroke();
  }
  g.restore();
}

function starfish(g, x, y, s, rot, col) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(1, 0.5);
  g.fillStyle = col;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2;
    const rr = i % 2 ? s * 0.42 : s;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.restore();
}

function rockShape(g, pts, light, base) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const rg = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
  rg.addColorStop(0, light);
  rg.addColorStop(0.55, base[1]);
  rg.addColorStop(1, base[2]);
  g.fillStyle = rg;
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1];
    const [qx, qy] = pts[i];
    g.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2);
  }
  g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  g.closePath();
  g.fill();
  const sg = g.createLinearGradient(x0, 0, x1, 0);
  sg.addColorStop(0, 'rgba(10,30,50,0)');
  sg.addColorStop(1, 'rgba(10,30,50,0.28)');
  g.fillStyle = sg;
  g.fill();
}

function paintReef(L) {
  const { W, u, dpr } = L;
  const { c, g } = makeLayer(W, L.H, dpr);
  const r = rng(27);
  const gx = L.reefX;
  const base = L.floorY + 30 * u;
  // the arch
  const pts = [[gx - 80 * u, base], [gx - 50 * u, base - 240 * u], [gx + 20 * u, base - 370 * u], [gx + 170 * u, base - 420 * u], [gx + 330 * u, base - 370 * u], [W + 60 * u, base - 320 * u], [W + 60 * u, base]];
  rockShape(g, pts, C.rockLight, C.rock);
  const ax = gx + 180 * u;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.ellipse(ax, base, 92 * u, 200 * u, 0, Math.PI, 0);
  g.closePath();
  g.fill();
  g.restore();
  // inner rim shading
  g.save();
  g.beginPath();
  g.ellipse(ax, base, 92 * u, 200 * u, 0, Math.PI, 0);
  g.strokeStyle = 'rgba(15,35,55,0.5)';
  g.lineWidth = 16 * u;
  g.stroke();
  g.restore();
  // moss along the top
  g.fillStyle = C.moss;
  for (let i = 0; i < 8; i++) {
    const x = gx + (i * 52 - 10) * u;
    const y = base - (380 - Math.abs(i - 3.4) * 26) * u + 26 * u;
    g.beginPath();
    g.ellipse(x, y, 40 * u, 11 * u, (i - 3.4) * 0.06, 0, TAU);
    g.fill();
  }
  // a few corals, chosen and placed, not scattered
  const place = [
    [gx + 40 * u, base - 330 * u, 0], [gx + 150 * u, base - 405 * u, 1], [gx + 290 * u, base - 380 * u, 3],
    [gx - 30 * u, base - 150 * u, 2], [gx + 330 * u, base - 40 * u, 0], [gx + 420 * u, base - 330 * u, 1],
  ];
  place.forEach(([x, y, kind], i) => {
    const col = C.coral[i % C.coral.length];
    if (kind === 0) brainCoral(g, x, y, (44 + r() * 16) * u, col);
    else if (kind === 1) seaFan(g, x, y, (110 + r() * 30) * u, col, r);
    else if (kind === 2) tubes(g, x, y, (54 + r() * 16) * u, col, r);
    else staghorn(g, x, y, (64 + r() * 16) * u, col, r);
  });
  // a small rock cluster on the left, behind the garden, to balance the arch
  const lx = L.W * 0.2;
  rockShape(g, [[lx - 120 * u, base], [lx - 100 * u, base - 90 * u], [lx - 30 * u, base - 150 * u], [lx + 60 * u, base - 120 * u], [lx + 120 * u, base - 50 * u], [lx + 130 * u, base]], C.rockLight, C.rock);
  brainCoral(g, lx - 30 * u, base - 140 * u, 34 * u, C.coral[1]);
  return c;
}

function brainCoral(g, x, base, s, col) {
  const bg = g.createRadialGradient(x - s * 0.3, base - s * 0.6, s * 0.1, x, base - s * 0.25, s);
  bg.addColorStop(0, '#fff3e4');
  bg.addColorStop(0.4, col);
  bg.addColorStop(1, mixCss(col, '#2a1630', 0.55));
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(x, base, s * 0.8, s * 0.62, 0, Math.PI, 0);
  g.fill();
  g.strokeStyle = 'rgba(80,30,50,0.22)';
  g.lineWidth = Math.max(1, s * 0.035);
  for (let k = 1; k < 5; k++) {
    g.beginPath();
    for (let a = Math.PI; a <= TAU + 0.01; a += 0.1) {
      const rr = (k / 5) * s * 0.75 + Math.sin(a * 11 + k) * s * 0.025;
      g.lineTo(x + Math.cos(a) * rr, base + Math.sin(a) * rr * 0.8);
    }
    g.stroke();
  }
}

function seaFan(g, x, base, s, col, r) {
  g.save();
  g.strokeStyle = col;
  g.lineCap = 'round';
  g.globalAlpha = 0.9;
  const grow = (px, py, a, len, w, d) => {
    if (d <= 0 || len < 3) return;
    const qx = px + Math.cos(a) * len;
    const qy = py + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(qx, qy);
    g.stroke();
    grow(qx, qy, a - 0.32 - r() * 0.2, len * 0.74, w * 0.72, d - 1);
    grow(qx, qy, a + 0.32 + r() * 0.2, len * 0.74, w * 0.72, d - 1);
  };
  grow(x, base, -Math.PI / 2, s * 0.32, s * 0.06, 6);
  g.restore();
}

function staghorn(g, x, base, s, col, r) {
  g.save();
  g.strokeStyle = col;
  g.lineCap = 'round';
  const grow = (px, py, a, len, w, d) => {
    if (d <= 0) return;
    const qx = px + Math.cos(a) * len;
    const qy = py + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(px, py);
    g.quadraticCurveTo(px + Math.cos(a + 0.3) * len * 0.5, py + Math.sin(a + 0.3) * len * 0.5, qx, qy);
    g.stroke();
    if (d === 1) {
      g.fillStyle = '#fff4ea';
      g.beginPath();
      g.arc(qx, qy, w * 0.45, 0, TAU);
      g.fill();
    }
    grow(qx, qy, a - 0.5 - r() * 0.3, len * 0.7, w * 0.75, d - 1);
    grow(qx, qy, a + 0.45 + r() * 0.3, len * 0.7, w * 0.75, d - 1);
  };
  grow(x, base, -Math.PI / 2, s * 0.45, s * 0.14, 4);
  g.restore();
}

function tubes(g, x, base, s, col, r) {
  for (let k = 0; k < 4; k++) {
    const tx = x + (k - 1.5) * s * 0.26;
    const th = s * (0.6 + r() * 0.8);
    const tw = s * 0.12;
    const tg = g.createLinearGradient(tx - tw, 0, tx + tw, 0);
    tg.addColorStop(0, mixCss(col, '#2a1630', 0.5));
    tg.addColorStop(0.35, col);
    tg.addColorStop(1, mixCss(col, '#2a1630', 0.6));
    g.fillStyle = tg;
    g.beginPath();
    g.moveTo(tx - tw, base);
    g.lineTo(tx - tw * 0.9, base - th);
    g.lineTo(tx + tw * 0.9, base - th);
    g.lineTo(tx + tw, base);
    g.fill();
    g.fillStyle = mixCss(col, '#2a1630', 0.7);
    g.beginPath();
    g.ellipse(tx, base - th, tw * 0.9, tw * 0.35, 0, 0, TAU);
    g.fill();
  }
}

// ---------- creatures ----------

const SPECIES = [
  { body: '#ff8a3c', belly: '#ffd2a8', fin: '#ff6a1c', stripes: '#ffffff', len: 46 },
  { body: '#2f6fe0', belly: '#7fb2ff', fin: '#16224a', tail: '#ffd23f', len: 60 },
  { body: '#ffd23f', belly: '#fff1a8', fin: '#f2b400', len: 50 },
  { body: '#c46cf0', belly: '#ffd0ff', fin: '#ffcf3f', len: 40 },
  { body: '#4fd1b5', belly: '#d6fff4', fin: '#2a9c85', len: 44 },
];

export function drawFish(g, f, t, u, fog) {
  const sp = f.sp;
  const L = sp.len * f.s * u;
  g.save();
  g.translate(f.x, f.y);
  g.scale(f.flip, 1);
  g.rotate(clamp(f.vy / (200 * u), -0.4, 0.4) + Math.sin(t * 1.3 + f.ph) * 0.05);
  const wag = Math.sin(t * f.wag * (1 + f.flee * 1.5) + f.ph);
  const bend = wag * 0.12;
  g.fillStyle = sp.tail || sp.fin;
  g.save();
  g.translate(-L * 0.42, 0);
  g.rotate(wag * 0.35);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(-L * 0.24, -L * 0.34, -L * 0.36, -L * 0.3);
  g.quadraticCurveTo(-L * 0.26, 0, -L * 0.36, L * 0.3);
  g.quadraticCurveTo(-L * 0.24, L * 0.34, 0, 0);
  g.fill();
  g.restore();
  g.fillStyle = sp.fin;
  g.beginPath();
  g.moveTo(-L * 0.25, -L * 0.18);
  g.quadraticCurveTo(-L * 0.02, -L * 0.5, L * 0.2, -L * 0.2);
  g.closePath();
  g.fill();
  const bg = g.createLinearGradient(0, -L * 0.3, 0, L * 0.3);
  bg.addColorStop(0, sp.body);
  bg.addColorStop(1, sp.belly);
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(L * 0.5, 0);
  g.bezierCurveTo(L * 0.45, -L * 0.3, -L * 0.3, -L * 0.32 + bend * L, -L * 0.46, bend * L * 0.5);
  g.bezierCurveTo(-L * 0.3, L * 0.32 + bend * L, L * 0.45, L * 0.3, L * 0.5, 0);
  g.fill();
  if (sp.stripes) {
    g.save();
    g.clip();
    g.fillStyle = sp.stripes;
    for (const sx of [-0.18, 0.14]) {
      g.beginPath();
      g.ellipse(L * sx, 0, L * 0.055, L * 0.32, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.beginPath();
  g.ellipse(L * 0.08, -L * 0.12, L * 0.22, L * 0.06, -0.1, 0, TAU);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(L * 0.3, -L * 0.04, L * 0.075, 0, TAU);
  g.fill();
  g.fillStyle = '#0b1630';
  g.beginPath();
  g.arc(L * 0.32, -L * 0.04, L * 0.045, 0, TAU);
  g.fill();
  g.restore();
  void fog;
}

export function drawMinnow(g, x, y, dir, s, t, ph) {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = 'rgba(220,240,252,0.85)';
  g.beginPath();
  g.ellipse(0, 0, s, s * 0.3, 0, 0, TAU);
  g.fill();
  const wag = Math.sin(t * 14 + ph) * s * 0.2;
  g.beginPath();
  g.moveTo(-s * 0.8, 0);
  g.lineTo(-s * 1.4, -s * 0.34 + wag);
  g.lineTo(-s * 1.4, s * 0.34 + wag);
  g.closePath();
  g.fill();
  g.restore();
}

export function drawTurtle(g, x, y, s, dir, t) {
  g.save();
  g.translate(x, y);
  g.scale(dir * s, s);
  const paddle = Math.sin(t * 1.8);
  g.fillStyle = '#86bf86';
  for (const [fx, fy, a] of [[30, -22, -0.6 + paddle * 0.5], [30, 22, 0.6 - paddle * 0.5], [-34, -16, -2.4 - paddle * 0.3], [-34, 16, 2.4 + paddle * 0.3]]) {
    g.save();
    g.translate(fx, fy);
    g.rotate(a);
    g.beginPath();
    g.ellipse(20, 0, 28, 9, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  g.beginPath();
  g.ellipse(64, -2, 20, 14, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#0b1630';
  g.beginPath();
  g.arc(74, -6, 3.2, 0, TAU);
  g.fill();
  const sg = g.createRadialGradient(-6, -12, 4, 0, 0, 56);
  sg.addColorStop(0, '#b38d5a');
  sg.addColorStop(1, '#5a4326');
  g.fillStyle = sg;
  g.beginPath();
  g.ellipse(0, 0, 52, 36, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(40,28,12,0.5)';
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

export function drawCrab(g, x, y, s, t, walking, snap, hide) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.rect(-80 * s, -90 * s, 160 * s, 90 * s);
  g.clip();
  g.translate(0, hide * 34 * s);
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

export function drawJelly(g, j, t, u, glowA) {
  const s = j.s * u;
  const pulse = 1 + Math.sin(t * 2 + j.ph) * 0.12;
  g.save();
  g.translate(j.x, j.y);
  g.globalAlpha = j.a;
  const gl = g.createRadialGradient(0, 0, 0, 0, 0, s * 3);
  gl.addColorStop(0, `rgba(200,140,255,${0.3 * glowA})`);
  gl.addColorStop(1, 'rgba(200,140,255,0)');
  g.fillStyle = gl;
  g.fillRect(-s * 3, -s * 3, s * 6, s * 6);
  g.strokeStyle = 'rgba(235,200,255,0.7)';
  g.lineWidth = 2 * u;
  for (let i = 0; i < 6; i++) {
    const tx = (i - 2.5) * s * 0.28;
    g.beginPath();
    g.moveTo(tx, 0);
    for (let k = 1; k <= 6; k++) g.lineTo(tx + Math.sin(t * 2 + k * 0.8 + i) * s * 0.14, k * s * 0.32);
    g.stroke();
  }
  const bell = g.createRadialGradient(0, -s * 0.3, s * 0.1, 0, 0, s);
  bell.addColorStop(0, 'rgba(255,235,255,0.95)');
  bell.addColorStop(1, 'rgba(190,130,255,0.5)');
  g.fillStyle = bell;
  g.beginPath();
  g.ellipse(0, 0, s * 0.95 * pulse, (s * 0.7) / pulse, 0, Math.PI, 0);
  g.quadraticCurveTo(0, s * 0.2, -s * 0.95 * pulse, 0);
  g.fill();
  g.restore();
}

// ---------- props Drip uses ----------

function readingRock(g, x, base, s) {
  g.fillStyle = 'rgba(70,50,30,0.22)';
  g.beginPath();
  g.ellipse(x + 10 * s, base + 4 * s, 170 * s, 20 * s, 0, 0, TAU);
  g.fill();
  rockShape(g, [[x - 160 * s, base], [x - 150 * s, base - 70 * s], [x - 90 * s, base - 128 * s], [x + 60 * s, base - 134 * s], [x + 140 * s, base - 90 * s], [x + 165 * s, base]], C.rockLight, C.rock);
  g.fillStyle = C.moss;
  g.beginPath();
  g.ellipse(x - 20 * s, base - 128 * s, 95 * s, 12 * s, 0, 0, TAU);
  g.fill();
}

export function clam(g, x, base, s, t, open) {
  g.save();
  g.translate(x, base);
  g.scale(s, s);
  g.fillStyle = 'rgba(70,50,30,0.22)';
  g.beginPath();
  g.ellipse(0, 4, 130, 16, 0, 0, TAU);
  g.fill();
  g.save();
  g.translate(0, -12);
  g.rotate(-0.1 - open * 0.12 + Math.sin(t * 0.5) * 0.015);
  const sg = g.createLinearGradient(0, -150, 0, 0);
  sg.addColorStop(0, '#ffe2ec');
  sg.addColorStop(1, '#e98fb2');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(-120, 0);
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    g.quadraticCurveTo(Math.cos(a - 0.2) * 130, Math.sin(a - 0.2) * 100 - 40, Math.cos(a) * 120, Math.sin(a) * 92 - 40);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(170,70,110,0.35)';
  g.lineWidth = 4;
  for (let i = 1; i < 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    g.beginPath();
    g.moveTo(0, -40);
    g.lineTo(Math.cos(a) * 112, Math.sin(a) * 86 - 40);
    g.stroke();
  }
  g.restore();
  g.fillStyle = '#e48aae';
  g.beginPath();
  g.ellipse(0, -6, 122, 26, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = '#d4ecff';
  g.beginPath();
  g.ellipse(-62, -22, 34, 15, -0.1, 0, TAU);
  g.fill();
  const pg = g.createRadialGradient(64, -32, 2, 70, -26, 16);
  pg.addColorStop(0, '#ffffff');
  pg.addColorStop(1, '#d8cfe8');
  g.fillStyle = pg;
  g.beginPath();
  g.arc(70, -26, 15, 0, TAU);
  g.fill();
  g.restore();
}

// ---------- the world ----------

export function createAquariumDesk(opts = {}) {
  const theme = THEMES[opts.theme] || THEMES.lagoon;
  const view = createView();
  let cache = null;
  let tube = null;
  let caustic = null;
  let fg = null;
  const fish = [];
  let minnows = null;
  const bubbles = [];
  const motes = [];
  const flakes = [];
  const ripples = [];
  const puffs = [];
  const splash = [];
  const jellies = [];
  let kelps = [];
  let crab = null;
  let turtle = null;
  let turtleAt = opts.turtleAt != null ? opts.turtleAt : 30;
  let flash = 0;
  let flashTimer = 6;
  let flow = 0;
  let anemone = 1;
  let clamOpen = 1;

  function setup(L) {
    const { W, H, u } = L;
    cache = { W, H, dpr: L.dpr, far: paintFar(L), sand: paintSand(L), reef: paintReef(L) };
    tube = tubePath(L);
    caustic = document.createElement('canvas');
    caustic.width = Math.ceil(W / 8);
    caustic.height = Math.ceil((H - L.floorY + 60 * u) / 8);
    fg = document.createElement('canvas');
    fg.width = Math.ceil(W / 3);
    fg.height = Math.ceil(H / 3);
    fish.length = 0;
    const n = Math.max(6, Math.round(W / 300));
    for (let i = 0; i < n; i++) {
      const far = i >= n - 2;
      const f = {
        sp: SPECIES[i % SPECIES.length], s: far ? between(0.45, 0.6) : between(0.95, 1.35), far,
        x: between(W * 0.1, W * 0.9), y: 0, vx: between(35, 65) * u * (R() < 0.5 ? -1 : 1) * (far ? 0.5 : 1), vy: 0,
        ph: R() * TAU, wag: between(5, 8), flee: 0,
      };
      f.base = between(H * 0.22, H * (far ? 0.5 : 0.62));
      f.y = f.base;
      f.cruise = Math.abs(f.vx);
      f.flip = Math.sign(f.vx);
      fish.push(f);
    }
    minnows = { cx: W * 0.55, cy: H * 0.32, dir: 1, spread: 1, members: Array.from({ length: 16 }, () => ({ dx: between(-90, 90) * u, dy: between(-36, 36) * u, ph: R() * TAU })) };
    motes.length = 0;
    for (let i = 0; i < 45; i++) motes.push({ x: R() * W, y: R() * H, r: between(1, 2.4) * u, v: between(3, 9) * u, ph: R() * TAU });
    jellies.length = 0;
    for (let i = 0; i < 3; i++) jellies.push({ x: between(W * 0.35, W * 0.85), y: between(H * 0.22, H * 0.5), s: between(26, 40), ph: R() * TAU, a: 0, vx: between(-8, 8) * u });
    crab = { x: L.reefX + 30 * u, dir: -1, walk: 0, rest: 4, snap: 0, hide: 0, hideT: 0 };
    kelps = theme.kelp ? [0.3, 0.36, 0.66, 0.73, 0.9].map((f, i) => ({ x: W * f, h: H * (0.62 + (i % 2) * 0.12), ph: i * 1.7, bend: 0 })) : [];
  }

  const world = {
    id: 'aquarium',
    indoors: false,
    hasTube: true,

    layout(W, H, dpr = 1) {
      const u = Math.min(H / 1080, W / 1500);
      const floorY = H * 0.8;
      const ground = H * 0.885;
      const nozzleX = W * 0.11;
      const nozzleTop = ground - 400 * u;
      const rockX = W * 0.37;
      const clamX = W * 0.645;
      const reefX = W * 0.76;
      return {
        u, W, H, dpr, floorY, ground, nozzleX, nozzleTop, rockX, clamX, reefX,
        tubeX: W * 0.055,
        board: { x: W - 350 * u, y: H * 0.085 + 40 * u, w: 290 * u },
        surfaceY: H * 0.07,
        gardenX: W * 0.2,
        gardenW: W * 0.1,
        scale: 0.6 * u,
        mouth: { x: nozzleX, y: nozzleTop + 66 * u },
        spots: {
          hatch: { x: nozzleX + 130 * u, y: ground },
          garden: { x: W * 0.255, y: ground },
          rock: { x: rockX - 10 * u, y: ground - 118 * u },
          bed: { x: clamX, y: ground - 30 * u },
          middle: { x: W * 0.51, y: ground },
          board: { x: reefX - 70 * u, y: ground },
          rug: { x: W * 0.3, y: ground },
        },
      };
    },

    tubeAt(s) {
      return tube ? tube.at(s) : { x: 0, y: 0, a: 0 };
    },

    /** A splash of bubbles and sparkle at the nozzle (Drip popping out or diving in). */
    burst(L) {
      const { u } = L;
      for (let k = 0; k < 26; k++) {
        const a = -Math.PI / 2 + (R() - 0.5) * 2.2;
        const v = between(80, 260) * u;
        splash.push({ x: L.mouth.x, y: L.mouth.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: between(3, 9) * u, a: 1 });
      }
      for (let k = 0; k < 8; k++) bubbles.push({ x: L.mouth.x + between(-20, 20) * u, y: L.mouth.y, r: between(4, 8) * u, v: between(70, 120) * u, ph: R() * TAU });
    },

    back(g, env, L) {
      C = theme;
      const { t, dt, sys } = env;
      const { W, H, u } = L;
      if (!cache || cache.W !== W || cache.H !== H || cache.dpr !== L.dpr) setup(L);
      const o = outside(env);
      L.o = o;
      L.events = [];
      L.lookAt = null;
      const drip = env.drip || null;
      const dripHere = !!(drip && drip.visible);
      const stormy = o.kind === 'storm' ? 1 : 0;
      const grey = clamp(o.cover * 0.3 + stormy * 0.4 + (o.kind === 'fog' ? 0.35 : 0) + (o.kind === 'rain' ? 0.15 : 0), 0, 0.75);
      const day = 1 - o.dark;

      let top = mix(mix(C.dayTop, C.stormTop, grey), C.nightTop, o.dark);
      top = mix(top, C.dusk, o.dusk * 0.35 * day);
      const mid = mix(mix(C.dayMid, C.stormTop, grey * 0.6), mix(C.nightTop, C.nightDeep, 0.5), o.dark);
      const deep = mix(C.dayDeep, C.nightDeep, o.dark);
      const water = g.createLinearGradient(0, 0, 0, H);
      water.addColorStop(0, rgb(top));
      water.addColorStop(0.45, rgb(mid));
      water.addColorStop(1, rgb(deep));
      g.fillStyle = water;
      g.fillRect(0, 0, W, H);

      // the sky above the surface
      g.save();
      g.beginPath();
      g.rect(0, 0, W, L.surfaceY + 4 * u);
      g.clip();
      g.filter = `blur(${(3 * u).toFixed(1)}px)`;
      view.draw(g, env, 0, -L.surfaceY * 2, W, L.surfaceY * 3.2 + W * 0.02, 220);
      g.filter = 'none';
      g.restore();

      // god rays
      const rayA = day * (1 - grey) * (C.kelp ? 0.2 : 0.16);
      if (rayA > 0.01) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 6; i++) {
          const x = (0.12 + i * 0.17) * W + Math.sin(t * 0.08 + i * 2) * 50 * u;
          const w = (110 + (i % 3) * 70) * u;
          const a = rayA * (0.55 + 0.45 * Math.sin(t * 0.25 + i * 1.9));
          const rg = g.createLinearGradient(0, L.surfaceY, 0, H * 0.85);
          rg.addColorStop(0, `rgba(240,252,230,${a})`);
          rg.addColorStop(1, 'rgba(240,252,230,0)');
          g.fillStyle = rg;
          g.beginPath();
          g.moveTo(x, L.surfaceY);
          g.lineTo(x + w, L.surfaceY);
          g.lineTo(x + w - 200 * u, H * 0.85);
          g.lineTo(x - 320 * u, H * 0.85);
          g.closePath();
          g.fill();
        }
        g.restore();
      }

      g.drawImage(cache.far, 0, 0, W, H);
      const fogCol = mix(C.fog, C.nightTop, o.dark);
      const fog = g.createLinearGradient(0, H * 0.45, 0, L.floorY);
      fog.addColorStop(0, rgb(fogCol, 0));
      fog.addColorStop(1, rgb(fogCol, 0.38 * (0.6 + day * 0.4)));
      g.fillStyle = fog;
      g.fillRect(0, H * 0.45, W, L.floorY - H * 0.45 + 20 * u);

      stepFish(env, L, drip);
      g.save();
      g.globalAlpha = 0.55;
      for (const f of fish) if (f.far) drawFish(g, f, t, u, 0);
      g.restore();

      g.drawImage(cache.sand, 0, 0, W, H);
      const causticA = day * (1 - grey * 0.8) * 0.85;
      if (causticA > 0.03) {
        const cg = caustic.getContext('2d');
        const cw = caustic.width;
        const ch = caustic.height;
        cg.clearRect(0, 0, cw, ch);
        cg.globalCompositeOperation = 'lighter';
        cg.strokeStyle = 'rgba(255,252,235,0.2)';
        cg.lineWidth = 1.4;
        for (let k = 0; k < 2; k++) {
          for (let j = 0; j < 7; j++) {
            cg.beginPath();
            for (let x = 0; x <= cw; x += 2) {
              const y = (j / 7) * ch + Math.sin(x * 0.11 + t * (0.5 + k * 0.25) + j * 1.4 + k * 2) * 3 + Math.sin(x * 0.045 - t * 0.35 + k * 3) * 4;
              if (x === 0) cg.moveTo(x, y);
              else cg.lineTo(x, y);
            }
            cg.stroke();
          }
        }
        g.save();
        g.globalAlpha = causticA;
        g.globalCompositeOperation = 'lighter';
        g.drawImage(caustic, 0, L.floorY - 60 * u, W, H - L.floorY + 60 * u);
        g.restore();
      }
      g.drawImage(cache.reef, 0, 0, W, H);

      // kelp stalks (kelp forest): sway, and lean away when Drip goes by
      for (const k of kelps) {
        const dx = dripHere ? k.x - drip.x : 1e9;
        const push = Math.sign(dx) * Math.exp(-((dx / (160 * u)) ** 2)) * (drip && drip.moving ? 1 : 0.3);
        k.bend += (push - k.bend) * Math.min(1, dt * 3);
        kelp(g, k.x, L.ground + 40 * u, k.h, t, k.ph, u, k.bend);
      }

      // the crab, by the reef: hides when Drip comes near, peeks out later
      const crabY = L.ground + 34 * u;
      if (dripHere && Math.abs(drip.x - crab.x) < 240 * u) crab.hideT = 5;
      crab.hideT = Math.max(0, crab.hideT - dt);
      crab.hide += ((crab.hideT > 0 ? 1 : 0) - crab.hide) * Math.min(1, dt * (crab.hideT > 0 ? 8 : 1.5));
      if (crab.hide < 0.2) {
        if (crab.rest > 0) {
          crab.rest -= dt;
          crab.walk = 0;
          crab.snap = Math.max(0, Math.sin(t * 5)) * (crab.rest % 3 < 1 ? 1 : 0);
          if (crab.rest <= 0) crab.dir = crab.x > W * 0.95 ? -1 : crab.x < W * 0.7 ? 1 : R() < 0.5 ? -1 : 1;
        } else {
          crab.walk = 1;
          crab.x += crab.dir * 50 * u * dt;
          if (R() < dt * 0.3 || crab.x < W * 0.68 || crab.x > W * 0.97) crab.rest = between(3, 9);
        }
      }
      drawCrab(g, crab.x, crabY, 0.85 * u, t, crab.walk, crab.snap, crab.hide);

      // the tube, coolant flowing down it (faster when the PC works harder)
      const load = sys && sys.cpuLoad != null ? sys.cpuLoad : 0.2;
      flow += dt * (70 + load * 240) * u;
      drawTube(g, L, tube, flow, env.travel);
      if (R() < dt * (1 + load * 3)) bubbles.push({ x: L.mouth.x + between(-10, 10) * u, y: L.mouth.y, r: between(2, 5) * u, v: between(50, 90) * u, ph: R() * TAU });

      // the garden: grows as he waters it, bends as he passes
      const grow = env.home ? env.home.garden : 0.6;
      const bendAt = (x) => {
        if (!dripHere) return 0;
        const dx = x - drip.x;
        return Math.sign(dx) * Math.exp(-((dx / (110 * u)) ** 2)) * (drip.moving ? 0.8 : 0.25);
      };
      const nearGarden = dripHere && Math.abs(drip.x - (L.gardenX + L.gardenW / 2)) < L.gardenW * 0.7;
      anemone += ((nearGarden && drip.moving ? 0.45 : 1) - anemone) * Math.min(1, dt * (nearGarden && drip.moving ? 8 : 1.2));
      for (let i = 0; i < 7; i++) {
        const x = L.gardenX + (i / 6) * L.gardenW;
        const h = (70 + ((i * 37) % 50)) * u * (0.5 + grow * 0.9);
        if (i % 3 === 1) anemoneShape(g, x, L.ground + 22 * u, 24 * u * (0.7 + grow * 0.5) * anemone, t, i, i % 2 ? '#ff8fb0' : '#ffb38a');
        else seaGrass(g, x, L.ground + 24 * u, h, t, i, u, bendAt(x), C.grass);
      }
      if (grow > 0.55) {
        const bloom = smoothstep(0.55, 0.9, grow);
        for (let i = 0; i < 3; i++) flower(g, L.gardenX + (i + 0.5) * (L.gardenW / 3), L.ground - (34 + (i % 2) * 22) * u, 11 * u * bloom, t, i);
      }

      readingRock(g, L.rockX, L.ground + 16 * u, 0.95 * u);
      const napping = drip && drip.doing === 'nap';
      clamOpen += ((napping ? 0.2 : 1) - clamOpen) * Math.min(1, dt * 0.8);
      clam(g, L.clamX, L.ground + 12 * u, 1.2 * u, t, clamOpen);

      // near fish and the minnow school (which scatters around Drip and regroups)
      for (const f of fish) if (!f.far) drawFish(g, f, t, u, 0);
      const m = minnows;
      m.cx += m.dir * 60 * u * dt;
      m.cy = H * 0.3 + Math.sin(t * 0.22) * H * 0.08;
      if (m.cx > W * 0.85) m.dir = -1;
      if (m.cx < W * 0.15) m.dir = 1;
      const scatter = dripHere && Math.hypot(drip.x - m.cx, drip.headY - m.cy) < 260 * u;
      m.spread += ((scatter ? 2.2 : 1) - m.spread) * Math.min(1, dt * (scatter ? 6 : 0.8));
      for (const k of m.members) {
        const x = m.cx + k.dx * m.spread + Math.sin(t * 1.1 + k.ph) * 12 * u;
        const y = m.cy + k.dy * m.spread + Math.cos(t * 1.4 + k.ph) * 9 * u;
        drawMinnow(g, x, y, m.dir, 10 * u, t, k.ph);
      }

      // the turtle drifts by now and then; Drip waves to it
      turtleAt -= dt;
      if (!turtle && turtleAt <= 0) {
        const dir = opts.turtleDir || (R() < 0.5 ? 1 : -1);
        turtle = { x: dir > 0 ? -220 * u : W + 220 * u, y: opts.turtleY || between(H * 0.24, H * 0.4), dir, waved: false };
      }
      if (turtle) {
        turtle.x += turtle.dir * 42 * u * dt;
        const ty = turtle.y + Math.sin(t * 0.6) * 14 * u;
        drawTurtle(g, turtle.x, ty, 1.25 * u, turtle.dir, t);
        if (dripHere && !turtle.waved && Math.abs(turtle.x - drip.x) < 300 * u) {
          turtle.waved = true;
          L.events.push('wave');
        }
        if (dripHere && Math.abs(turtle.x - drip.x) < 700 * u) L.lookAt = { x: turtle.x, y: ty };
        if (turtle.x < -280 * u || turtle.x > W + 280 * u) {
          turtle = null;
          turtleAt = between(100, 220);
        }
      }
      if (dripHere && !L.lookAt) {
        let best = null;
        let bd = 520 * u;
        for (const f of fish) {
          if (f.far) continue;
          const d = Math.hypot(f.x - drip.x, f.y - drip.headY);
          if (d < bd) {
            bd = d;
            best = f;
          }
        }
        if (best) L.lookAt = { x: best.x, y: best.y };
      }

      // sand puffs where he lands
      if (drip && drip.landed) {
        for (let k = 0; k < 16; k++) {
          const a = Math.PI + R() * Math.PI;
          puffs.push({ x: drip.x + Math.cos(a) * 34 * u, y: drip.y - 4 * u, vx: Math.cos(a) * between(40, 110) * u, vy: Math.sin(a) * between(20, 70) * u, r: between(6, 13) * u, a: 0.55 });
        }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 2.5;
        p.vy = p.vy * (1 - dt * 2.5) + 14 * u * dt;
        p.r += dt * 12 * u;
        p.a -= dt * 0.45;
        if (p.a <= 0) {
          puffs.splice(i, 1);
          continue;
        }
        g.fillStyle = `rgba(245,230,195,${p.a})`;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, TAU);
        g.fill();
      }
    },

    front(g, env, L) {
      const { t, dt } = env;
      const { W, H, u, o } = L;

      // nozzle splash
      for (let i = splash.length - 1; i >= 0; i--) {
        const s = splash[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 1 - dt * 3;
        s.vy = s.vy * (1 - dt * 3) + 120 * u * dt;
        s.a -= dt * 1.4;
        if (s.a <= 0) {
          splash.splice(i, 1);
          continue;
        }
        g.fillStyle = `rgba(150,240,255,${s.a * 0.8})`;
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, TAU);
        g.fill();
      }

      g.lineWidth = 1.5 * u;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.ph += dt * 3;
        b.r += dt * 0.5 * u;
        if (b.y < L.surfaceY + 4 * u) {
          ripples.push({ x: b.x, r: 2 * u, a: 0.5 });
          bubbles.splice(i, 1);
          continue;
        }
        const bx = b.x + Math.sin(b.ph) * 3 * u;
        g.strokeStyle = 'rgba(230,248,255,0.65)';
        g.beginPath();
        g.arc(bx, b.y, b.r, 0, TAU);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.6)';
        g.beginPath();
        g.arc(bx - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, TAU);
        g.fill();
      }
      if (bubbles.length > 160) bubbles.splice(0, bubbles.length - 160);
      g.fillStyle = 'rgba(235,248,255,0.3)';
      for (const p of motes) {
        p.y += p.v * dt * 0.3;
        p.x += Math.sin(t * 0.3 + p.ph) * 4 * u * dt;
        if (p.y > H) {
          p.y = L.surfaceY;
          p.x = R() * W;
        }
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, TAU);
        g.fill();
      }

      const raining = o.kind === 'rain' || o.kind === 'storm';
      if (raining) {
        const n = dt * (25 + o.intensity * 80) * (W / 1920);
        for (let i = 0; i < n; i++) ripples.push({ x: R() * W, r: 1 * u, a: 0.6 });
      }
      if (o.kind === 'snow' && R() < dt * (6 + o.intensity * 16)) flakes.push({ x: R() * W, y: L.surfaceY, r: between(2, 4.5) * u, v: between(12, 26) * u, ph: R() * TAU });
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.v * dt;
        f.ph += dt;
        if (f.y > L.ground + 30 * u) {
          flakes.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - smoothstep(L.ground - 80 * u, L.ground + 30 * u, f.y);
        g.beginPath();
        g.arc(f.x + Math.sin(f.ph) * 10 * u, f.y, f.r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;

      surface(g, L, t, o, u);
      g.strokeStyle = 'rgba(230,250,255,0.6)';
      g.lineWidth = 1.5 * u;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += dt * 36 * u;
        r.a -= dt * 0.9;
        if (r.a <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        g.globalAlpha = r.a;
        g.beginPath();
        g.ellipse(r.x, L.surfaceY + 3 * u, r.r, r.r * 0.22, 0, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (ripples.length > 240) ripples.splice(0, ripples.length - 240);

      // foreground seagrass in the corners, soft like a camera's focus
      const fgg = fg.getContext('2d');
      const fs = fg.width / W;
      fgg.setTransform(1, 0, 0, 1, 0, 0);
      fgg.clearRect(0, 0, fg.width, fg.height);
      fgg.setTransform(fs, 0, 0, fs, 0, 0);
      const fgCol = rgb(mix(hex(C.fgGrass), hex('#06201e'), o.dark * 0.8));
      for (let i = 0; i < 7; i++) seaGrass(fgg, -30 * u + i * 24 * u, H + 20 * u, (220 + (i % 4) * 60) * u, t * 0.8, i + 50, u * 1.8, 0, fgCol);
      for (let i = 0; i < 6; i++) seaGrass(fgg, W + 30 * u - i * 26 * u, H + 20 * u, (180 + (i % 3) * 70) * u, t * 0.8, i + 80, u * 1.8, 0, fgCol);
      g.save();
      g.globalAlpha = 0.9;
      g.filter = `blur(${(2.5 * u).toFixed(1)}px)`;
      g.drawImage(fg, 0, 0, W, H);
      g.filter = 'none';
      g.restore();

      if (o.dark > 0.02) {
        g.fillStyle = `rgba(2,8,30,${0.38 * o.dark})`;
        g.fillRect(0, 0, W, H);
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 12; i++) {
          const x = L.gardenX + ((i * 0.618) % 1) * L.gardenW;
          const y = L.ground - ((i * 47) % 110) * u - 10 * u;
          glow(g, x, y, 16 * u, `rgba(120,255,220,${o.dark * (0.3 + 0.3 * Math.sin(t * 1.5 + i))})`);
        }
        glow(g, L.clamX + 84 * u, L.ground - 20 * u, 60 * u, `rgba(255,240,255,${0.35 * o.dark})`);
        for (const s of [0.3, 0.55, 0.8, 1]) {
          const p = tube.at(s);
          glow(g, p.x, p.y, 80 * u, `rgba(95,227,255,${0.16 * o.dark})`);
        }
        glow(g, L.mouth.x, L.mouth.y, 110 * u, `rgba(95,227,255,${0.35 * o.dark})`);
        g.restore();
      }
      for (const j of jellies) {
        const nightA = smoothstep(0.3, 0.8, o.dark);
        j.a += (nightA - j.a) * Math.min(1, dt * 0.5);
        j.y += Math.sin(t * 0.4 + j.ph) * 6 * u * dt;
        j.x += j.vx * dt;
        if (j.x < W * 0.3 || j.x > W * 0.9) j.vx = -j.vx;
        if (j.a > 0.02) drawJelly(g, j, t, u, o.dark);
      }

      if (o.kind === 'storm') {
        flashTimer -= dt;
        if (flashTimer <= 0) {
          flash = 1;
          flashTimer = between(6, 18);
          L.events.push('surprise');
        }
      }
      if (env.flash != null) flash = Math.max(flash, env.flash);
      if (flash > 0.02) {
        g.fillStyle = `rgba(235,240,255,${flash * 0.35})`;
        g.fillRect(0, 0, W, H);
      }
      flash = Math.max(0, flash - dt * 3);

      const vg = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.45, W / 2, H * 0.55, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(0,10,30,0)');
      vg.addColorStop(1, `rgba(0,10,30,${0.3 + o.dark * 0.2})`);
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
    },

    boardStyle: { bg: 'rgba(8,36,60,0.5)', frame: 'rgba(210,240,255,0.3)', ink: '#f4fbff', sub: '#bfe0f2', empty: 'rgba(255,255,255,0.2)', rule: 'rgba(255,255,255,0.2)' },
  };

  function stepFish(env, L, drip) {
    const { dt } = env;
    const { W, H, u } = L;
    for (const f of fish) {
      if (!f.far && drip && drip.visible && drip.landed) {
        const d = Math.hypot(f.x - drip.x, f.y - drip.headY);
        if (d < 340 * u) {
          f.flee = 1;
          f.vx = Math.sign(f.x - drip.x || 1) * f.cruise * 3.5;
          f.vy = Math.sign(f.y - drip.headY || -1) * 90 * u;
        }
      }
      f.flee = Math.max(0, f.flee - dt * 0.6);
      if (Math.abs(f.vx) > f.cruise) f.vx = Math.sign(f.vx) * Math.max(f.cruise, Math.abs(f.vx) - dt * 90 * u);
      f.x += f.vx * dt;
      f.vy *= 1 - dt * 1.5;
      f.base = clamp(f.base + f.vy * dt, H * 0.18, H * 0.66);
      f.y = f.base + Math.sin(env.t * 0.5 + f.ph) * 22 * u;
      f.flip += (Math.sign(f.vx) - f.flip) * Math.min(1, dt * 4);
      const margin = 140 * u;
      if ((f.x > W + margin && f.vx > 0) || (f.x < -margin && f.vx < 0)) {
        f.vx = -Math.sign(f.vx) * f.cruise;
        f.base = between(H * 0.22, H * (f.far ? 0.5 : 0.62));
      }
    }
  }

  return world;
}

// ---------- drawn every frame ----------

export function glow(g, x, y, r, col) {
  const gl = g.createRadialGradient(x, y, 0, x, y, r);
  gl.addColorStop(0, col);
  gl.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gl;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

export function seaGrass(g, x, base, h, t, i, u, bend, col) {
  g.save();
  g.strokeStyle = col;
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const bx = x + (k - 2) * 6 * u;
    const hh = h * (0.7 + (k % 3) * 0.15);
    const sway = Math.sin(t * 0.9 + k + i) * 16 * u + bend * hh * 0.6;
    g.lineWidth = (6 - k * 0.5) * u;
    g.beginPath();
    g.moveTo(bx, base);
    g.quadraticCurveTo(bx + sway * 0.4, base - hh * 0.55, bx + sway, base - hh);
    g.stroke();
  }
  g.restore();
}

function kelp(g, x, base, h, t, ph, u, bend) {
  const seg = 14;
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    const sway = Math.sin(t * 0.6 + ph + f * 2.2) * 30 * u * f + bend * 120 * u * f * f;
    pts.push([x + sway, base - f * h]);
  }
  g.save();
  g.lineCap = 'round';
  const sg = g.createLinearGradient(0, base - h, 0, base);
  sg.addColorStop(0, '#c8b44a');
  sg.addColorStop(1, '#6b7a2a');
  g.strokeStyle = sg;
  g.lineWidth = 9 * u;
  strokePath(g, pts);
  for (let i = 1; i < seg; i++) {
    const [px, py] = pts[i];
    const side = i % 2 ? 1 : -1;
    const flap = Math.sin(t * 1.1 + ph + i) * 0.18;
    g.save();
    g.translate(px, py);
    g.rotate(side * (0.9 + flap) - bend * 0.4);
    const lg = g.createLinearGradient(0, 0, 0, -70 * u);
    lg.addColorStop(0, '#8a9a34');
    lg.addColorStop(1, '#d8c45a');
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(16 * u, -20 * u, 14 * u, -56 * u, 0, -74 * u);
    g.bezierCurveTo(-12 * u, -52 * u, -10 * u, -20 * u, 0, 0);
    g.fill();
    g.restore();
    if (i % 3 === 0) {
      g.fillStyle = '#b8a040';
      g.beginPath();
      g.arc(px + side * 8 * u, py, 6 * u, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

export function anemoneShape(g, x, base, s, t, i, color) {
  g.save();
  g.translate(x, base);
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = s * 0.17;
  for (let k = 0; k < 11; k++) {
    const a = -Math.PI / 2 + (k / 10 - 0.5) * 2.4;
    const len = s * 1.6;
    const wob = Math.sin(t * 1.8 + k + i) * 0.16;
    g.beginPath();
    g.moveTo(0, -s * 0.5);
    g.quadraticCurveTo(Math.cos(a + wob) * len * 0.6, -s * 0.5 + Math.sin(a + wob) * len * 0.6, Math.cos(a - wob) * len, -s * 0.5 + Math.sin(a - wob) * len);
    g.stroke();
    g.fillStyle = '#fff3f7';
    g.beginPath();
    g.arc(Math.cos(a - wob) * len, -s * 0.5 + Math.sin(a - wob) * len, s * 0.12, 0, TAU);
    g.fill();
  }
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(0, -s * 0.25, s * 0.55, s * 0.45, 0, 0, TAU);
  g.fill();
  g.restore();
}

export function flower(g, x, y, s, t, i) {
  if (s < 0.5) return;
  g.save();
  g.translate(x, y + Math.sin(t + i) * 3);
  g.fillStyle = ['#ffd27a', '#ffa8d2', '#a8e8ff'][i % 3];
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

function drawTube(g, L, tube, flow, travel) {
  const { u } = L;
  const w = 46 * u;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(200,240,255,0.22)';
  g.lineWidth = w;
  strokePath(g, tube.pts);
  g.strokeStyle = 'rgba(70,215,255,0.55)';
  g.lineWidth = w * 0.56;
  strokePath(g, tube.pts);
  g.setLineDash([22 * u, 54 * u]);
  g.lineDashOffset = -flow;
  g.strokeStyle = 'rgba(200,250,255,0.75)';
  g.lineWidth = w * 0.18;
  strokePath(g, tube.pts);
  g.setLineDash([6 * u, 90 * u]);
  g.lineDashOffset = -flow * 1.3 - 40 * u;
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = w * 0.12;
  strokePath(g, tube.pts);
  g.setLineDash([]);
  if (travel && travel.s != null && travel.s >= 0 && travel.s <= 1) {
    const p = tube.at(travel.s);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.a);
    const stretch = 1 + (travel.speed || 1) * 0.5;
    const bg = g.createRadialGradient(-6 * u, -6 * u, 2 * u, 0, 0, 24 * u * stretch);
    bg.addColorStop(0, '#d8fbff');
    bg.addColorStop(0.5, '#3cc4fa');
    bg.addColorStop(1, '#1b66d6');
    g.fillStyle = bg;
    g.shadowColor = 'rgba(95,227,255,0.95)';
    g.shadowBlur = 26 * u;
    g.beginPath();
    g.ellipse(0, 0, 22 * u * stretch, 15 * u, 0, 0, TAU);
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#0b1630';
    for (const ey of [-5, 5]) {
      g.beginPath();
      g.ellipse(10 * u, ey * u, 2.4 * u, 3.2 * u, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 3 * u;
  g.save();
  g.translate(-w * 0.3, 0);
  strokePath(g, tube.pts.slice(0, -14));
  g.restore();
  for (let s = 0.12; s < 0.9; s += 0.2) {
    const p = tube.at(s);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.a);
    const cg = g.createLinearGradient(0, -w * 0.62, 0, w * 0.62);
    cg.addColorStop(0, '#8a6328');
    cg.addColorStop(0.45, '#f6d38f');
    cg.addColorStop(1, '#8a6328');
    g.fillStyle = cg;
    g.fillRect(-7 * u, -w * 0.62, 14 * u, w * 1.24);
    g.restore();
  }
  const nx = L.nozzleX;
  const ny = L.nozzleTop;
  const ng = g.createLinearGradient(nx - 44 * u, 0, nx + 44 * u, 0);
  ng.addColorStop(0, '#7a5520');
  ng.addColorStop(0.4, '#f6d38f');
  ng.addColorStop(1, '#7a5520');
  g.fillStyle = ng;
  g.beginPath();
  g.moveTo(nx - w * 0.6, ny - 6 * u);
  g.lineTo(nx + w * 0.6, ny - 6 * u);
  g.lineTo(nx + 44 * u, ny + 64 * u);
  g.lineTo(nx - 44 * u, ny + 64 * u);
  g.closePath();
  g.fill();
  g.fillStyle = '#5b3d14';
  g.beginPath();
  g.ellipse(nx, ny + 66 * u, 46 * u, 10 * u, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(95,227,255,0.85)';
  g.beginPath();
  g.ellipse(nx, ny + 66 * u, 36 * u, 6 * u, 0, 0, TAU);
  g.fill();
  // the stand the nozzle sits on
  g.fillStyle = '#6b5a44';
  g.fillRect(nx - 10 * u, ny + 70 * u, 20 * u, L.ground - ny - 50 * u);
  g.fillStyle = 'rgba(70,50,30,0.25)';
  g.beginPath();
  g.ellipse(nx, L.ground + 22 * u, 60 * u, 10 * u, 0, 0, TAU);
  g.fill();
  g.save();
  g.translate(nx + w * 0.78, ny + 18 * u);
  g.rotate(flow * 0.002);
  g.strokeStyle = '#c4433a';
  g.lineWidth = 5 * u;
  g.beginPath();
  g.arc(0, 0, 14 * u, 0, TAU);
  g.stroke();
  for (let k = 0; k < 4; k++) {
    g.rotate(Math.PI / 2);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(14 * u, 0);
    g.stroke();
  }
  g.restore();
  g.restore();
}

export function surface(g, L, t, o, u) {
  const { W } = L;
  const y0 = L.surfaceY;
  const chop = o.chop ?? 1 + (o.kind === 'storm' ? 2 : o.kind === 'rain' ? 0.8 : 0);
  const wave = (x) => y0 + Math.sin(x * 0.01 + t * 1.3) * 3 * u * chop + Math.sin(x * 0.027 - t * 1.9) * 1.5 * u * chop;
  const band = g.createLinearGradient(0, y0 - 6 * u, 0, y0 + 60 * u);
  band.addColorStop(0, `rgba(220,248,255,${0.5 - o.dark * 0.28})`);
  band.addColorStop(1, 'rgba(220,248,255,0)');
  g.fillStyle = band;
  g.beginPath();
  g.moveTo(0, y0 + 60 * u);
  for (let x = 0; x <= W + 10; x += 10 * u) g.lineTo(x, wave(x));
  g.lineTo(W, y0 + 60 * u);
  g.closePath();
  g.fill();
  g.strokeStyle = `rgba(255,255,255,${0.7 - o.dark * 0.35})`;
  g.lineWidth = 2.5 * u;
  g.beginPath();
  for (let x = 0; x <= W + 10; x += 10 * u) {
    if (x === 0) g.moveTo(x, wave(x));
    else g.lineTo(x, wave(x));
  }
  g.stroke();
}
