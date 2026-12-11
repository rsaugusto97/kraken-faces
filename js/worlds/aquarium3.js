// The water world v3: Drip's desktop home in his own cute 2D style, laid out after the
// concept art. A sand floor that recedes into blue fog, rock spires fading into the
// distance, a bubbly coral arch on the right, a brass tap where Drip arrives (its
// coolant fills a glowing pool that feeds his garden), a reading stone, a clamshell bed
// and a signpost for his notice board. Soft foreground plants frame the corners.
//
// Everything is rounded shapes with soft light from above: lit tops, shaded undersides,
// a hint of rim light. Still parts are painted once per size into cached layers; the
// lighting effects (light shafts, caustics, glow) come from a WebGL pass on top.

import { TAU, clamp, hex, mix, rgb, rng, smoothstep } from '../util.js';
import { createView, outside } from './common.js';
import { drawFish, drawMinnow, drawTurtle, drawJelly, glow, flower, surface } from './aquarium2.js';

const C = {
  dayTop: hex('#7fdcf2'), dayMid: hex('#35a9d6'), dayDeep: hex('#1a6fa8'),
  nightTop: hex('#16306a'), nightDeep: hex('#050f2c'), stormTop: hex('#5d8299'),
  dusk: hex('#ffb3a0'), fog: hex('#62bfe0'),
  sandNear: hex('#f2d9a8'), sandFar: hex('#9fd6e2'),
  rockLight: '#d9e6df', rockMid: '#8eaaa6', rockDark: '#4a6670',
};
const CORAL = {
  pink: ['#ffd1dc', '#ff8fb1', '#d9577f'],
  orange: ['#ffe0b8', '#ffa05e', '#e0663a'],
  purple: ['#ecd8ff', '#b78cf2', '#7d55c9'],
  teal: ['#d2fff4', '#5fd9c2', '#2a9c8e'],
  gold: ['#fff1c0', '#ffd26a', '#e0a63a'],
};

function makeLayer(W, H, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * dpr));
  c.height = Math.max(1, Math.round(H * dpr));
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, g };
}

const R0 = rng(5);
const between = (a, b) => a + R0() * (b - a);

// ---------- building blocks in the cute style ----------

/** A soft lit ball: the unit everything bubbly is made of (rocks, coral, plants). */
function ball(g, x, y, r, [hi, mid, lo], fog = 0, fogCol = null) {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.08, x, y, r * 1.05);
  gr.addColorStop(0, fogCol ? rgb(mix(hex(hi), fogCol, fog)) : hi);
  gr.addColorStop(0.5, fogCol ? rgb(mix(hex(mid), fogCol, fog)) : mid);
  gr.addColorStop(1, fogCol ? rgb(mix(hex(lo), fogCol, fog)) : lo);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

/** Contact shadow on the sand. */
function shadow(g, x, y, w, h, a = 0.22) {
  const sg = g.createRadialGradient(x, y, 0, x, y, w);
  sg.addColorStop(0, `rgba(60,80,90,${a})`);
  sg.addColorStop(1, 'rgba(60,80,90,0)');
  g.save();
  g.translate(x, y);
  g.scale(1, h / w);
  g.translate(-x, -y);
  g.fillStyle = sg;
  g.beginPath();
  g.arc(x, y, w, 0, TAU);
  g.fill();
  g.restore();
}

function speckle(g, x0, y0, w, h, n, col, r, seed) {
  const r2 = rng(seed);
  g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.arc(x0 + r2() * w, y0 + r2() * h, r * (0.5 + r2()), 0, TAU);
    g.fill();
  }
}

/** Branching coral with fat rounded tips. */
function branchCoral(g, x, y, s, pal, seed, lean = 0) {
  const r = rng(seed);
  const [hi, mid, lo] = pal;
  const tips = [];
  const grow = (px, py, a, len, w, d) => {
    const qx = px + Math.cos(a) * len;
    const qy = py + Math.sin(a) * len;
    const lg = g.createLinearGradient(px, py, qx, qy);
    lg.addColorStop(0, lo);
    lg.addColorStop(1, mid);
    g.strokeStyle = lg;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(px, py);
    g.quadraticCurveTo(px + Math.cos(a + 0.4) * len * 0.5, py + Math.sin(a + 0.4) * len * 0.5, qx, qy);
    g.stroke();
    if (d <= 0) {
      tips.push([qx, qy, w * 0.75]);
      return;
    }
    grow(qx, qy, a - 0.45 - r() * 0.3, len * 0.72, w * 0.78, d - 1);
    grow(qx, qy, a + 0.4 + r() * 0.3, len * 0.72, w * 0.78, d - 1);
  };
  grow(x, y, -Math.PI / 2 + lean, s * 0.42, s * 0.16, 3);
  for (const [tx, ty, tr] of tips) ball(g, tx, ty, tr, [hi, mid, mid]);
}

/** A fan coral: a soft round fan with a lattice. */
function fanCoral(g, x, y, s, pal, lean = 0) {
  const [hi, mid, lo] = pal;
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  const fg = g.createLinearGradient(0, -s, 0, 0);
  fg.addColorStop(0, hi);
  fg.addColorStop(0.6, mid);
  fg.addColorStop(1, lo);
  g.fillStyle = fg;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-s * 0.9, -s * 0.2, -s * 0.8, -s * 1.05, 0, -s);
  g.bezierCurveTo(s * 0.8, -s * 1.05, s * 0.9, -s * 0.2, 0, 0);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = s * 0.03;
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(0, -s * 0.05);
    g.quadraticCurveTo(i * s * 0.12, -s * 0.5, i * s * 0.2, -s * 0.92 + Math.abs(i) * s * 0.06);
    g.stroke();
  }
  g.restore();
}

/** A clump of bubble coral. */
function bubbleCoral(g, x, y, s, pal, seed) {
  const r = rng(seed);
  const pts = [];
  for (let i = 0; i < 9; i++) pts.push([x + (r() - 0.5) * s * 1.3, y - r() * s * 0.7, s * (0.22 + r() * 0.2)]);
  pts.sort((a, b) => a[1] - b[1]);
  for (const [px, py, pr] of pts) ball(g, px, py, pr, pal);
}

/** Tube sponges. */
function tubeSponge(g, x, y, s, pal, seed) {
  const r = rng(seed);
  const [hi, mid, lo] = pal;
  for (let k = 0; k < 3; k++) {
    const tx = x + (k - 1) * s * 0.32;
    const th = s * (0.7 + r() * 0.6);
    const tw = s * 0.14;
    const tg = g.createLinearGradient(tx - tw, 0, tx + tw, 0);
    tg.addColorStop(0, hi);
    tg.addColorStop(0.5, mid);
    tg.addColorStop(1, lo);
    g.fillStyle = tg;
    g.beginPath();
    g.moveTo(tx - tw, y);
    g.quadraticCurveTo(tx - tw * 1.1, y - th * 0.6, tx - tw * 0.95, y - th);
    g.lineTo(tx + tw * 0.95, y - th);
    g.quadraticCurveTo(tx + tw * 1.1, y - th * 0.6, tx + tw, y);
    g.fill();
    g.fillStyle = lo;
    g.beginPath();
    g.ellipse(tx, y - th, tw * 0.95, tw * 0.4, 0, 0, TAU);
    g.fill();
  }
}

/** A tuft of rounded leaves (the garden and corner plants). */
function leafTuft(g, x, y, s, col, n, spread, seed, bend = 0) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * spread + bend;
    const len = s * (0.7 + r() * 0.5);
    g.save();
    g.translate(x, y);
    g.rotate(a + Math.PI / 2);
    const lg = g.createLinearGradient(0, 0, 0, -len);
    lg.addColorStop(0, col[2]);
    lg.addColorStop(1, col[0]);
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.3, -len * 0.3, len * 0.22, -len * 0.85, 0, -len);
    g.bezierCurveTo(-len * 0.22, -len * 0.85, -len * 0.3, -len * 0.3, 0, 0);
    g.fill();
    g.restore();
  }
}

// ---------- cached layers ----------

/** The far distance: rock spires in three bands, each further one fainter in the fog. */
function paintFar(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const r = rng(13);
  const bands = [
    { fog: 0.7, n: 7, h: [0.18, 0.32], w: [40, 80], base: L.horizon + 4 * u },
    { fog: 0.5, n: 5, h: [0.22, 0.4], w: [60, 110], base: L.horizon + 14 * u },
    { fog: 0.32, n: 3, h: [0.3, 0.46], w: [80, 130], base: L.horizon + 26 * u },
  ];
  const fogCol = C.fog;
  for (const b of bands) {
    // a low ridge to stand on
    g.fillStyle = rgb(mix(hex(C.rockMid), fogCol, b.fog + 0.05));
    g.beginPath();
    g.moveTo(0, b.base + 30 * u);
    for (let x = 0; x <= W + 40; x += 40 * u) g.lineTo(x, b.base - 12 * u - Math.sin(x * 0.003 + b.fog * 9) * 14 * u);
    g.lineTo(W, b.base + 40 * u);
    g.closePath();
    g.fill();
    for (let i = 0; i < b.n; i++) {
      let x = (i + 0.2 + r() * 0.6) / b.n * W;
      // keep the middle open, the scene's breathing room
      if (Math.abs(x - W * 0.5) < W * 0.08) x += W * 0.12 * Math.sign(x - W * 0.5 || 1);
      const h = H * (b.h[0] + r() * (b.h[1] - b.h[0]));
      const w = (b.w[0] + r() * (b.w[1] - b.w[0])) * u;
      spire(g, x, b.base, w, h, b.fog, fogCol, r);
    }
  }
  return c;
}

function spire(g, x, base, w, h, fog, fogCol, r) {
  const lit = rgb(mix(hex(C.rockLight), fogCol, fog));
  const mid = rgb(mix(hex(C.rockMid), fogCol, fog));
  const dark = rgb(mix(hex(C.rockDark), fogCol, fog));
  const top = base - h;
  const lean = (r() - 0.5) * w * 0.5;
  const path = () => {
    g.beginPath();
    g.moveTo(x - w, base);
    g.bezierCurveTo(x - w * 0.8, base - h * 0.4, x - w * 0.45 + lean, top + h * 0.25, x - w * 0.18 + lean, top + w * 0.2);
    g.quadraticCurveTo(x + lean, top - w * 0.15, x + w * 0.2 + lean, top + w * 0.25);
    g.bezierCurveTo(x + w * 0.4 + lean, top + h * 0.3, x + w * 0.85, base - h * 0.35, x + w, base);
    g.closePath();
  };
  const sg = g.createLinearGradient(x - w, 0, x + w, 0);
  sg.addColorStop(0, x < g.canvas.width / 4 ? dark : lit);
  sg.addColorStop(0.5, mid);
  sg.addColorStop(1, x < g.canvas.width / 4 ? lit : dark);
  g.fillStyle = sg;
  path();
  g.fill();
  // a soft ledge or two
  g.fillStyle = 'rgba(255,255,255,0.12)';
  for (let k = 0; k < 2; k++) {
    const ly = top + h * (0.35 + k * 0.25);
    g.beginPath();
    g.ellipse(x + lean * (1 - k * 0.5), ly, w * (0.35 + k * 0.15), w * 0.07, 0, 0, TAU);
    g.fill();
  }
  // fog thickens towards the base
  const fg = g.createLinearGradient(0, top, 0, base);
  fg.addColorStop(0, rgb(fogCol, 0));
  fg.addColorStop(1, rgb(fogCol, 0.45 * (1 - fog * 0.3)));
  g.fillStyle = fg;
  path();
  g.fill();
}

/** The sand floor in perspective: misty far away, warm and soft up close. */
function paintFloor(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const y0 = L.horizon;
  const fg = g.createLinearGradient(0, y0, 0, H);
  fg.addColorStop(0, rgb(C.sandFar));
  fg.addColorStop(0.35, rgb(mix(C.sandFar, C.sandNear, 0.7)));
  fg.addColorStop(1, rgb(C.sandNear));
  g.fillStyle = fg;
  g.beginPath();
  g.moveTo(0, H);
  g.lineTo(0, y0 + 10 * u);
  for (let x = 0; x <= W + 30; x += 30 * u) g.lineTo(x, y0 - Math.sin(x * 0.0025 + 1) * 8 * u);
  g.lineTo(W, H);
  g.closePath();
  g.fill();
  // ripples: gentle curves, spaced wider and stronger as they come closer
  const r = rng(31);
  for (let i = 0; i < 22; i++) {
    const f = i / 21;
    const y = y0 + (H - y0) * (f ** 1.7) + 6 * u;
    const amp = (3 + f * 9) * u;
    const per = (0.006 - f * 0.0035) / u;
    const ph = r() * TAU;
    const a = 0.06 + f * 0.2;
    const line = (dy) => {
      g.beginPath();
      for (let x = -20; x <= W + 20; x += 14 * u) {
        const yy = y + dy + Math.sin(x * per + ph) * amp + Math.sin(x * per * 2.3 + ph * 2) * amp * 0.35;
        if (x === -20) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      g.stroke();
    };
    g.lineWidth = (1 + f * 3.5) * u;
    g.strokeStyle = `rgba(170,130,80,${a * 0.75})`;
    line(g.lineWidth * 0.9);
    g.strokeStyle = `rgba(255,250,235,${a * 1.4})`;
    line(0);
  }
  // a light pool where the sun reaches the floor (the middle of the scene)
  const lp = g.createRadialGradient(W * 0.48, H * 0.78, 0, W * 0.48, H * 0.78, W * 0.4);
  lp.addColorStop(0, 'rgba(255,250,230,0.22)');
  lp.addColorStop(1, 'rgba(255,255,240,0)');
  g.fillStyle = lp;
  g.fillRect(0, y0, W, H - y0);
  // a few smooth pebbles in small, placed groups
  const groups = [[W * 0.34, H * 0.83, 3], [W * 0.6, H * 0.88, 2], [W * 0.66, H * 0.73, 2], [W * 0.92, H * 0.8, 3], [W * 0.12, H * 0.9, 2]];
  for (const [gx, gy, n] of groups) {
    for (let k = 0; k < n; k++) {
      const px = gx + (k - n / 2) * 24 * u + r() * 8 * u;
      const py = gy + r() * 10 * u;
      const pr = (6 + r() * 8) * u * (0.6 + (py - y0) / (H - y0) * 0.6);
      shadow(g, px + pr * 0.3, py + pr * 0.5, pr * 1.4, pr * 0.45, 0.28);
      g.save();
      g.translate(px, py);
      g.scale(1, 0.72);
      ball(g, 0, 0, pr, ['#f6f8f8', '#b9c6cc', '#7f8f98']);
      g.restore();
    }
  }
  return c;
}

/** The coral arch on the right, built from soft round boulders and dressed with coral. */
function paintArch(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  // painted as if on the right, then mirrored onto the left of the screen
  g.translate(W, 0);
  g.scale(-1, 1);
  const cx = W - L.archX;
  const baseY = L.archBase;
  const rx = W * 0.15;
  const ry = H * 0.4;
  const r = rng(77);
  const rock = [C.rockLight, C.rockMid, C.rockDark];
  shadow(g, cx, baseY + 10 * u, rx * 1.6, 40 * u, 0.3);
  // boulders along the arch, from the back legs to the crown
  const pts = [];
  for (const [row, n, k] of [[1.0, 26, 1], [0.8, 22, 0.95], [1.12, 20, 0.8]]) {
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + (i / n) * Math.PI + (r() - 0.5) * 0.05;
      const x = cx + Math.cos(a) * rx * row;
      const y = baseY + Math.sin(a) * ry * row * (row > 1 ? 0.98 : 1);
      pts.push([x, y, (58 + r() * 34) * u * k]);
    }
  }
  pts.sort((p, q) => q[1] - p[1] || 0);
  // the right leg is a broad mound running off-screen
  for (let i = 0; i < 8; i++) pts.push([cx + rx + i * 60 * u, baseY - 40 * u - r() * 120 * u, (70 + r() * 40) * u]);
  for (let i = 0; i < 5; i++) pts.push([cx - rx - 40 * u + i * 30 * u, baseY - 20 * u - r() * 40 * u, (40 + r() * 20) * u]);
  // underside first (darker), then the lit body, then highlights
  for (const [x, y, rr] of pts) ball(g, x + rr * 0.15, y + rr * 0.2, rr, [C.rockMid, C.rockDark, '#3b4d5a']);
  for (const [x, y, rr] of pts) ball(g, x, y, rr * 0.9, rock);
  // the opening: blue water seen through, a soft inner shade
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.ellipse(cx, baseY, rx * 0.6, ry * 0.66, 0, Math.PI, 0);
  g.lineTo(cx + rx * 0.6, baseY + 60 * u);
  g.lineTo(cx - rx * 0.6, baseY + 60 * u);
  g.closePath();
  g.fill();
  g.restore();
  // inner shade around the opening
  g.save();
  g.beginPath();
  g.ellipse(cx, baseY, rx * 0.6, ry * 0.66, 0, Math.PI, 0);
  g.clip();
  const ig = g.createRadialGradient(cx, baseY, rx * 0.2, cx, baseY, rx * 0.66);
  ig.addColorStop(0, 'rgba(120,210,240,0)');
  ig.addColorStop(1, 'rgba(120,210,240,0.25)');
  g.fillStyle = ig;
  g.fillRect(cx - rx, baseY - ry, rx * 2, ry);
  g.restore();
  // unify the boulders into one mass: warm light on top, cool shade below
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const ug = g.createLinearGradient(0, baseY - ry * 1.2, 0, baseY + 40 * u);
  ug.addColorStop(0, 'rgba(255,245,215,0.22)');
  ug.addColorStop(0.5, 'rgba(255,255,255,0)');
  ug.addColorStop(1, 'rgba(20,50,70,0.4)');
  g.fillStyle = ug;
  g.fillRect(cx - rx * 2, baseY - ry * 1.3, W, ry * 1.5);
  g.restore();
  speckle(g, cx - rx * 1.2, baseY - ry * 1.15, rx * 2.6, ry * 1.2, 260, 'rgba(255,255,255,0.08)', 2.2 * u, 3);
  speckle(g, cx - rx * 1.2, baseY - ry * 1.15, rx * 2.6, ry * 1.2, 200, 'rgba(20,40,50,0.08)', 2.6 * u, 4);
  // moss on the crown
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (1.08 + r() * 0.84);
    const mx = cx + Math.cos(a) * rx * (1.02 + r() * 0.08);
    const my = baseY + Math.sin(a) * ry * (1.02 + r() * 0.06) + 10 * u;
    ball(g, mx, my, (10 + r() * 14) * u, ['#e6f5a8', '#9ccf6a', '#5f9a48']);
  }
  // coral crown: dense on top, lighter down the legs
  const along = (f) => {
    const a = Math.PI + f * Math.PI;
    return [cx + Math.cos(a) * rx, baseY + Math.sin(a) * ry * 1.06];
  };
  const crown = [
    [0.1, 'teal', 'bubble'], [0.2, 'pink', 'branch'], [0.3, 'orange', 'fan'], [0.38, 'purple', 'branch'],
    [0.47, 'pink', 'fan'], [0.55, 'orange', 'branch'], [0.63, 'gold', 'bubble'], [0.72, 'purple', 'fan'],
    [0.8, 'pink', 'branch'], [0.9, 'teal', 'tube'],
  ];
  crown.forEach(([f, col, kind], i) => {
    const [x, y] = along(f);
    const s = (95 + r() * 40) * u;
    const lean = (f - 0.5) * 0.9;
    if (kind === 'branch') branchCoral(g, x, y + 10 * u, s, CORAL[col], 40 + i, lean);
    else if (kind === 'fan') fanCoral(g, x, y + 12 * u, s * 0.85, CORAL[col], lean);
    else if (kind === 'bubble') bubbleCoral(g, x, y + 8 * u, s * 0.55, CORAL[col], 60 + i);
    else tubeSponge(g, x, y + 10 * u, s * 0.6, CORAL[col], 70 + i);
  });
  // around the right foot and on the mound
  branchCoral(g, cx + rx * 1.25, baseY - 150 * u, 120 * u, CORAL.orange, 91, 0.2);
  fanCoral(g, cx + rx * 1.55, baseY - 120 * u, 110 * u, CORAL.purple, 0.15);
  bubbleCoral(g, cx + rx * 0.95, baseY - 10 * u, 60 * u, CORAL.pink, 93);
  branchCoral(g, cx + rx * 1.7, baseY + 10 * u, 110 * u, CORAL.pink, 94, -0.1);
  tubeSponge(g, cx - rx * 1.05, baseY + 6 * u, 60 * u, CORAL.teal, 95);
  bubbleCoral(g, cx - rx * 0.85, baseY + 14 * u, 46 * u, CORAL.gold, 96);
  // a smaller reef on the right, behind the pipe, for balance
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const qx = W * 0.95;
  const qy = L.archBase - 10 * u;
  shadow(g, qx, qy + 30 * u, 220 * u, 30 * u, 0.25);
  const rp = [];
  for (let i = 0; i < 14; i++) rp.push([qx - 160 * u + r() * 320 * u, qy - r() * 170 * u * (1 - Math.abs(i - 7) / 9), (40 + r() * 30) * u]);
  rp.sort((p, q2) => q2[1] - p[1]);
  for (const [x, y, rr] of rp) ball(g, x + rr * 0.15, y + rr * 0.2, rr, [C.rockMid, C.rockDark, '#3b4d5a']);
  for (const [x, y, rr] of rp) ball(g, x, y, rr * 0.9, [C.rockLight, C.rockMid, C.rockDark]);
  branchCoral(g, qx - 90 * u, qy - 150 * u, 110 * u, CORAL.pink, 301, -0.2);
  fanCoral(g, qx + 40 * u, qy - 170 * u, 100 * u, CORAL.orange, 0.15);
  bubbleCoral(g, qx - 150 * u, qy - 20 * u, 50 * u, CORAL.purple, 302);
  branchCoral(g, qx + 130 * u, qy - 100 * u, 90 * u, CORAL.purple, 303, 0.2);
  return c;
}

/** Soft, out-of-focus plants and coral framing the bottom corners. */
function paintCorners(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  g.filter = `blur(${(7 * u).toFixed(1)}px)`;
  const dark = ['#3f8a8a', '#1f5a64', '#103844'];
  const darkP = ['#7a6aa8', '#4f3f80', '#2a2050'];
  bubbleCoral(g, W * 0.05, H * 1.0, 220 * u, dark, 501);
  leafTuft(g, W * 0.11, H * 1.04, 230 * u, ['#4aa890', '#2a7a6c', '#134a48'], 7, 1.4, 502, -0.2);
  ball(g, W * 0.17, H * 1.02, 60 * u, darkP);
  bubbleCoral(g, W * 0.985, H * 1.02, 180 * u, dark, 503);
  leafTuft(g, W * 0.95, H * 1.06, 200 * u, ['#4aa890', '#2a7a6c', '#134a48'], 8, 1.3, 504, 0.2);
  ball(g, W * 0.9, H * 1.04, 50 * u, darkP);
  g.filter = 'none';
  return c;
}

// ---------- props ----------

function readingStone(g, x, y, s) {
  shadow(g, x, y + 8 * s, 150 * s, 24 * s, 0.3);
  g.save();
  g.translate(x, y);
  const side = g.createLinearGradient(0, -30 * s, 0, 30 * s);
  side.addColorStop(0, '#8c9aa4');
  side.addColorStop(1, '#4d5d69');
  g.fillStyle = side;
  g.beginPath();
  g.ellipse(0, 4 * s, 140 * s, 36 * s, 0, 0, TAU);
  g.fill();
  const top = g.createRadialGradient(-30 * s, -20 * s, 4 * s, 0, -10 * s, 140 * s);
  top.addColorStop(0, '#dfe6ea');
  top.addColorStop(1, '#93a3ad');
  g.fillStyle = top;
  g.beginPath();
  g.ellipse(0, -10 * s, 132 * s, 28 * s, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(120,180,110,0.7)';
  for (const [mx, my, mr] of [[-90, -8, 16], [-70, -14, 11], [96, -6, 13], [80, 8, 9]]) {
    g.beginPath();
    g.ellipse(mx * s, my * s, mr * s, mr * 0.45 * s, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}

function clamBed(g, x, y, s, t, open) {
  shadow(g, x, y + 6 * s, 150 * s, 26 * s, 0.3);
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  // the lid, standing open behind
  g.save();
  g.translate(0, -22);
  g.rotate(-0.06 * (1 - open));
  g.scale(1, 0.4 + 0.6 * open);
  const lid = g.createRadialGradient(0, -60, 10, 0, -40, 140);
  lid.addColorStop(0, '#fff8f4');
  lid.addColorStop(0.6, '#f3d6e2');
  lid.addColorStop(1, '#c99ab4');
  g.fillStyle = lid;
  g.beginPath();
  g.moveTo(-118, 0);
  for (let i = 0; i <= 9; i++) {
    const a = Math.PI + (i / 9) * Math.PI;
    g.quadraticCurveTo(Math.cos(a - 0.17) * 132, Math.sin(a - 0.17) * 150, Math.cos(a) * 120, Math.sin(a) * 140);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(170,110,150,0.35)';
  g.lineWidth = 4;
  for (let i = 1; i < 9; i++) {
    const a = Math.PI + (i / 9) * Math.PI;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * 112, Math.sin(a) * 130);
    g.stroke();
  }
  g.restore();
  // the base shell and a cushion
  const base = g.createLinearGradient(0, -30, 0, 30);
  base.addColorStop(0, '#f6dfe8');
  base.addColorStop(1, '#b98aa6');
  g.fillStyle = base;
  g.beginPath();
  g.ellipse(0, 0, 128, 34, 0, 0, Math.PI);
  g.lineTo(-128, -6);
  g.quadraticCurveTo(0, -30, 128, -6);
  g.fill();
  const cush = g.createRadialGradient(-20, -26, 4, 0, -18, 100);
  cush.addColorStop(0, '#ffc2d4');
  cush.addColorStop(1, '#d96f96');
  g.fillStyle = cush;
  g.beginPath();
  g.ellipse(-6, -18, 96, 20, 0, 0, TAU);
  g.fill();
  // the pearl
  const pg = g.createRadialGradient(78, -34, 2, 82, -28, 16);
  pg.addColorStop(0, '#ffffff');
  pg.addColorStop(1, '#d8cfe8');
  g.fillStyle = pg;
  g.beginPath();
  g.arc(82, -28, 14, 0, TAU);
  g.fill();
  g.restore();
}

function signpost(g, x, y, s) {
  shadow(g, x, y + 4 * s, 40 * s, 8 * s, 0.3);
  g.save();
  g.translate(x, y);
  const wood = (x0, y0, w, h) => {
    const wg = g.createLinearGradient(0, y0, 0, y0 + h);
    wg.addColorStop(0, '#d9a86a');
    wg.addColorStop(1, '#9b6a3a');
    g.fillStyle = wg;
    g.beginPath();
    g.roundRect(x0, y0, w, h, 6 * s);
    g.fill();
  };
  wood(-7 * s, -150 * s, 14 * s, 150 * s);
  wood(-58 * s, -150 * s, 116 * s, 64 * s);
  g.strokeStyle = 'rgba(90,55,25,0.35)';
  g.lineWidth = 2 * s;
  g.beginPath();
  g.moveTo(-50 * s, -118 * s);
  g.lineTo(50 * s, -118 * s);
  g.stroke();
  g.restore();
}

/** The glass pipe from the cooler: down from the surface, round a brass elbow, out of a
 *  brass mouth. Coolant streams through it (faster when the PC works harder) and Drip
 *  rides it as a squished glowing blob. */
function drawPipe(g, L, flow, travel) {
  const { u } = L;
  const x = L.pipeX;
  const ey = L.elbowY;
  const w = 58 * u;
  const rr = 60 * u;
  const path = () => {
    g.beginPath();
    g.moveTo(x, -60 * u);
    g.lineTo(x, ey - rr);
    g.quadraticCurveTo(x, ey, x - rr, ey);
    g.lineTo(L.mouth.x + 20 * u, ey);
  };
  shadow(g, x - 60 * u, L.ground + 6 * u, 150 * u, 16 * u, 0.22);
  // a brass stand holding the elbow up off the sand
  const bg = g.createLinearGradient(x - 40 * u, 0, x - 10 * u, 0);
  bg.addColorStop(0, '#7a5520');
  bg.addColorStop(0.45, '#f6d38f');
  bg.addColorStop(1, '#7a5520');
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(x - 34 * u, ey + 10 * u, 18 * u, L.ground - ey - 10 * u, 6 * u);
  g.fill();
  g.beginPath();
  g.ellipse(x - 25 * u, L.ground, 34 * u, 10 * u, 0, 0, TAU);
  g.fill();
  g.save();
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(210,245,255,0.3)';
  g.lineWidth = w;
  path();
  g.stroke();
  g.strokeStyle = 'rgba(80,220,255,0.6)';
  g.lineWidth = w * 0.58;
  path();
  g.stroke();
  g.setLineDash([24 * u, 50 * u]);
  g.lineDashOffset = -flow;
  g.strokeStyle = 'rgba(210,252,255,0.8)';
  g.lineWidth = w * 0.18;
  path();
  g.stroke();
  g.setLineDash([6 * u, 80 * u]);
  g.lineDashOffset = -flow * 1.3 - 30 * u;
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = w * 0.12;
  path();
  g.stroke();
  g.setLineDash([]);
  if (travel && travel.s != null && travel.s >= 0 && travel.s <= 1) {
    const L2 = { ...L };
    const down = ey + 60 * u;
    const along = x - L.mouth.x;
    const d = travel.s * (down + along);
    const p = d < down ? { x, y: -60 * u + d, a: Math.PI / 2 } : { x: x - (d - down), y: ey, a: Math.PI };
    void L2;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.a);
    const st = 1 + (travel.speed || 1) * 0.5;
    const dg = g.createRadialGradient(-6 * u, -6 * u, 2 * u, 0, 0, 24 * u * st);
    dg.addColorStop(0, '#d8fbff');
    dg.addColorStop(0.5, '#3cc4fa');
    dg.addColorStop(1, '#1b66d6');
    g.fillStyle = dg;
    g.shadowColor = 'rgba(95,227,255,0.95)';
    g.shadowBlur = 26 * u;
    g.beginPath();
    g.ellipse(0, 0, 21 * u * st, 14 * u, 0, 0, TAU);
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#0b1630';
    for (const ey2 of [-5, 5]) {
      g.beginPath();
      g.ellipse(9 * u, ey2 * u, 2.3 * u, 3.1 * u, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  // glass highlight
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 3 * u;
  g.beginPath();
  g.moveTo(x - w * 0.3, -60 * u);
  g.lineTo(x - w * 0.3, ey - rr);
  g.stroke();
  g.restore();
  // brass collars and the mouth
  const collar = (cx, cy, vertical) => {
    const cg = vertical ? g.createLinearGradient(cx - w * 0.62, 0, cx + w * 0.62, 0) : g.createLinearGradient(0, cy - w * 0.62, 0, cy + w * 0.62);
    cg.addColorStop(0, '#8a6328');
    cg.addColorStop(0.45, '#f6d38f');
    cg.addColorStop(1, '#8a6328');
    g.fillStyle = cg;
    g.beginPath();
    if (vertical) g.roundRect(cx - w * 0.62, cy - 7 * u, w * 1.24, 14 * u, 4 * u);
    else g.roundRect(cx - 7 * u, cy - w * 0.62, 14 * u, w * 1.24, 4 * u);
    g.fill();
  };
  for (const f of [0.15, 0.38, 0.62, 0.85]) collar(x, f * (ey - rr), true);
  collar(x - rr - 6 * u, ey, false);
  // the mouth: a flared brass bell opening to the left
  const mx = L.mouth.x;
  const mg = g.createLinearGradient(0, ey - 40 * u, 0, ey + 40 * u);
  mg.addColorStop(0, '#8a6328');
  mg.addColorStop(0.4, '#ffe3a0');
  mg.addColorStop(1, '#7a5520');
  g.fillStyle = mg;
  g.beginPath();
  g.moveTo(mx + 34 * u, ey - w * 0.6);
  g.lineTo(mx + 34 * u, ey + w * 0.6);
  g.quadraticCurveTo(mx + 10 * u, ey + w * 0.6, mx - 6 * u, ey + 36 * u);
  g.lineTo(mx - 6 * u, ey - 36 * u);
  g.quadraticCurveTo(mx + 10 * u, ey - w * 0.6, mx + 34 * u, ey - w * 0.6);
  g.fill();
  g.fillStyle = '#2a5a70';
  g.beginPath();
  g.ellipse(mx - 6 * u, ey, 9 * u, 34 * u, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(110,230,255,0.9)';
  g.beginPath();
  g.ellipse(mx - 6 * u, ey, 6 * u, 27 * u, 0, 0, TAU);
  g.fill();
}

// ---------- the world ----------

export function createAquariumDesk() {
  const view = createView();
  let cache = null;
  const fish = [];
  let school = null;
  const bubbles = [];
  const motes = [];
  const flakes = [];
  const ripples = [];
  const pool = [];
  const puffs = [];
  const splash = [];
  const jellies = [];
  const kelps = [];
  let turtle = null;
  let turtleAt = 999;
  let flash = 0;
  let flashTimer = 6;
  let flow = 0;
  let clamOpen = 1;

  function setup(L) {
    const { W, H, u } = L;
    cache = { W, H, dpr: L.dpr, far: paintFar(L), floor: paintFloor(L), arch: paintArch(L), corners: paintCorners(L) };
    fish.length = 0;
    for (let i = 0; i < 4; i++) {
      const f = { sp: [
        { body: '#ff8a3c', belly: '#ffd2a8', fin: '#ff6a1c', stripes: '#ffffff', len: 46 },
        { body: '#2f6fe0', belly: '#7fb2ff', fin: '#16224a', tail: '#ffd23f', len: 56 },
        { body: '#ffd23f', belly: '#fff1a8', fin: '#f2b400', len: 48 },
        { body: '#c46cf0', belly: '#ffd0ff', fin: '#ffcf3f', len: 40 },
      ][i], s: between(0.9, 1.2), x: between(W * 0.2, W * 0.8), vx: between(30, 55) * u * (R0() < 0.5 ? -1 : 1), vy: 0, ph: R0() * TAU, wag: between(5, 8), flee: 0 };
      f.base = between(H * 0.25, H * 0.5);
      f.y = f.base;
      f.cruise = Math.abs(f.vx);
      f.flip = Math.sign(f.vx);
      fish.push(f);
    }
    school = { cx: W * 0.4, cy: H * 0.38, dir: 1, members: Array.from({ length: 26 }, () => ({ dx: between(-130, 130) * u, dy: between(-40, 40) * u, ph: R0() * TAU })) };
    motes.length = 0;
    for (let i = 0; i < 60; i++) motes.push({ x: R0() * W, y: R0() * H, r: between(0.8, 2.2) * u, v: between(3, 9) * u, ph: R0() * TAU });
    jellies.length = 0;
    for (let i = 0; i < 4; i++) jellies.push({ x: between(W * 0.1, W * 0.9), y: between(H * 0.2, H * 0.5), s: between(20, 34), ph: R0() * TAU, a: 0, vx: between(-8, 8) * u });
    kelps.length = 0;
    for (const [f, hh] of [[0.02, 0.62], [0.05, 0.5]]) kelps.push({ x: W * f, h: H * hh, ph: f * 40 });
  }

  const world = {
    id: 'aquarium',
    indoors: false,
    hasTube: true,

    layout(W, H, dpr = 1) {
      const u = Math.min(H / 1080, W / 1500);
      const horizon = H * 0.56;
      const ground = H * 0.79;
      const pipeX = W * 0.87;
      const elbowY = H * 0.6;
      const mouth = { x: pipeX - 120 * u, y: elbowY + 34 * u };
      return {
        u, W, H, dpr, horizon, ground, pipeX, elbowY, mouth,
        floorY: horizon,
        surfaceY: H * 0.035,
        archX: W * 0.2,
        archBase: H * 0.66,
        poolX: mouth.x - 6 * u,
        rockX: W * 0.53,
        clamX: W * 0.31,
        signX: W * 0.68,
        board: { x: W * 0.68 - 150 * u, y: H * 0.1, w: 300 * u },
        scale: 0.6 * u,
        spots: {
          hatch: { x: mouth.x - 120 * u, y: ground },
          garden: { x: mouth.x - 180 * u, y: ground },
          rock: { x: W * 0.53, y: ground - 40 * u },
          bed: { x: W * 0.31, y: ground - 24 * u },
          middle: { x: W * 0.44, y: ground + 30 * u },
          board: { x: W * 0.64, y: ground + 10 * u },
          rug: { x: W * 0.6, y: ground + 20 * u },
        },
      };
    },

    tubeAt(s) {
      // straight down from above the surface, round the elbow, out of the mouth
      const L = this._L;
      if (!L) return { x: 0, y: 0, a: 0 };
      const x = L.pipeX;
      const yTop = -60 * L.u;
      const down = L.elbowY - yTop;
      const along = x - L.mouth.x;
      const d = clamp(s) * (down + along);
      if (d < down) return { x, y: yTop + d, a: Math.PI / 2 };
      return { x: x - (d - down), y: L.elbowY, a: Math.PI };
    },

    burst(L) {
      const { u } = L;
      for (let k = 0; k < 18; k++) {
        const a = Math.PI / 2 + (R0() - 0.5) * 2.4;
        const v = between(60, 200) * u;
        splash.push({ x: L.mouth.x, y: L.mouth.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80 * u, r: between(2, 6) * u, a: 1 });
      }
    },

    back(g, env, L) {
      const { t, dt, sys } = env;
      const { W, H, u } = L;
      this._L = L;
      if (!cache || cache.W !== W || cache.H !== H || cache.dpr !== L.dpr) setup(L);
      const o = outside(env);
      L.o = o;
      L.events = [];
      L.lookAt = null;
      const drip = env.drip || null;
      const dripHere = !!(drip && drip.visible);
      const grey = clamp(o.cover * 0.3 + (o.kind === 'storm' ? 0.4 : 0) + (o.kind === 'fog' ? 0.35 : 0) + (o.kind === 'rain' ? 0.15 : 0), 0, 0.75);
      const day = 1 - o.dark;

      // water
      let top = mix(mix(C.dayTop, C.stormTop, grey), C.nightTop, o.dark);
      top = mix(top, C.dusk, o.dusk * 0.45 * day);
      const mid = mix(mix(C.dayMid, C.stormTop, grey * 0.6), mix(C.nightTop, C.nightDeep, 0.4), o.dark);
      const deep = mix(mix(C.dayDeep, C.dusk, o.dusk * 0.15 * day), C.nightDeep, o.dark);
      const wg = g.createLinearGradient(0, 0, 0, H);
      wg.addColorStop(0, rgb(top));
      wg.addColorStop(0.5, rgb(mid));
      wg.addColorStop(1, rgb(deep));
      g.fillStyle = wg;
      g.fillRect(0, 0, W, H);
      // a bright glow where the light comes in, top middle
      const lg = g.createRadialGradient(W * 0.5, -H * 0.1, 0, W * 0.5, -H * 0.1, H * 0.9);
      lg.addColorStop(0, `rgba(235,255,255,${0.55 * day * (1 - grey * 0.7)})`);
      lg.addColorStop(1, 'rgba(235,255,255,0)');
      g.fillStyle = lg;
      g.fillRect(0, 0, W, H);

      // the sky, as a bright wobbly band above the surface
      g.save();
      g.beginPath();
      g.rect(0, 0, W, L.surfaceY + 2 * u);
      g.clip();
      g.filter = `blur(${(4 * u).toFixed(1)}px)`;
      view.draw(g, env, 0, -L.surfaceY * 4, W, L.surfaceY * 6 + W * 0.02, 200);
      g.filter = 'none';
      g.restore();

      // distance
      g.save();
      g.globalAlpha = 1 - o.dark * 0.55;
      g.drawImage(cache.far, 0, 0, W, H);
      g.restore();

      // the school of tiny fish far away, and the turtle
      const sc = school;
      sc.cx += sc.dir * 26 * u * dt;
      if (sc.cx > W * 0.7) sc.dir = -1;
      if (sc.cx < W * 0.3) sc.dir = 1;
      g.save();
      g.globalAlpha = 0.55 * (1 - o.dark * 0.6);
      for (const k of sc.members) {
        const x = sc.cx + k.dx + Math.sin(t * 0.9 + k.ph) * 10 * u;
        const y = sc.cy + k.dy + Math.cos(t * 1.2 + k.ph) * 6 * u;
        drawMinnow(g, x, y, sc.dir, 7 * u, t, k.ph);
      }
      g.restore();

      turtleAt -= dt;
      if (!turtle && turtleAt <= 0) turtle = { x: W + 200 * u, y: H * 0.42, dir: -1, waved: false };
      if (turtle) {
        turtle.x += turtle.dir * 34 * u * dt;
        const ty = turtle.y + Math.sin(t * 0.6) * 12 * u;
        g.save();
        g.globalAlpha = 0.85;
        drawTurtle(g, turtle.x, ty, 0.95 * u, turtle.dir, t);
        g.restore();
        if (dripHere && !turtle.waved && Math.abs(turtle.x - drip.x) < 260 * u) {
          turtle.waved = true;
          L.events.push('wave');
        }
        if (dripHere && Math.abs(turtle.x - drip.x) < 600 * u) L.lookAt = { x: turtle.x, y: ty };
        if (turtle.x < -260 * u) {
          turtle = null;
          turtleAt = between(100, 220);
        }
      }

      // the floor, the arch
      g.drawImage(cache.floor, 0, 0, W, H);
      g.drawImage(cache.arch, 0, 0, W, H);

      // tall kelp at the edges, swaying
      for (const k of kelps) kelp(g, k.x, H + 20 * u, k.h, t, k.ph, u, o.dark);

      // the signpost and the clam bed
      signpost(g, L.signX, L.ground - 30 * u, 1.05 * u);
      const napping = drip && drip.doing === 'nap';
      clamOpen += ((napping ? 0.75 : 1) - clamOpen) * Math.min(1, dt);
      clamBed(g, L.clamX, L.ground - 4 * u, 0.95 * u, t, clamOpen);
      readingStone(g, L.rockX, L.ground - 6 * u, 0.85 * u);

      // the tap, its coolant pool and Drip's garden around it
      const load = sys && sys.cpuLoad != null ? sys.cpuLoad : 0.25;
      flow += dt * (90 + load * 260) * u;
      const px = L.poolX - 20 * u;
      const py = L.ground + 8 * u;
      // the pool glows
      g.save();
      g.globalCompositeOperation = 'lighter';
      glow(g, px, py, 110 * u, `rgba(90,220,255,${0.35 + o.dark * 0.3})`);
      g.restore();
      const pg = g.createRadialGradient(px, py, 0, px, py, 70 * u);
      pg.addColorStop(0, 'rgba(200,250,255,0.95)');
      pg.addColorStop(0.6, 'rgba(90,215,250,0.85)');
      pg.addColorStop(1, 'rgba(60,170,230,0)');
      g.fillStyle = pg;
      g.save();
      g.translate(px, py);
      g.scale(1, 0.3);
      g.beginPath();
      g.arc(0, 0, 70 * u, 0, TAU);
      g.fill();
      g.restore();
      if (R0() < dt * 3) pool.push({ r: 6 * u, a: 0.7 });
      g.strokeStyle = 'rgba(230,252,255,0.8)';
      g.lineWidth = 1.6 * u;
      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.r += dt * 30 * u;
        p.a -= dt * 0.6;
        if (p.a <= 0) {
          pool.splice(i, 1);
          continue;
        }
        g.globalAlpha = p.a;
        g.beginPath();
        g.ellipse(px, py, p.r, p.r * 0.3, 0, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      // garden: rounded plants and flowers around the pool
      const grow = env.home ? env.home.garden : 0.6;
      const sway = (i) => Math.sin(t * 1.2 + i) * 0.08 + (dripHere && drip.moving ? Math.sign(px - drip.x) * Math.exp(-(((px - drip.x) / (140 * u)) ** 2)) * 0.25 : 0);
      const gs = 0.6 + grow * 0.6;
      leafTuft(g, px - 90 * u, py + 4 * u, 70 * u * gs, ['#a8f0b0', '#56c27a', '#2a7a4c'], 5, 1.2, 201, sway(1));
      bubbleCoral(g, px - 50 * u, py + 18 * u, 40 * u * gs, CORAL.purple, 202);
      leafTuft(g, px + 80 * u, py + 10 * u, 60 * u * gs, ['#c8f5a0', '#7cc85a', '#3a7a2c'], 5, 1.1, 203, sway(2));
      bubbleCoral(g, px + 40 * u, py + 22 * u, 34 * u * gs, CORAL.pink, 204);
      leafTuft(g, px - 10 * u, py + 26 * u, 46 * u * gs, ['#a8f0d8', '#4fc2a0', '#2a7a6c'], 4, 1.0, 205, sway(3));
      if (grow > 0.5) {
        const bloom = smoothstep(0.5, 0.9, grow);
        flower(g, px - 92 * u, py - 50 * u * gs, 12 * u * bloom, t, 0);
        flower(g, px + 82 * u, py - 40 * u * gs, 11 * u * bloom, t, 1);
        flower(g, px - 8 * u, py - 18 * u * gs, 9 * u * bloom, t, 2);
      }
      drawPipe(g, L, flow, env.travel);
      // a soft stream of coolant spilling out of the mouth into the pool
      const sx = L.mouth.x - 8 * u;
      const sy0 = L.mouth.y - 20 * u;
      const sy1 = py - 2 * u;
      const sg = g.createLinearGradient(0, sy0, 0, sy1);
      sg.addColorStop(0, 'rgba(160,240,255,0.9)');
      sg.addColorStop(1, 'rgba(120,225,255,0.5)');
      g.fillStyle = sg;
      g.beginPath();
      g.moveTo(sx, sy0 - 12 * u);
      g.quadraticCurveTo(sx - 30 * u, sy0, sx - 22 * u, sy1);
      g.lineTo(sx - 2 * u, sy1);
      g.quadraticCurveTo(sx - 8 * u, sy0 + 10 * u, sx, sy0 + 14 * u);
      g.closePath();
      g.fill();
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 3 * u;
      g.setLineDash([10 * u, 18 * u]);
      g.lineDashOffset = -flow * 0.8;
      g.beginPath();
      g.moveTo(sx - 4 * u, sy0 - 4 * u);
      g.quadraticCurveTo(sx - 22 * u, sy0 + 6 * u, sx - 13 * u, sy1);
      g.stroke();
      g.setLineDash([]);
      g.restore();

      // near fish
      stepFish(env, L, drip);
      for (const f of fish) drawFish(g, f, t, u, 0);
      if (dripHere && !L.lookAt) {
        let best = null;
        let bd = 520 * u;
        for (const f of fish) {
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
          const a = Math.PI + R0() * Math.PI;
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
        g.fillStyle = `rgba(250,240,220,${p.a})`;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, TAU);
        g.fill();
      }
    },

    front(g, env, L) {
      const { t, dt } = env;
      const { W, H, u, o } = L;
      for (let i = splash.length - 1; i >= 0; i--) {
        const s = splash[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 1 - dt * 3;
        s.vy = s.vy * (1 - dt * 3) + 160 * u * dt;
        s.a -= dt * 1.5;
        if (s.a <= 0) {
          splash.splice(i, 1);
          continue;
        }
        g.fillStyle = `rgba(170,245,255,${s.a * 0.85})`;
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, TAU);
        g.fill();
      }
      // bubbles: from the pool, the arch, the clam
      if (R0() < dt * 2.5) bubbles.push({ x: L.poolX - 20 * u + between(-30, 30) * u, y: L.ground, r: between(2, 4.5) * u, v: between(40, 80) * u, ph: R0() * TAU });
      if (R0() < dt * 1.2) bubbles.push({ x: L.archX + between(-250, 200) * u, y: L.archBase - between(0, 300) * u, r: between(1.5, 3.5) * u, v: between(30, 60) * u, ph: R0() * TAU });
      g.lineWidth = 1.3 * u;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.ph += dt * 3;
        if (b.y < L.surfaceY + 4 * u) {
          ripples.push({ x: b.x, r: 2 * u, a: 0.5 });
          bubbles.splice(i, 1);
          continue;
        }
        const bx = b.x + Math.sin(b.ph) * 3 * u;
        g.strokeStyle = 'rgba(240,252,255,0.7)';
        g.beginPath();
        g.arc(bx, b.y, b.r, 0, TAU);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.beginPath();
        g.arc(bx - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, TAU);
        g.fill();
      }
      g.fillStyle = o.dark > 0.5 ? 'rgba(150,220,255,0.5)' : 'rgba(255,255,245,0.4)';
      for (const p of motes) {
        p.y += p.v * dt * 0.3;
        p.x += Math.sin(t * 0.3 + p.ph) * 4 * u * dt;
        if (p.y > H) {
          p.y = L.surfaceY;
          p.x = R0() * W;
        }
        g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.6 + p.ph));
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;

      // weather
      if (o.kind === 'rain' || o.kind === 'storm') {
        const n = dt * (25 + o.intensity * 80) * (W / 1920);
        for (let i = 0; i < n; i++) ripples.push({ x: R0() * W, r: 1 * u, a: 0.6 });
      }
      if (o.kind === 'snow' && R0() < dt * (6 + o.intensity * 16)) flakes.push({ x: R0() * W, y: L.surfaceY, r: between(2, 4.5) * u, v: between(12, 26) * u, ph: R0() * TAU });
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.v * dt;
        f.ph += dt;
        if (f.y > L.ground + 40 * u) {
          flakes.splice(i, 1);
          continue;
        }
        g.beginPath();
        g.arc(f.x + Math.sin(f.ph) * 10 * u, f.y, f.r, 0, TAU);
        g.fill();
      }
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

      // the soft corners, swaying a little
      g.save();
      const sw = Math.sin(t * 0.7) * 0.006;
      g.transform(1, 0, sw, 1, -sw * H, 0);
      g.globalAlpha = 0.95;
      g.drawImage(cache.corners, 0, 0, W, H);
      g.restore();

      // night: darker, with glowing coral, pool and jellyfish
      if (o.dark > 0.02) {
        g.fillStyle = `rgba(4,10,40,${0.42 * o.dark})`;
        g.fillRect(0, 0, W, H);
        g.save();
        g.globalCompositeOperation = 'lighter';
        const spots = [[0.7, 0.32, '#c08cff'], [0.78, 0.26, '#5ff0ff'], [0.86, 0.3, '#ff8fd0'], [0.93, 0.5, '#5ff0ff'], [0.64, 0.55, '#c08cff'], [0.9, 0.62, '#ff8fd0']];
        spots.forEach(([fx, fy, col], i) => {
          const a = o.dark * (0.35 + 0.25 * Math.sin(t * 1.2 + i * 1.7));
          const c = hex(col);
          glow(g, W * (1 - fx), H * fy, 90 * u, rgb(c, a));
        });
        glow(g, L.poolX - 20 * u, L.ground, 160 * u, `rgba(90,220,255,${0.45 * o.dark})`);
        glow(g, L.clamX + 74 * u, L.ground - 32 * u, 60 * u, `rgba(255,240,255,${0.4 * o.dark})`);
        g.restore();
      }
      for (const j of jellies) {
        const nightA = smoothstep(0.3, 0.8, o.dark);
        j.a += (nightA - j.a) * Math.min(1, dt * 0.5);
        j.y += Math.sin(t * 0.4 + j.ph) * 6 * u * dt;
        j.x += j.vx * dt;
        if (j.x < W * 0.05 || j.x > W * 0.95) j.vx = -j.vx;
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
    },

    boardStyle: { bg: 'rgba(8,36,60,0.5)', frame: 'rgba(210,240,255,0.3)', ink: '#f4fbff', sub: '#bfe0f2', empty: 'rgba(255,255,255,0.2)', rule: 'rgba(255,255,255,0.2)' },
  };

  function stepFish(env, L, drip) {
    const { dt } = env;
    const { W, H, u } = L;
    for (const f of fish) {
      if (drip && drip.visible && drip.landed && Math.hypot(f.x - drip.x, f.y - drip.headY) < 340 * u) {
        f.flee = 1;
        f.vx = Math.sign(f.x - drip.x || 1) * f.cruise * 3.5;
        f.vy = -90 * u;
      }
      f.flee = Math.max(0, f.flee - dt * 0.6);
      if (Math.abs(f.vx) > f.cruise) f.vx = Math.sign(f.vx) * Math.max(f.cruise, Math.abs(f.vx) - dt * 90 * u);
      f.x += f.vx * dt;
      f.vy *= 1 - dt * 1.5;
      f.base = clamp(f.base + f.vy * dt, H * 0.2, H * 0.55);
      f.y = f.base + Math.sin(env.t * 0.5 + f.ph) * 20 * u;
      f.flip += (Math.sign(f.vx) - f.flip) * Math.min(1, dt * 4);
      const m = 140 * u;
      if ((f.x > W + m && f.vx > 0) || (f.x < -m && f.vx < 0)) {
        f.vx = -Math.sign(f.vx) * f.cruise;
        f.base = between(H * 0.22, H * 0.5);
      }
    }
  }

  return world;
}

function kelp(g, x, base, h, t, ph, u, dark) {
  const seg = 12;
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    pts.push([x + Math.sin(t * 0.6 + ph + f * 2.2) * 26 * u * f, base - f * h]);
  }
  g.save();
  g.lineCap = 'round';
  const c0 = rgb(mix(hex('#5fbf8a'), hex('#1d4a50'), dark * 0.7));
  const c1 = rgb(mix(hex('#2f7a62'), hex('#0e2c34'), dark * 0.7));
  g.strokeStyle = c1;
  g.lineWidth = 8 * u;
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.stroke();
  for (let i = 1; i < seg; i++) {
    const [px, py] = pts[i];
    const side = i % 2 ? 1 : -1;
    g.save();
    g.translate(px, py);
    g.rotate(side * (0.9 + Math.sin(t * 1.1 + ph + i) * 0.15));
    const lg = g.createLinearGradient(0, 0, 0, -60 * u);
    lg.addColorStop(0, c1);
    lg.addColorStop(1, c0);
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(16 * u, -18 * u, 14 * u, -48 * u, 0, -62 * u);
    g.bezierCurveTo(-12 * u, -46 * u, -10 * u, -18 * u, 0, 0);
    g.fill();
    g.restore();
  }
  g.restore();
}
