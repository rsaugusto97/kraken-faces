// The water world v4: the cooler's close-up, opened out to the whole desktop.
//
// What works on the cooler is that Drip is the hero: big, close, in deep blue water full
// of light. So the desktop is a close shot too, like a camera with a shallow focus: Drip
// on a soft sand mound in sharp focus, the world behind him melting into blue (an arch,
// kelp, spires, all soft and fogged), blurred coral framing the corners, bokeh drifting
// past the lens. The glass pipe from the cooler comes down on the right.

import { createReefSets } from './reefsets.js';
import { nightSnow, rockSnow } from './snowpack.js';
import { seasonKelp, seasonTint, seasonWeights } from './season.js';
import { TAU, clamp, hex, mix, rgb, rng, smoothstep } from '../util.js';
import { createView, outside } from './common.js';
import { moonPhase, moonPosition } from '../astro.js';
import { drawFish, glow, surface } from './aquarium2.js';
import { ROCKS, mossyBoulder, pebbles } from './rocks.js';
import { giantKelp } from './kelp.js';
import { createSeaLife } from './sealife.js';
import { createPlayground } from './playground.js';
import { createSchool } from './school.js';
import { createCritters } from './critters.js';
import { drawGlows, drawGrassBush, paintPanoFront, paintPanoLip, paintPanoMid, panoGround, remap } from './panorama.js';
import { createCurrent, spring } from '../motion.js';
import { createReefWeather } from './reefweather.js';

const C = {
  top: hex('#5cc8f0'), mid: hex('#1f86c6'), deep: hex('#0b3d78'),
  nightTop: hex('#12306a'), nightDeep: hex('#030c26'), stormTop: hex('#33679c'),
  dusk: hex('#ff9d8a'),
};

function makeLayer(W, H, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * dpr));
  c.height = Math.max(1, Math.round(H * dpr));
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, g };
}
const R0 = rng(9);
const between = (a, b) => a + R0() * (b - a);

function ball(g, x, y, r, hi, mid, lo) {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.08, x, y, r * 1.05);
  gr.addColorStop(0, hi);
  gr.addColorStop(0.55, mid);
  gr.addColorStop(1, lo);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

/** Ribbon kelp: a slender stalk with long, wavy, tapering blades. */
function kelpStalk(g, x, base, h, u, col, leafCol, ph, sway = 0) {
  const seg = 10;
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    pts.push([x + Math.sin(ph + f * 2.2) * 34 * u * f + sway * f * f * 70 * u, base - f * h]);
  }
  g.strokeStyle = col;
  g.lineWidth = 7 * u;
  g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.stroke();
  for (let i = 2; i <= seg; i++) {
    const [px, py] = pts[i];
    const side = i % 2 ? 1 : -1;
    const len = (120 - i * 5) * u;
    const flap = Math.sin(ph * 1.7 + i * 0.9) * 0.25;
    g.save();
    g.translate(px, py);
    g.rotate(side * (1.05 + flap) + sway * 0.3);
    const lg = g.createLinearGradient(0, 0, 0, -len);
    lg.addColorStop(0, col);
    lg.addColorStop(1, leafCol);
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(-4 * u, 0);
    // a wavy ribbon: one edge rippled
    for (let k = 1; k <= 6; k++) {
      const f = k / 6;
      g.lineTo(-10 * u * (1 - f * 0.6) + Math.sin(k * 1.8 + ph) * 4 * u, -len * f);
    }
    for (let k = 6; k >= 0; k--) {
      const f = k / 6;
      g.lineTo(10 * u * (1 - f * 0.7) + Math.sin(k * 2.1 + ph * 1.3) * 5 * u, -len * f);
    }
    g.closePath();
    g.fill();
    g.restore();
  }
}

/** A soft rock formation: lumps of rounded stone, lit from above, topped with coral. */
function outcrop(g, x, base, w, h, u, seed, tint, coral) {
  const r = rng(seed);
  const lumps = [];
  for (let i = 0; i < 18; i++) {
    const f = r();
    const lx = x + (f - 0.5) * w;
    const top = base - h * Math.sin(Math.PI * clamp(0.15 + f * 0.7)) * (0.6 + r() * 0.4);
    lumps.push([lx, top + (base - top) * r() * 0.5, (0.18 + r() * 0.16) * w]);
  }
  lumps.sort((a, b) => a[1] - b[1]);
  for (const [lx, ly, lr] of lumps) ball(g, lx + lr * 0.12, ly + lr * 0.15, lr, tint[1], tint[2], tint[3]);
  for (const [lx, ly, lr] of lumps) ball(g, lx, ly, lr * 0.92, tint[0], tint[1], tint[2]);
  // a skirt down to the floor so it sits in the sand
  const fg = g.createLinearGradient(0, base - h * 0.35, 0, base);
  fg.addColorStop(0, tint[2]);
  fg.addColorStop(1, tint[3]);
  g.fillStyle = fg;
  g.beginPath();
  g.moveTo(x - w * 0.5, base + 40 * u);
  g.bezierCurveTo(x - w * 0.42, base - h * 0.3, x + w * 0.42, base - h * 0.3, x + w * 0.5, base + 40 * u);
  g.fill();
  // coral on top
  const tops = lumps.slice(0, 7);
  tops.forEach(([lx, ly, lr], i) => {
    const pal = coral[i % coral.length];
    const cx = lx + (r() - 0.5) * lr * 0.6;
    const cy = ly - lr * 0.75;
    if (i % 3 === 0) {
      // branching
      g.strokeStyle = pal[1];
      g.lineCap = 'round';
      const grow = (px, py, a, len, wd, d) => {
        const qx = px + Math.cos(a) * len;
        const qy = py + Math.sin(a) * len;
        g.lineWidth = wd;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(qx, qy);
        g.stroke();
        if (d <= 0) {
          ball(g, qx, qy, wd * 0.7, pal[0], pal[1], pal[1]);
          return;
        }
        grow(qx, qy, a - 0.5 - r() * 0.3, len * 0.72, wd * 0.8, d - 1);
        grow(qx, qy, a + 0.45 + r() * 0.3, len * 0.72, wd * 0.8, d - 1);
      };
      grow(cx, cy + lr * 0.3, -Math.PI / 2, lr * 0.55, lr * 0.16, 3);
    } else if (i % 3 === 1) {
      for (let k = 0; k < 6; k++) ball(g, cx + (r() - 0.5) * lr, cy + lr * 0.2 - r() * lr * 0.5, lr * (0.16 + r() * 0.14), pal[0], pal[1], pal[2]);
    } else {
      const fg2 = g.createLinearGradient(0, cy - lr, 0, cy + lr * 0.3);
      fg2.addColorStop(0, pal[0]);
      fg2.addColorStop(1, pal[2]);
      g.fillStyle = fg2;
      g.beginPath();
      g.moveTo(cx, cy + lr * 0.3);
      g.bezierCurveTo(cx - lr * 0.9, cy, cx - lr * 0.7, cy - lr * 1.0, cx, cy - lr * 0.95);
      g.bezierCurveTo(cx + lr * 0.7, cy - lr * 1.0, cx + lr * 0.9, cy, cx, cy + lr * 0.3);
      g.fill();
    }
  });
}

const CORALS = [
  ['#ffd0de', '#ff7fa8', '#b84876'],
  ['#ffe0c0', '#ff9a5a', '#c0602e'],
  ['#ead8ff', '#a986f0', '#6c4fbf'],
  ['#d2fff2', '#4fd0b4', '#24887a'],
  ['#fff2c0', '#ffcc55', '#c89030'],
];

/** The far world: hazy pillars and ridges fading into blue, very soft. */
function paintFar(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const r = rng(3);
  g.filter = `blur(${(10 * u).toFixed(1)}px)`;
  // three bands of pillars, each nearer one a little darker and bigger
  [[0.18, 13, 0.75, 0.32], [0.3, 9, 0.77, 0.42], [0.42, 6, 0.79, 0.5]].forEach(([a, n, by, hmax], band) => {
    g.fillStyle = `rgba(${30 - band * 6},${120 - band * 14},${178 - band * 12},${a})`;
    for (let i = 0; i < n; i++) {
      let x = (i + 0.2 + r() * 0.6) / n * W;
      if (Math.abs(x - L.X(0.48)) < W * 0.1) x += W * 0.14 * Math.sign(x - L.X(0.48) || 1);
      const h = H * (0.15 + r() * hmax);
      const w = (40 + r() * 60 + band * 20) * u;
      const lean = (r() - 0.5) * w * 0.6;
      g.beginPath();
      g.moveTo(x - w, H * by);
      g.bezierCurveTo(x - w * 0.7, H * by - h * 0.5, x - w * 0.35 + lean, H * by - h * 0.9, x + lean, H * by - h);
      g.bezierCurveTo(x + w * 0.35 + lean, H * by - h * 0.9, x + w * 0.7, H * by - h * 0.5, x + w, H * by);
      g.fill();
    }
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 30 * u) g.lineTo(x, H * by - 20 * u - Math.sin(x * 0.002 + band * 2) * 22 * u);
    g.lineTo(W, H);
    g.fill();
  });
  // a distant arch, the far landmark
  g.fillStyle = 'rgba(40,118,170,0.42)';
  g.beginPath();
  const ax = L.X(0.64);
  const ay = H * 0.78;
  g.moveTo(ax - 200 * u, ay);
  g.bezierCurveTo(ax - 190 * u, ay - 260 * u, ax + 150 * u, ay - 300 * u, ax + 210 * u, ay);
  g.lineTo(ax + 130 * u, ay);
  g.bezierCurveTo(ax + 100 * u, ay - 180 * u, ax - 90 * u, ay - 160 * u, ax - 110 * u, ay);
  g.closePath();
  g.fill();
  // a far sandy bank catching light
  const sg = g.createLinearGradient(0, H * 0.72, 0, H);
  sg.addColorStop(0, 'rgba(130,205,225,0.95)');
  sg.addColorStop(1, 'rgba(160,210,220,1)');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(0, H);
  g.lineTo(0, H * 0.79);
  g.quadraticCurveTo(W * 0.5, H * 0.73, W, H * 0.79);
  g.lineTo(W, H);
  g.fill();
  g.filter = 'none';
  return c;
}

/** Lay a snow texture: crisp white by day, crossfading to its moonlit copy after dark. */
function drawSnow(g, snow, a, dark, W, H) {
  g.save();
  g.globalAlpha = a * (1 - dark);
  if (dark < 0.99) g.drawImage(snow.day, 0, 0, W, H);
  g.globalAlpha = a * dark;
  if (dark > 0.01) g.drawImage(snow.night, 0, 0, W, H);
  g.restore();
}

/** The middle distance: rock outcrops with coral framing the sides, slightly soft. */
function paintMid(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const rockA = ['#c6e6ee', '#8fbccc', '#5e90ac', '#376688'];
  const styled = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('rocks')) !== 'old';
  g.filter = `blur(${((styled ? 1.4 : 3.5) * u).toFixed(1)}px)`;
  // big outcrop on the left, a smaller one on the right behind the pipe
  const style = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('rocks') : null;
  const paint = ROCKS[style];
  const floor = H * 0.835;
  if (!style || style === 'mossy') {
    // left: a big boulder framing the side, a tall one behind, smaller ones stepping down toward Drip
    mossyBoulder(g, L.X(0.135), floor - 6 * u, L.Wr * 0.075, H * 0.2, u, 21);
    mossyBoulder(g, L.X(0.03), floor + 10 * u, L.Wr * 0.14, H * 0.27, u, 22);
    mossyBoulder(g, L.X(0.185), floor + 6 * u, L.Wr * 0.06, H * 0.09, u, 23);
    mossyBoulder(g, L.X(0.245), floor + 4 * u, L.Wr * 0.026, H * 0.035, u, 24, { sprouts: false });
    pebbles(g, L.X(0.22), floor + 8 * u, L.Wr * 0.08, u, 25);
    // right: behind the pipe, a little smaller
    mossyBoulder(g, L.X(0.985), floor + 8 * u, L.Wr * 0.105, H * 0.2, u, 31);
    mossyBoulder(g, L.X(0.89), floor + 6 * u, L.Wr * 0.05, H * 0.075, u, 32);
    mossyBoulder(g, L.X(0.8), floor + 4 * u, L.Wr * 0.022, H * 0.03, u, 33, { sprouts: false });
    pebbles(g, L.X(0.84), floor + 8 * u, L.Wr * 0.06, u, 34);
  } else if (paint) {
    paint(g, L.X(0.07), H * 0.84, L.Wr * 0.3, H * 0.5, u, 11);
    paint(g, L.X(0.25), H * 0.84, L.Wr * 0.13, H * 0.2, u, 12);
    paint(g, L.X(0.95), H * 0.84, L.Wr * 0.2, H * 0.38, u, 13);
    paint(g, L.X(0.77), H * 0.84, L.Wr * 0.09, H * 0.13, u, 14);
  } else {
    // the earlier cloud-like outcrops, kept for comparison (?rocks=old)
    outcrop(g, L.X(0.06), H * 0.84, L.Wr * 0.3, H * 0.5, u, 11, rockA, CORALS);
    outcrop(g, L.X(0.24), H * 0.84, L.Wr * 0.14, H * 0.2, u, 12, rockA, [CORALS[3], CORALS[0], CORALS[4]]);
    outcrop(g, L.X(0.95), H * 0.84, L.Wr * 0.2, H * 0.38, u, 13, rockA, [CORALS[2], CORALS[1], CORALS[0]]);
    outcrop(g, L.X(0.76), H * 0.84, L.Wr * 0.1, H * 0.13, u, 14, rockA, [CORALS[4], CORALS[2]]);
  }
  g.filter = 'none';
  // water sits between us and the rocks: a cool haze, deeper toward the floor
  g.globalCompositeOperation = 'source-atop';
  const hz = g.createLinearGradient(0, H * 0.3, 0, H * 0.85);
  hz.addColorStop(0, `rgba(120,205,235,${styled ? 0.1 : 0.18})`);
  hz.addColorStop(1, `rgba(40,120,170,${styled ? 0.2 : 0.32})`);
  g.fillStyle = hz;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return c;
}

/** The sand mound Drip lives on, in focus. */
function paintGround(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const gy = L.groundAt;
  const sg = g.createLinearGradient(0, H * 0.72, 0, H);
  sg.addColorStop(0, '#fff1d2');
  sg.addColorStop(0.45, '#f3d9a6');
  sg.addColorStop(1, '#d9b47a');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 10 * u) g.lineTo(x, gy(x));
  g.lineTo(W, H);
  g.closePath();
  g.fill();
  // rim light along the crest
  g.strokeStyle = 'rgba(255,255,245,0.7)';
  g.lineWidth = 3 * u;
  g.beginPath();
  for (let x = 0; x <= W; x += 10 * u) (x ? g.lineTo(x, gy(x) + 1.5 * u) : g.moveTo(x, gy(x) + 1.5 * u));
  g.stroke();
  g.save();
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 10 * u) g.lineTo(x, gy(x));
  g.lineTo(W, H);
  g.clip();
  // broad dunes: a lit face and a soft shadow behind each crest, flatter as they come closer
  const dunes = [[0.06, 0.9, 0.3], [0.2, 2.3, 0.5], [0.4, 4.1, 0.8]];
  for (const [d, ph, k] of dunes) {
    const crest = (x) => gy(x) + (H - gy(x)) * d + Math.sin(x / W * 5 + ph) * 16 * u * (1 + k) + Math.sin(x / W * 13 + ph * 2) * 5 * u;
    const thick = (26 + k * 50) * u;
    // shadow below the crest
    for (let j = 0; j < 6; j++) {
      g.strokeStyle = `rgba(185,140,85,${0.06 - j * 0.008})`;
      g.lineWidth = thick * (0.3 + j * 0.2);
      g.beginPath();
      for (let x = -20 * u; x <= W + 20 * u; x += 16 * u) {
        const y = crest(x) + thick * (0.2 + j * 0.1);
        x < 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
    // the lit edge of the crest
    g.strokeStyle = 'rgba(255,250,232,0.55)';
    g.lineWidth = (2 + k * 2) * u;
    g.beginPath();
    for (let x = -20 * u; x <= W + 20 * u; x += 16 * u) {
      const y = crest(x) - 2 * u;
      x < 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
  }
  // fine ripple texture: short wavy marks, smaller and tighter toward the far edge
  const rr = rng(57);
  for (let i = 0; i < 520; i++) {
    const x = rr() * W;
    const f = Math.pow(rr(), 1.4);
    const y = gy(x) + 10 * u + f * (H - gy(x));
    const s2 = 0.35 + f * 1.4;
    const len = (14 + rr() * 22) * u * s2;
    g.strokeStyle = `rgba(190,148,95,${0.1 + f * 0.12})`;
    g.lineWidth = (1 + f * 1.6) * u;
    g.beginPath();
    g.moveTo(x - len / 2, y);
    g.quadraticCurveTo(x, y - 3 * u * s2, x + len / 2, y + 1 * u * s2);
    g.stroke();
    g.strokeStyle = `rgba(255,252,238,${0.14 + f * 0.12})`;
    g.beginPath();
    g.moveTo(x - len / 2, y - 1.6 * u * s2);
    g.quadraticCurveTo(x, y - 4.6 * u * s2, x + len / 2, y - 0.6 * u * s2);
    g.stroke();
  }
  // the near sand goes a little deeper and warmer
  const nb = g.createLinearGradient(0, H * 0.88, 0, H);
  nb.addColorStop(0, 'rgba(190,140,80,0)');
  nb.addColorStop(1, 'rgba(170,120,70,0.22)');
  g.fillStyle = nb;
  g.fillRect(0, H * 0.88, W, H * 0.12);
  g.restore();
  // soft light dapples on the sand
  g.save();
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 10 * u) g.lineTo(x, gy(x));
  g.lineTo(W, H);
  g.clip();
  const rd = rng(41);
  for (let i = 0; i < 14; i++) {
    const dx = rd() * W;
    const dy = gy(dx) + (30 + rd() * (H - gy(dx))) ;
    const dr = (60 + rd() * 140) * u;
    const dg = g.createRadialGradient(dx, dy, 0, dx, dy, dr);
    const light = i % 2 === 0;
    dg.addColorStop(0, light ? 'rgba(255,252,235,0.42)' : 'rgba(170,130,80,0.12)');
    dg.addColorStop(1, 'rgba(255,252,235,0)');
    g.fillStyle = dg;
    g.save();
    g.translate(dx, dy);
    g.scale(1, 0.35);
    g.beginPath();
    g.arc(0, 0, dr, 0, TAU);
    g.fill();
    g.restore();
  }
  // a pool of sunlight where Drip stands
  const sp = g.createRadialGradient(L.X(0.48), gy(L.X(0.48)) + 30 * u, 0, L.X(0.48), gy(L.X(0.48)) + 30 * u, 380 * u);
  sp.addColorStop(0, 'rgba(255,255,240,0.5)');
  sp.addColorStop(1, 'rgba(255,255,240,0)');
  g.fillStyle = sp;
  g.save();
  g.translate(L.X(0.48), gy(L.X(0.48)) + 30 * u);
  g.scale(1, 0.3);
  g.translate(-L.X(0.48), -(gy(L.X(0.48)) + 30 * u));
  g.fillRect(0, 0, W, H * 2);
  g.restore();
  g.restore();
  // a few things on the sand, sparse: pebbles, a spiral shell, a scallop, a sand dollar
  const shadow = (x, y, rx) => {
    g.fillStyle = 'rgba(120,85,45,0.22)';
    g.beginPath();
    g.ellipse(x + rx * 0.2, y + rx * 0.35, rx * 1.2, rx * 0.35, 0, 0, TAU);
    g.fill();
  };
  const peb = (x, dy, s) => {
    const y = gy(x) + dy;
    shadow(x, y, s);
    g.save();
    g.translate(x, y);
    g.scale(1, 0.72);
    ball(g, 0, 0, s, '#ffffff', '#c8d0d4', '#7f8e96');
    g.restore();
  };
  const spiral = (x, dy, s) => {
    const y = gy(x) + dy;
    shadow(x, y, s * 1.1);
    g.save();
    g.translate(x, y);
    g.rotate(-0.3);
    const sg2 = g.createLinearGradient(-s, -s, s, s);
    sg2.addColorStop(0, '#fff3e2');
    sg2.addColorStop(1, '#e8a78a');
    g.fillStyle = sg2;
    g.beginPath();
    g.moveTo(-s * 1.3, s * 0.2);
    g.quadraticCurveTo(-s * 0.2, -s * 1.1, s * 0.9, -s * 0.3);
    g.quadraticCurveTo(s * 1.2, s * 0.4, s * 0.2, s * 0.55);
    g.quadraticCurveTo(-s * 0.6, s * 0.6, -s * 1.3, s * 0.2);
    g.fill();
    g.strokeStyle = 'rgba(190,110,90,0.6)';
    g.lineWidth = s * 0.1;
    g.beginPath();
    for (let k = 0; k < 40; k++) {
      const a2 = k * 0.32;
      const r2 = s * 0.6 * (1 - k / 44);
      const px = s * 0.25 + Math.cos(a2) * r2;
      const py = -s * 0.05 + Math.sin(a2) * r2 * 0.75;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.stroke();
    g.restore();
  };
  const scallop = (x, dy, s, col) => {
    const y = gy(x) + dy;
    shadow(x, y, s);
    g.save();
    g.translate(x, y);
    g.scale(1, 0.8);
    const sg3 = g.createRadialGradient(0, s * 0.4, 0, 0, s * 0.4, s * 1.3);
    sg3.addColorStop(0, col[0]);
    sg3.addColorStop(1, col[1]);
    g.fillStyle = sg3;
    g.beginPath();
    g.moveTo(0, s * 0.5);
    g.arc(0, s * 0.5, s, -Math.PI * 0.95, -Math.PI * 0.05);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = s * 0.07;
    for (let k = -3; k <= 3; k++) {
      g.beginPath();
      g.moveTo(0, s * 0.45);
      g.lineTo(Math.sin(k * 0.38) * s * 0.92, s * 0.5 - Math.cos(k * 0.38) * s * 0.92);
      g.stroke();
    }
    g.restore();
  };
  const dollar = (x, dy, s) => {
    const y = gy(x) + dy;
    g.save();
    g.translate(x, y);
    g.scale(1, 0.42);
    ball(g, 0, 0, s, '#fffaf0', '#efe2c8', '#cdb994');
    g.fillStyle = 'rgba(190,160,120,0.7)';
    for (let k = 0; k < 5; k++) {
      const a2 = -Math.PI / 2 + (k / 5) * TAU;
      g.beginPath();
      g.ellipse(Math.cos(a2) * s * 0.4, Math.sin(a2) * s * 0.4, s * 0.17, s * 0.07, a2, 0, TAU);
      g.fill();
    }
    g.restore();
  };
  peb(L.X(0.31), 36 * u, 10 * u);
  peb(L.X(0.325), 46 * u, 6 * u);
  spiral(L.X(0.415), 96 * u, 26 * u);
  scallop(L.X(0.575), 62 * u, 22 * u, ['#ffe2ec', '#f59ab8']);
  peb(L.X(0.6), 64 * u, 7 * u);
  dollar(L.X(0.69), 150 * u, 36 * u);
  peb(L.X(0.22), 175 * u, 18 * u);
  scallop(L.X(0.81), 126 * u, 20 * u, ['#fff2d0', '#f2bf6a']);
  return c;
}

/** Big blurred coral and grass in the bottom corners, right in front of the lens. */
function paintFront(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  g.filter = `blur(${(14 * u).toFixed(1)}px)`;
  // bottom-left: a big kelp blade sweeping in from the corner, with a few grass blades
  const kb = g.createLinearGradient(0, H, L.X(0.16), H * 0.55);
  kb.addColorStop(0, '#3f6e2e');
  kb.addColorStop(1, '#9cc25a');
  g.fillStyle = kb;
  g.beginPath();
  g.moveTo(-40 * u, H + 30 * u);
  g.bezierCurveTo(L.X(0.02), H * 0.78, L.X(0.08), H * 0.6, L.X(0.15), H * 0.52);
  g.bezierCurveTo(L.X(0.11), H * 0.66, L.X(0.07), H * 0.82, L.X(0.06), H + 30 * u);
  g.fill();
  const blade = (x, h, lean, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x - 14 * u, H + 20 * u);
    g.quadraticCurveTo(x + lean * 0.3, H - h * 0.5, x + lean, H - h);
    g.quadraticCurveTo(x + lean * 0.3 + 10 * u, H - h * 0.5, x + 14 * u, H + 20 * u);
    g.fill();
  };
  for (let i = 0; i < 5; i++) blade(L.X(0.075) + i * 24 * u, (150 + (i % 3) * 60) * u, (i - 1) * 24 * u, i % 2 ? '#2c6f55' : '#3a8a62');
  // bottom-right: the shoulder of a mossy boulder, very close
  mossyBoulder(g, L.X(1.0), H + 120 * u, L.Wr * 0.12, H * 0.25, u, 41, { sprouts: false });
  // a shell and a pebble right at the lens
  g.save();
  g.translate(L.X(0.36), H + 4 * u);
  g.scale(1, 0.65);
  ball(g, 0, 0, 44 * u, '#ffffff', '#cdd5d9', '#808f97');
  g.restore();
  g.save();
  g.translate(L.X(0.64), H - 4 * u);
  g.scale(1.3, 0.8);
  const fs = g.createRadialGradient(0, 10 * u, 0, 0, 10 * u, 40 * u);
  fs.addColorStop(0, '#ffe8ef');
  fs.addColorStop(1, '#f09ab4');
  g.fillStyle = fs;
  g.beginPath();
  g.arc(0, 10 * u, 34 * u, Math.PI, TAU);
  g.fill();
  g.restore();
  g.filter = 'none';
  return c;
}

function drawPipe(g, L, flow, travel) {
  const { u } = L;
  const x = L.pipeX;
  const ey = L.elbowY;
  const w = 76 * u;
  const rr = 80 * u;
  const path = () => {
    g.beginPath();
    g.moveTo(x, -80 * u);
    g.lineTo(x, ey - rr);
    g.quadraticCurveTo(x, ey, x - rr, ey);
    g.lineTo(L.mouth.x + 30 * u, ey);
  };
  g.save();
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(210,245,255,0.28)';
  g.lineWidth = w;
  path();
  g.stroke();
  g.strokeStyle = 'rgba(70,215,255,0.6)';
  g.lineWidth = w * 0.6;
  path();
  g.stroke();
  g.setLineDash([36 * u, 70 * u]);
  g.lineDashOffset = -flow;
  g.strokeStyle = 'rgba(215,252,255,0.75)';
  g.lineWidth = w * 0.16;
  path();
  g.stroke();
  g.setLineDash([8 * u, 120 * u]);
  g.lineDashOffset = -flow * 1.3 - 40 * u;
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = w * 0.1;
  path();
  g.stroke();
  g.setLineDash([]);
  if (travel && travel.s != null && travel.s >= 0 && travel.s <= 1) {
    const down = ey + 80 * u;
    const along = x - L.mouth.x;
    const d = travel.s * (down + along);
    const p = d < down ? { x, y: -80 * u + d, a: Math.PI / 2 } : { x: x - (d - down), y: ey, a: Math.PI };
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.a);
    const st = 1 + (travel.speed || 1) * 0.5;
    const dg = g.createRadialGradient(-8 * u, -8 * u, 2 * u, 0, 0, 36 * u * st);
    dg.addColorStop(0, '#d8fbff');
    dg.addColorStop(0.5, '#3cc4fa');
    dg.addColorStop(1, '#1b66d6');
    g.fillStyle = dg;
    g.shadowColor = 'rgba(95,227,255,0.95)';
    g.shadowBlur = 34 * u;
    g.beginPath();
    g.ellipse(0, 0, 32 * u * st, 22 * u, 0, 0, TAU);
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#0b1630';
    for (const e of [-7, 7]) {
      g.beginPath();
      g.ellipse(14 * u, e * u, 3.4 * u, 4.6 * u, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 5 * u;
  g.beginPath();
  g.moveTo(x - w * 0.3, -80 * u);
  g.lineTo(x - w * 0.3, ey - rr);
  g.stroke();
  g.restore();
  const brass = (a, b, vertical) => {
    const bg = vertical ? g.createLinearGradient(a, 0, b, 0) : g.createLinearGradient(0, a, 0, b);
    bg.addColorStop(0, '#7a5520');
    bg.addColorStop(0.42, '#ffe3a0');
    bg.addColorStop(0.6, '#d6a24e');
    bg.addColorStop(1, '#6b4718');
    return bg;
  };
  for (const f of [0.2, 0.5, 0.8]) {
    const cy = f * (ey - rr);
    g.fillStyle = brass(x - w * 0.64, x + w * 0.64, true);
    g.beginPath();
    g.roundRect(x - w * 0.64, cy - 10 * u, w * 1.28, 20 * u, 6 * u);
    g.fill();
  }
  // the mouth: a brass bell opening to the left
  const mx = L.mouth.x;
  g.fillStyle = brass(ey - 60 * u, ey + 60 * u, false);
  g.beginPath();
  g.moveTo(mx + 54 * u, ey - w * 0.62);
  g.lineTo(mx + 54 * u, ey + w * 0.62);
  g.quadraticCurveTo(mx + 16 * u, ey + w * 0.62, mx - 8 * u, ey + 58 * u);
  g.lineTo(mx - 8 * u, ey - 58 * u);
  g.quadraticCurveTo(mx + 16 * u, ey - w * 0.62, mx + 54 * u, ey - w * 0.62);
  g.fill();
  g.fillStyle = '#1d4a62';
  g.beginPath();
  g.ellipse(mx - 8 * u, ey, 14 * u, 56 * u, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(110,230,255,0.9)';
  g.beginPath();
  g.ellipse(mx - 8 * u, ey, 9 * u, 46 * u, 0, 0, TAU);
  g.fill();
  // a brass stand into the sand
  const sx = x - 110 * u;
  const sb = L.groundAt(sx) + 14 * u;
  g.fillStyle = 'rgba(80,60,30,0.25)';
  g.beginPath();
  g.ellipse(sx, sb + 4 * u, 70 * u, 12 * u, 0, 0, TAU);
  g.fill();
  g.fillStyle = brass(sx - 14 * u, sx + 14 * u, true);
  g.beginPath();
  g.roundRect(sx - 14 * u, ey + 20 * u, 28 * u, sb - ey - 20 * u, 8 * u);
  g.fill();
  g.beginPath();
  g.ellipse(sx, sb, 46 * u, 12 * u, 0, 0, TAU);
  g.fill();
  g.fillStyle = brass(sx - 30 * u, sx + 30 * u, true);
  g.beginPath();
  g.roundRect(sx - 30 * u, ey + 16 * u, 60 * u, 16 * u, 6 * u);
  g.fill();
}

// ---- Drip's bed: a big scallop clam, lid up, a pearl-pink lining and a sponge pillow ----

function scallopPath(g, x, y, w, h, up) {
  // a fan of rounded ribs; `up` = the lid (opens upward), else the bowl (hangs down)
  const n = 9;
  const s = up ? -1 : 1;
  g.beginPath();
  g.moveTo(x - w * 0.16, y);
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1 - i / n);
    const r = 1 + 0.035 * (i % 2 ? 1 : -1);
    const px = x + Math.cos(a) * w * 0.5 * r;
    const py = y + s * Math.sin(a) * h * r;
    if (i === 0) g.lineTo(px, py);
    else {
      const a0 = Math.PI * (1 - (i - 0.5) / n);
      g.quadraticCurveTo(x + Math.cos(a0) * w * 0.54, y + s * Math.sin(a0) * h * 1.08, px, py);
    }
  }
  g.lineTo(x + w * 0.16, y);
  g.closePath();
}

// A scallop shell's face: fanned ribs that catch the light one by one, growth lines,
// a pearly sheen. Drawn inside whatever scallop outline is current (clip set by caller).
function shellFace(g, x, y, w, h, s, u, cols) {
  // base: lighter toward the hinge's far edge
  const base = g.createRadialGradient(x, y, h * 0.1, x, y, Math.max(w * 0.55, h * 1.1));
  base.addColorStop(0, cols[0]);
  base.addColorStop(0.55, cols[1]);
  base.addColorStop(1, cols[2]);
  g.fillStyle = base;
  g.fillRect(x - w, y - h * 1.3, w * 2, h * 2.6);
  // ribs: alternating light and shadow wedges fanning from the hinge
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI * (1 - i / n);
    const a1 = Math.PI * (1 - (i + 1) / n);
    const lit = i % 2 === 0;
    g.fillStyle = lit ? 'rgba(255,255,255,0.1)' : 'rgba(120,30,70,0.1)';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a0) * w * 0.6, y + s * Math.sin(a0) * h * 1.2);
    g.lineTo(x + Math.cos(a1) * w * 0.6, y + s * Math.sin(a1) * h * 1.2);
    g.closePath();
    g.fill();
  }
  // growth lines, following the outline
  g.lineWidth = 1.6 * u;
  for (let k = 1; k <= 4; k++) {
    const f = 0.28 + k * 0.16;
    g.strokeStyle = `rgba(150,50,90,${0.1 + k * 0.03})`;
    g.beginPath();
    g.ellipse(x, y, w * 0.5 * f, h * f, 0, s < 0 ? Math.PI : 0, s < 0 ? TAU : Math.PI);
    g.stroke();
  }
  // a pearly sheen drifting over it: pink to lilac to aqua
  const sh = g.createLinearGradient(x - w * 0.5, y + s * h, x + w * 0.5, y);
  sh.addColorStop(0, 'rgba(255,255,255,0)');
  sh.addColorStop(0.35, 'rgba(210,190,255,0.16)');
  sh.addColorStop(0.5, 'rgba(190,245,255,0.2)');
  sh.addColorStop(0.65, 'rgba(255,255,255,0)');
  g.fillStyle = sh;
  g.fillRect(x - w, y - h * 1.3, w * 2, h * 2.6);
}

/**
 * The top shell and the inside of the bowl (behind Drip). `open` 0 (shut) .. 1 (wide).
 * Shut, you see the domed outside of the top shell sitting on the bowl; as it opens the
 * lid lifts on its hinge and the pearly inside, pillow and pearl come into view.
 */
export function clamBack(g, x, y, u, t, { open = 1, dark = 0 } = {}) {
  const w = 300 * u;
  const h = 150 * u;
  const hinge = y - 30 * u;
  const gap = 40 * u * open; // how far the lid's lip has lifted off the bowl
  g.save();
  // its contact shadow on the sand
  const cs = g.createRadialGradient(x, hinge + 66 * u, 0, x, hinge + 66 * u, w * 0.6);
  cs.addColorStop(0, 'rgba(40,40,60,0.28)');
  cs.addColorStop(1, 'rgba(40,40,60,0)');
  g.save();
  g.translate(x, hinge + 66 * u);
  g.scale(1, 0.13);
  g.translate(-x, -(hinge + 66 * u));
  g.fillStyle = cs;
  g.fillRect(x - w * 0.6, hinge + 66 * u - w * 0.6, w * 1.2, w * 1.2);
  g.restore();
  // the lid: a dome over the seam; lifting, it rises and tips back to show its height
  const lidY = hinge - gap * 0.4;
  const lidH = h * (0.48 + 0.52 * open);
  g.save();
  scallopPath(g, x, lidY, w, lidH, true);
  g.save();
  g.shadowColor = 'rgba(60,20,40,0.25)';
  g.shadowBlur = 14 * u;
  g.shadowOffsetY = 6 * u;
  g.fillStyle = '#f6a9c4';
  g.fill();
  g.restore();
  g.clip();
  shellFace(g, x, lidY, w, lidH, -1, u, ['#ffd3e2', '#ffbcd3', '#ea8aac']);
  // a glint along its crown
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.ellipse(x - w * 0.18, lidY - lidH * 0.66, w * 0.11, lidH * 0.08, -0.45, 0, TAU);
  g.fill();
  g.restore();
  // the little "ears" either side of the hinge
  g.fillStyle = '#f19bbb';
  for (const sd of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + sd * w * 0.1, lidY);
    g.quadraticCurveTo(x + sd * w * 0.2, lidY - 10 * u, x + sd * w * 0.22, lidY + 6 * u);
    g.lineTo(x + sd * w * 0.08, lidY + 6 * u);
    g.closePath();
    g.fill();
  }
  // the scalloped lip, catching the light
  g.strokeStyle = 'rgba(255,235,244,0.75)';
  g.lineWidth = 2.5 * u;
  scallopPath(g, x, lidY, w, lidH, true);
  g.stroke();
  // inside: only as much as the gap shows
  const show = smoothstep(0.08, 0.45, open);
  if (show > 0.01) {
    g.globalAlpha = show;
    const iy = hinge + 6 * u;
    const ih = Math.max(2 * u, 34 * u * Math.min(1, open * 1.4));
    const inner = g.createRadialGradient(x, iy - ih * 0.5, 10 * u, x, iy, w * 0.5);
    inner.addColorStop(0, '#fffafc');
    inner.addColorStop(0.55, '#ffe0ec');
    inner.addColorStop(1, '#f1a6c4');
    g.fillStyle = inner;
    g.beginPath();
    g.ellipse(x, iy, w * 0.48, ih, 0, 0, TAU);
    g.fill();
    // mother-of-pearl shimmer moving across the lining
    const mp = g.createLinearGradient(x - w * 0.5 + Math.sin(t * 0.4) * w * 0.2, 0, x + w * 0.5 + Math.sin(t * 0.4) * w * 0.2, 0);
    mp.addColorStop(0, 'rgba(200,230,255,0)');
    mp.addColorStop(0.4, 'rgba(200,230,255,0.35)');
    mp.addColorStop(0.55, 'rgba(240,210,255,0.3)');
    mp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = mp;
    g.beginPath();
    g.ellipse(x, iy, w * 0.46, ih * 0.85, 0, 0, TAU);
    g.fill();
    // a sponge pillow
    g.fillStyle = '#ffe48a';
    g.beginPath();
    g.ellipse(x - w * 0.3, hinge - 2 * u, 40 * u, 20 * u * Math.min(1, open * 1.5), -0.15, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(214,160,40,0.55)';
    for (const [dx, dy] of [[-12, -4], [6, 2], [16, -6], [-2, 8]]) {
      g.beginPath();
      g.arc(x - w * 0.3 + dx * u, hinge - 2 * u + dy * u * Math.min(1, open * 1.5), 3 * u, 0, TAU);
      g.fill();
    }
    // a pearl that glows at night
    if (dark > 0.05) glow(g, x + w * 0.32, hinge, 60 * u, `rgba(255,220,240,${0.5 * dark})`);
    const pg = g.createRadialGradient(x + w * 0.32 - 4 * u, hinge - 9 * u, 1 * u, x + w * 0.32, hinge - 4 * u, 12 * u);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.6, '#fbeef3');
    pg.addColorStop(1, '#d8c4d6');
    g.fillStyle = pg;
    g.beginPath();
    g.arc(x + w * 0.32, hinge - 4 * u, 11 * u, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
  }
  g.restore();
}

/** The bowl's front (in front of Drip, so he's tucked in). */
export function clamFront(g, x, y, u) {
  const w = 300 * u;
  const h = 70 * u;
  const hinge = y - 30 * u;
  g.save();
  scallopPath(g, x, hinge, w, h, false);
  g.save();
  g.fillStyle = '#e98aae';
  g.fill();
  g.restore();
  g.save();
  g.clip();
  shellFace(g, x, hinge, w, h, 1, u, ['#ffd0e0', '#f39cbd', '#c95f86']);
  // shade toward the sand
  const sh = g.createLinearGradient(0, hinge, 0, hinge + h);
  sh.addColorStop(0, 'rgba(120,30,70,0)');
  sh.addColorStop(1, 'rgba(120,30,70,0.25)');
  g.fillStyle = sh;
  g.fillRect(x - w, hinge, w * 2, h * 1.2);
  g.restore();
  // the rim catches the light
  g.strokeStyle = 'rgba(255,235,242,0.9)';
  g.lineWidth = 4 * u;
  g.beginPath();
  g.ellipse(x, hinge + 2 * u, w * 0.49, 7 * u, 0, 0, Math.PI);
  g.stroke();
  g.restore();
}

export function createAquariumDesk(opts = {}) {
  const life = createSeaLife({ demo: !!opts.demoLife });
  const play = opts.compact ? null : createPlayground();
  const school = createSchool(opts.compact ? 22 : 56);
  const critters = opts.compact ? null : createCritters();
  let prevCur = null;
  const view = createView();
  let cache = null;
  const bokeh = [];
  const snow = [];
  const kelpLean = [];
  const kelpS = []; // springs: the near kelp sways with the water Drip pushes
  const tuftS = new Map(); // springs per plant blade
  const current = createCurrent(140); // the water's sideways flow, stirred by Drip
  const wx = createReefWeather(); // the weather above, felt from below
  const sets = createReefSets(); // each weather's set dressing (sun, hail, icicles, smoke...)
  const trail = []; // bubbles off Drip as he hops
  const rings = []; // sand rings where he lands
  const prints = [];
  let anemR = 0;
  let anemPoke = 0; // you poked the anemone: it pulls in, then blooms back
  const clown = { a: 0, r: 1, hide: 0, sp: { body: '#ff8a2a', belly: '#ffc28a', fin: '#ff6a10', stripes: '#ffffff', len: 30 }, s: 1, flip: 1, wag: 9, ph: 1.3, flee: 0, vy: 0, x: 0, y: 0 };
  const plank = [];
  const sparks = [];
  let coralR = 0;
  let clamOpen = 0.05;
  let clamYawn = 6; // seconds until the clam next cracks open for a breath
  const clamBubbles = [];
  const flakes = []; // autumn: bits of golden kelp tumbling down
  const fry = { x: 0, y: 0, dir: 1, ph: 0, n: 22 }; // spring: a school of tiny new fish

  /** What the season puts in the water: autumn's falling kelp, spring's fry. */
  function seasonLife(g, L, t, dt, o) {
    const { W, H, u } = L;
    const S = world.season || seasonWeights();
    const calm = 1 - Math.max(sets.K.storm, sets.K.heavyrain, sets.K.hail);
    // autumn: kelp bits let go and spiral slowly down
    if (S.autumn > 0.15 && flakes.length < 26 * S.autumn && Math.random() < dt * 1.5) {
      flakes.push({ x: Math.random() * W, y: -20 * u, r: Math.random() * TAU, vr: (Math.random() - 0.5) * 2, s: (0.6 + Math.random() * 0.8) * u, ph: Math.random() * TAU });
    }
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.y += 22 * u * dt;
      f.x += (Math.sin(t * 0.8 + f.ph) * 26 + 10) * u * dt;
      f.r += f.vr * dt;
      if (f.y > L.groundAt(f.x) + 10 * u) {
        flakes.splice(i, 1);
        continue;
      }
      g.save();
      g.translate(f.x, f.y);
      g.rotate(f.r);
      g.scale(f.s * (0.4 + 0.6 * Math.abs(Math.cos(t * 1.3 + f.ph))), f.s);
      g.globalAlpha = 0.85 * (1 - o.dark * 0.5);
      g.fillStyle = (f.ph * 10) % 2 > 1 ? '#d9a441' : '#b9822e';
      g.beginPath();
      g.ellipse(0, 0, 18, 6, 0, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(120,70,20,0.5)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-16, 0);
      g.lineTo(16, 0);
      g.stroke();
      g.restore();
    }
    // spring (and early summer): a shimmering school of fry wheels about mid-water
    const fryA = Math.min(1, S.spring * 1.4 + S.summer * 0.4) * calm * (1 - o.dark * 0.6);
    if (fryA > 0.03) {
      fry.ph += dt;
      if (!fry.x) fry.x = L.X(0.3);
      fry.x += fry.dir * 70 * u * dt;
      if (fry.x > L.X(0.85)) fry.dir = -1;
      if (fry.x < L.X(0.12)) fry.dir = 1;
      fry.y = H * 0.38 + Math.sin(fry.ph * 0.4) * H * 0.08;
      for (let i = 0; i < fry.n; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt(i / fry.n) * 70 * u;
        const x = fry.x + Math.cos(a + fry.ph * 0.6) * r * 1.6;
        const y = fry.y + Math.sin(a + fry.ph * 0.6) * r * 0.6;
        const glint = 0.5 + 0.5 * Math.sin(t * 6 + i);
        g.save();
        g.translate(x, y);
        g.scale(fry.dir, 1);
        g.globalAlpha = fryA;
        g.fillStyle = `rgba(${200 + 55 * glint | 0},${225 + 30 * glint | 0},255,0.9)`;
        g.beginPath();
        g.ellipse(0, 0, 7 * u, 2.6 * u, 0, 0, TAU);
        g.fill();
        g.beginPath();
        g.moveTo(-6 * u, 0);
        g.lineTo(-11 * u, -3 * u);
        g.lineTo(-11 * u, 3 * u);
        g.fill();
        g.fillStyle = '#1b2233';
        g.beginPath();
        g.arc(4 * u, -0.5 * u, 1 * u, 0, TAU);
        g.fill();
        g.restore();
      }
    }
  }
  let wasMoving = false;
  let near = null;
  const bubbles = [];
  const ripples = [];
  const puffs = [];
  const splash = [];
  const fish = [];
  let flow = 0;
  let flash = 0;
  let live = null;
  let garden = 0.6;
  const shoal = { x: 0, dir: 1 };
  let manta = null;
  let mantaAt = 4;

  function setup(L) {
    const { W, H, u } = L;
    const pm = L.pano ? paintPanoMid(L, makeLayer) : null;
    cache = { W, H, dpr: L.dpr, far: paintFar(L), mid: pm ? pm.canvas : paintMid(L), glows: pm ? pm.glows : [], lip: pm ? paintPanoLip(L, makeLayer) : null, ground: paintGround(L), front: pm ? paintPanoFront(L, makeLayer) : paintFront(L) };
    // a night copy of the rocks, cool and dim, crossfaded in after dusk
    const mn = makeLayer(W, H, L.dpr);
    mn.g.drawImage(cache.mid, 0, 0, W, H);
    mn.g.globalCompositeOperation = 'source-atop';
    mn.g.fillStyle = 'rgba(10,26,70,0.72)';
    mn.g.fillRect(0, 0, W, H);
    cache.midNight = mn.c;
    // snow lying on the rocks, made once from their own shapes
    // (painted lazily the first time it's needed: it's a per-pixel job)
    cache.midCap = null;
    cache.frontCap = null;
    shoal.x = L.X(0.6);
    live = document.createElement('canvas');
    live.width = Math.ceil(W / 4);
    live.height = Math.ceil(H / 4);
    near = document.createElement('canvas');
    near.width = Math.ceil(W / 2);
    near.height = Math.ceil(H / 2);
    plank.length = 0;
    for (let i = 0; i < 140; i++) plank.push({ x: R0() * W, y: R0() * H * 0.85, z: R0(), ph: R0() * TAU, sp: between(0.6, 2.2) });
    snow.length = 0;
    for (let i = 0; i < 160; i++) snow.push({ x: R0() * W, y: R0() * H, z: R0(), ph: R0() * TAU });
    bokeh.length = 0;
    for (let i = 0; i < 26; i++) bokeh.push({ x: R0() * W, y: R0() * H, r: between(6, 30) * u, a: between(0.05, 0.16), v: between(4, 14) * u, ph: R0() * TAU });
    fish.length = 0;
    const sp = [
      { body: '#ffd23f', belly: '#fff1a8', fin: '#f2b400', len: 50 },
      { body: '#c46cf0', belly: '#ffd0ff', fin: '#ffcf3f', len: 42 },
      { body: '#ff8a3c', belly: '#ffd2a8', fin: '#ff6a1c', stripes: '#ffffff', len: 46 },
    ];
    for (let i = 0; i < 5; i++) {
      const f = { far: i >= 2, sp: sp[i % 3], s: i >= 2 ? between(0.8, 1.0) : between(1.5, 1.9), x: between(L.X(0.2), L.X(0.8)), vx: between(30, 50) * u * (i % 2 ? 1 : -1), vy: 0, ph: R0() * TAU, wag: 6, flee: 0 };
      f.base = i >= 2 ? between(H * 0.25, H * 0.55) : between(H * 0.18, H * 0.4);
      f.y = f.base;
      f.cruise = Math.abs(f.vx);
      f.flip = Math.sign(f.vx);
      fish.push(f);
    }
  }

  const world = {
    wx,
    sets,
    reef: null,
    wantHide: false,
    chill: 0,
    id: 'aquarium',
    indoors: false,
    hasTube: true,
    layout(W, H, dpr = 1) {
      // compact: the cooler's round screen, a close-up of the same reef around Drip
      const compact = !!opts.compact;
      // the desktop is a wide landscape (?pano=0 for the old close-up): things are drawn
      // smaller and laid out in zones across the whole width, see panorama.js
      const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
      const pano = !compact && q.get('pano') !== '0';
      const zoom = +(q.get('zoom') || (pano ? 0.62 : 1));
      const u = compact ? H / 860 : Math.min(H / 1080, W / 1700) * zoom;
      const groundAt = compact
        ? (x) => H * 0.8 - Math.sin(clamp(x / W) * Math.PI) * H * 0.04 + Math.sin(x / W * 7) * 4 * u
        : pano
          ? panoGround(W, H, u)
          : (x) => H * 0.82 - Math.sin(clamp(x / W) * Math.PI) * H * 0.06 + Math.sin(x / W * 9) * 6 * u;
      // Wide screens get more reef, not a stretched one: the framing at each edge keeps its
      // 16:9 size and place, and the middle of the reef spreads out across the extra width
      const Wr = pano ? W * 0.6 : Math.min(W, (H * 16) / 9);
      const X = pano
        ? (f) => remap(f) * W
        : (f) => (f <= 0.25 ? f * Wr : f >= 0.8 ? W - (1 - f) * Wr : 0.25 * Wr + ((f - 0.25) / 0.55) * (W - 0.45 * Wr));
      const pipeX = compact ? W + 260 * u : X(0.86);
      const elbowY = groundAt(pipeX) - 190 * u;
      const mouth = { x: pipeX - 200 * u, y: elbowY };
      const spot = (fx) => ({ x: X(fx), y: groundAt(X(fx)) + 10 * u });
      const out = {
        u, W, H, dpr, groundAt, pipeX, elbowY, mouth, compact, X, Wr, pano,
        ground: groundAt(W * 0.5),
        floorY: H * 0.74,
        surfaceY: H * 0.02,
        poolX: mouth.x,
        scale: (compact ? 1.0 : 0.78) * u,
        board: { x: W * 0.03, y: H * 0.06, w: 320 * u },
        spots: {
          hatch: { x: mouth.x - 230 * u, y: groundAt(mouth.x - 230 * u) + 10 * u },
          ...(compact
            ? { middle: spot(0.45), garden: spot(0.56), rock: spot(0.36), bed: spot(0.75), board: spot(0.55), rug: spot(0.5) }
            : {
                middle: spot(0.49), garden: spot(0.62), rock: spot(0.25), bed: spot(0.345), board: spot(0.66), rug: spot(0.56),
                // places he wanders to on his own: the whole stretch of sand
                w1: spot(0.15), w2: spot(0.27), w3: spot(0.45), w4: spot(0.53), w5: spot(0.6), w6: spot(0.74),
              }),
        },
      };
      if (play) Object.assign(out.spots, play.spots(out));
      return out;
    },
    /** The places to play on the desktop (chest, vent, castle, wreck). */
    play,
    tubeAt() {
      return { x: 0, y: 0, a: 0 };
    },
    /** Something broke the surface at x: rings spread, bubbles stream down, spray drifts. */
    splash(x, L, k = 1) {
      const { u } = L;
      school.scare(x, L.surfaceY + 120 * L.u, 1.2 * k);
      if (play) for (let i = 0; i < 3; i++) play.ripples.push({ x, r: (20 + i * 26) * u, a: 0.8 - i * 0.2, v: (110 + i * 40) * k });
      for (let i = 0; i < 26 * k; i++) bubbles.push({ x: x + (R0() - 0.5) * 120 * u, y: L.surfaceY + between(20, 220) * u, r: between(2, 8) * u, v: between(30, 120) * u, ph: R0() * TAU });
    },
    burst(L) {
      const { u } = L;
      for (let k = 0; k < 24; k++) {
        const a = Math.PI + (R0() - 0.5) * 1.6;
        const v = between(80, 260) * u;
        splash.push({ x: L.mouth.x, y: L.mouth.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * u, r: between(3, 8) * u, a: 1 });
      }
    },
    /**
     * Light sources that should light Drip: [{x, y, col:'r,g,b', a, range}]. The desk paints
     * each as a glow on his facing side.
     */
    /** Testing: make something show up now (turtle, a floater...). */
    spawn(what, L) {
      if (critters && ['octopus', 'eel', 'ray'].includes(what)) return critters.show(what, L);
      if (life.spawn && life.spawn(what, L)) return;
      if (play && play.spawn) play.spawn(what, L);
    },
    /** The mouse over the water: fish get curious about it. */
    cursor: null,
    school,
    critters,
    /**
     * A click at (x, y). Returns what it touched ('clam', 'fish', 'life', 'sand', 'water')
     * after making it react.
     */
    touch(x, y, L) {
      const { u } = L;
      school.scare(x, y, 0.8);
      const b = L.spots.bed;
      if (b && Math.abs(x - b.x) < 130 * u && y > b.y - 110 * u && y < b.y + 40 * u) {
        // a tap on the shell: it opens for a look and lets out a breath of bubbles
        if (clamYawn > -0.1) clamYawn = -0.01;
        for (let k = 0; k < 14; k++) clamBubbles.push({ x: b.x + (Math.random() - 0.5) * 120 * u, y: b.y - 24 * u, r: (2 + Math.random() * 5) * u, v: (50 + Math.random() * 60) * u, ph: Math.random() * TAU });
        return 'clam';
      }
      // the pipe: knock on it (the desk calls him down it)
      const onPipe = (Math.abs(x - L.pipeX) < 46 * u && y < L.elbowY + 50 * u) || (x > L.mouth.x - 20 * u && x < L.pipeX && Math.abs(y - L.elbowY) < 50 * u);
      if (onPipe) {
        world.burst(L);
        return 'pipe';
      }
      if (Math.abs(x - L.X(0.2)) < 70 * u && y > L.groundAt(L.X(0.2)) - 110 * u && y < L.groundAt(L.X(0.2)) + 20 * u) {
        anemPoke = 1.6;
        return 'anemone';
      }
      if (critters && L.pano && critters.touch(x, y, L)) return 'life';
      if (life.touch && life.touch(x, y, L)) return 'life';
      const pt = play && play.touch(x, y, L);
      if (pt) return pt;
      let hit = null;
      for (const f of fish) {
        if (f.far || (f.vis ?? 1) < 0.3) continue;
        if (Math.hypot(f.x - x, f.y - y) < 70 * u * f.s) hit = f;
      }
      if (hit) {
        // it darts off, and so does anyone close by
        for (const f of fish) {
          const d = Math.hypot(f.x - x, f.y - y);
          if (d > 320 * u) continue;
          const away = Math.sign(f.x - x) || 1;
          f.vx = away * between(380, 520) * u * (f.far ? 0.6 : 1);
          f.vy = (Math.sign(f.y - y) || -1) * between(60, 140) * u;
          f.flee = 4;
        }
        return 'fish';
      }
      if (y > L.groundAt(x) - 25 * u) {
        // the sand: a puff and a ring, and anything nearby notices
        for (let k = 0; k < 22; k++) {
          const a = Math.PI + R0() * Math.PI;
          puffs.push({ x: x + Math.cos(a) * 20 * u, y: y - 4 * u, vx: Math.cos(a) * between(40, 160) * u, vy: Math.sin(a) * between(30, 110) * u, r: between(6, 15) * u, a: 0.5 });
        }
        rings.push({ x, y: y + 4 * u, r: 20 * u, a: 0.45 });
        current.burst(x / L.W, 0.5, 0.03);
        return 'sand';
      }
      // the open water: a swirl of bubbles
      for (let k = 0; k < 16; k++) bubbles.push({ x: x + (R0() - 0.5) * 40 * u, y: y + (R0() - 0.5) * 40 * u, r: between(2, 7) * u, v: between(60, 160) * u, ph: R0() * TAU });
      current.burst(x / L.W, 0.6, 0.04);
      return 'water';
    },
    lights(L) {
      const o = L.o || {};
      const { W, H, u } = L;
      const out = [];
      const dark = o.dark || 0;
      const K = sets.K;
      const b = wx.boltLight;
      if (b) out.push({ x: b.x, y: b.y, col: '170,210,255', a: 1.1 * b.a, range: 900 * u });
      const lure = sets.lure;
      if (lure) out.push({ x: lure.x, y: lure.y, col: '255,210,120', a: 0.9 * lure.a, range: 520 * u });
      // the sun from above (warm, gold when hot), the moon from above on clear nights
      const sunA = (1 - dark) * Math.max(K.sunny, K.uv, K.hot) * 0.28;
      if (sunA > 0.02 && L.light) out.push({ x: W * L.light.sunX, y: -200 * u, col: K.hot > 0.4 ? '255,220,140' : '255,248,225', a: sunA, range: 1e9 });
      const moonA = dark * K.nightclear * 0.6;
      if (moonA > 0.02) out.push({ x: W * sets.moonX, y: -200 * u, col: '170,200,255', a: moonA, range: 1e9 });
      // the pipe's lamp glows after dark
      if (dark > 0.05 && L.mouth) out.push({ x: L.mouth.x, y: L.mouth.y, col: '90,220,255', a: 0.6 * dark, range: 700 * u });
      void H;
      return out;
    },
    back(g, env, L) {
      const { t, dt, sys } = env;
      const { W, H, u } = L;
      if (!cache || cache.W !== W || cache.H !== H || cache.dpr !== L.dpr) setup(L);
      const o = outside(env);
      L.o = o;
      L.events = [];
      L.lookAt = null;
      const drip = env.drip;
      // ---- the water moves with him: hopping pushes it along, a landing rushes it outward ----
      if (drip && drip.visible) {
        const xn = drip.x / W;
        if (drip.vx) current.push(xn, (drip.vx / u) * dt * 0.012, 0.035);
        if (drip.landed) {
          const hit = drip.impact || 0.6;
          current.burst(xn, 1.1 * hit, 0.04);
          rings.push({ x: drip.x, y: drip.y + 6 * u, r: 30 * u, a: 0.35 * hit + 0.1 });
        }
        if (drip.airborne && Math.random() < dt * 22) {
          trail.push({ x: drip.x + (Math.random() - 0.5) * 50 * u, y: drip.y - (60 + Math.random() * 110) * u, r: (2 + Math.random() * 4) * u, vy: -(40 + Math.random() * 40) * u, ph: Math.random() * TAU, a: 0.75 });
        }
      }
      // the weather up top: rain, snow, ice, wind and lightning (thunder makes him jump)
      L.dripX = drip && drip.visible ? drip.x : null;
      for (const ev of wx.step(dt, o.w, o, L, t, current, { lat: env.settings.weather.lat ?? o.loc?.lat })) L.events.push(ev);
      L.gloom = wx.gloom;
      // lightning nearby: he wants to be safe in his clam until it's been quiet a while
      world.wantHide = wx.state.storm > 0.5 && wx.sinceStrike < 18;
      world.chill = clamp(Math.max(wx.state.ice, wx.state.bitter));
      L.wx = wx.state;
      L.shield = world.shield || null;
      sets.step(dt, o.w, o, L, t, drip, wx.state);
      world.reef = { id: sets.id, night: sets.state.night, K: sets.K };
      current.step(dt);
      const curAt = (x) => current.at(x / W);
      const grey = clamp(Math.max(o.cover * 0.3 + (o.kind === 'storm' ? 0.4 : 0) + (o.kind === 'rain' ? 0.15 : 0), wx.state.grey * 0.85), 0, 0.8);
      const day = 1 - o.dark;
      // the light of the hour: rosy at dawn, golden late in the day, moonlit blue at night;
      // the sun's beams come from the left in the morning and the right in the evening
      const hr = env.now ? env.now.getHours() + env.now.getMinutes() / 60 : 12;
      const golden = clamp(o.dusk) * day * (1 - grey * 0.6);
      // where the sun really is: east (left) in the morning, west (right) in the evening
      const morning = o.sun && o.sun.az != null ? o.sun.az < 180 : hr < 12;
      const dawnK = morning ? golden : 0;
      const eveK = morning ? 0 : golden;
      const sunX = o.sun && o.sun.az != null ? 0.12 + clamp((o.sun.az - 100) / 160) * 0.76 : 0.12 + clamp((hr - 7.5) / 9) * 0.8;
      const sunCol = [
        1 * (1 - eveK) * (1 - dawnK) * 0.85 + dawnK * 1.0 + eveK * 1.0,
        0.97 * (1 - eveK - dawnK) + dawnK * 0.8 + eveK * 0.78,
        1.0 * (1 - eveK - dawnK) + dawnK * 0.88 + eveK * 0.5,
      ];
      const mp = env.now && o.loc ? moonPosition(env.now, o.loc.lat, o.loc.lon) : null;
      const lit = env.now ? moonPhase(env.now).lit : 0.7;
      L.light = { dawnK, eveK, sunX, sunCol, moon: o.dark * sets.K.nightclear, moonX: mp ? 0.15 + clamp((mp.az - 100) / 160) * 0.7 : 0.47, moonUp: mp ? smoothstep(-4, 8, mp.alt) : 1, moonLit: lit };
      let top = mix(mix(C.top, C.stormTop, grey), C.nightTop, o.dark);
      top = mix(top, hex('#ffc6d6'), dawnK * 0.5);
      top = mix(top, hex('#ffc07a'), eveK * 0.55);
      let midC = mix(C.mid, C.nightTop, o.dark);
      midC = mix(midC, hex('#9a7fc0'), dawnK * 0.25);
      midC = mix(midC, hex('#c08060'), eveK * 0.3);
      const wg = g.createLinearGradient(0, 0, 0, H);
      wg.addColorStop(0, rgb(top));
      wg.addColorStop(0.45, rgb(midC));
      wg.addColorStop(1, rgb(mix(C.deep, C.nightDeep, o.dark)));
      g.fillStyle = wg;
      g.fillRect(0, 0, W, H);
      const lg = g.createRadialGradient(W * 0.5, -H * 0.15, 0, W * 0.5, -H * 0.15, H);
      lg.addColorStop(0, `rgba(230,255,255,${0.6 * day * (1 - grey * 0.6) * (1 - golden * 0.6)})`);
      lg.addColorStop(1, 'rgba(230,255,255,0)');
      g.fillStyle = lg;
      g.fillRect(0, 0, W, H);
      g.save();
      g.beginPath();
      g.rect(0, 0, W, L.surfaceY + 2 * u);
      g.clip();
      g.filter = `blur(${(5 * u).toFixed(1)}px)`;
      g.globalAlpha = 0.55;
      view.draw(g, env, 0, -L.surfaceY * 4, W, L.surfaceY * 6 + W * 0.02, 200);
      g.globalAlpha = 1;
      g.filter = 'none';
      g.restore();
      // the underside of the surface: a bright, slowly rippling ceiling of light
      {
        const sb = H * 0.16;
        const sg = g.createLinearGradient(0, 0, 0, sb);
        sg.addColorStop(0, `rgba(235,255,255,${0.55 * day * (1 - grey * 0.5)})`);
        sg.addColorStop(1, 'rgba(235,255,255,0)');
        g.fillStyle = sg;
        g.fillRect(0, 0, W, sb);
        const chopK = Math.max(0.2, wx.chop);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
          const y0 = (4 + i * i * 2.2) * u + L.surfaceY;
          g.lineWidth = (3 - i * 0.25) * u;
          g.strokeStyle = `rgba(255,255,255,${(0.22 - i * 0.022) * (0.3 + day * 0.7) * (1 - wx.state.ice)})`;
          g.beginPath();
          for (let x = 0; x <= W; x += 20 * u) {
            const yy = y0 + (Math.sin(x / (90 * u) + t * 0.8 * chopK + i * 1.7) * (2 + i) * u + Math.sin(x / (37 * u) - t * 1.3 * chopK + i) * 1.5 * u) * chopK;
            x ? g.lineTo(x, yy) : g.moveTo(x, yy);
          }
          g.stroke();
        }
        g.restore();
      }
      sets.sky(g, L, t, o);
      // a soft beam falling on Drip's spot
      if (day > 0.05) {
        const bx = L.X(0.48);
        const bw = 260 * u;
        const pulse = 0.85 + Math.sin(t * 0.5) * 0.15;
        const bg2 = g.createLinearGradient(0, 0, 0, H * 0.8);
        const bc = `${Math.round(255 * Math.min(1, L.light.sunCol[0]))},${Math.round(255 * Math.min(1, L.light.sunCol[1]))},${Math.round(255 * Math.min(1, L.light.sunCol[2]))}`;
        bg2.addColorStop(0, `rgba(${bc},${(0.16 + golden * 0.1) * day * pulse * (1 - grey)})`);
        bg2.addColorStop(1, `rgba(${bc},0)`);
        g.fillStyle = bg2;
        g.beginPath();
        g.moveTo(bx - bw * 0.3 + 120 * u, 0);
        g.lineTo(bx + bw * 0.3 + 120 * u, 0);
        g.lineTo(bx + bw, H * 0.82);
        g.lineTo(bx - bw, H * 0.82);
        g.fill();
      }
      g.save();
      g.globalAlpha = 1 - o.dark * 0.5;
      g.drawImage(cache.far, 0, 0, W, H);
      g.restore();
      // the middle distance lives: kelp swaying and far fish, drawn small then scaled up
      // so they sit softly out of focus
      const lg2 = live.getContext('2d');
      lg2.setTransform(1, 0, 0, 1, 0, 0);
      lg2.clearRect(0, 0, live.width, live.height);
      lg2.setTransform(0.25, 0, 0, 0.25, 0, 0);
      const S = (world.season = seasonWeights(env.now || new Date()));
      const kelpCol = rgb(mix(seasonTint(mix(hex('#2c8a6e'), hex('#2a86b0'), 0.35), S), hex('#0e3a44'), o.dark * 0.7));
      const leafCol = rgb(mix(seasonTint(mix(hex('#45b585'), hex('#3a9ec4'), 0.35), S), hex('#14504c'), o.dark * 0.7));
      // now and then a manta gliding past, far off
      mantaAt -= dt;
      if (!manta && mantaAt <= 0) manta = { x: -300 * u, y: H * 0.2 };
      if (manta) {
        manta.x += 40 * u * dt;
        const flap = Math.sin(t * 1.2);
        lg2.fillStyle = rgb(mix(hex('#1f5f90'), hex('#081c3a'), o.dark), 0.75);
        lg2.save();
        lg2.translate(manta.x, manta.y + Math.sin(t * 0.4) * 20 * u);
        lg2.beginPath();
        lg2.moveTo(70 * u, 0);
        lg2.quadraticCurveTo(10 * u, -90 * u * (0.8 + flap * 0.2), -40 * u, -120 * u * (0.8 + flap * 0.25));
        lg2.quadraticCurveTo(-20 * u, -20 * u, -60 * u, 0);
        lg2.quadraticCurveTo(-20 * u, 20 * u, -40 * u, 120 * u * (0.8 + flap * 0.25));
        lg2.quadraticCurveTo(10 * u, 90 * u * (0.8 + flap * 0.2), 70 * u, 0);
        lg2.fill();
        lg2.lineWidth = 4 * u;
        lg2.strokeStyle = lg2.fillStyle;
        lg2.beginPath();
        lg2.moveTo(-60 * u, 0);
        lg2.lineTo(-150 * u, Math.sin(t * 2) * 8 * u);
        lg2.stroke();
        lg2.restore();
        if (manta.x > W + 300 * u) {
          manta = null;
          mantaAt = between(120, 300);
        }
      }
      // the far kelp forest: many hazy stalks across the width, thinner toward the middle
      const dripX = drip && drip.visible ? drip.x : -1e4;
      const farKelp = [0.015, 0.05, 0.085, 0.13, 0.17, 0.215, 0.26, 0.31, 0.38, 0.6, 0.66, 0.71, 0.75, 0.8, 0.845, 0.885, 0.93, 0.97];
      farKelp.forEach((fx, i) => {
        const mid = 1 - Math.min(1, Math.abs(fx - 0.48) / 0.3);
        giantKelp(lg2, W * fx, H * 0.82, H * (0.7 - mid * 0.35 + ((i * 37) % 10) / 60), u * 0.9, {
          t, phase: fx * 4 + i, lean: 0, stalk: kelpCol, leaf: kelpCol, leafHi: leafCol, width: 7,
        });
      });
      // how many fish are out: fewer in winter, and they shelter from storms and fog
      {
        const SW = world.season || seasonWeights();
        const K = sets.K;
        const rough = Math.max(K.storm, K.heavyrain, K.hail);
        const want = 5 - SW.winter * 2 - rough * 3 - K.fog * 1.5 - K.extremecold;
        fish.forEach((f, i) => {
          f.vis = f.vis ?? 1;
          f.vis += ((i < want ? 1 : 0) - f.vis) * Math.min(1, dt * 0.5);
        });
      }
      const cur = world.cursor;
      for (const f of fish) {
        // a dart (you poked at it) settles back to a cruise
        if (Math.abs(f.vx) > f.cruise) f.vx -= Math.sign(f.vx) * (Math.abs(f.vx) - f.cruise) * Math.min(1, dt * 1.1);
        f.base += (f.vy || 0) * dt;
        f.vy = (f.vy || 0) * Math.exp(-dt * 1.5);
        f.base = clamp(f.base, H * 0.1, H * 0.66);
        f.flee = Math.max(0, (f.flee || 0) - dt);
        // curious: a near fish comes to nose at the mouse when it's held still in the water
        if (cur && !f.far && !f.flee && cur.still > 1.2 && cur.y < L.groundAt(cur.x) - 60 * u) {
          const dx = cur.x - f.x;
          const dy = cur.y - f.base;
          if (Math.hypot(dx, dy) < 520 * u) {
            const want = Math.abs(dx) > 70 * u ? Math.sign(dx) * f.cruise : f.vx * 0.9;
            f.vx += (want - f.vx) * Math.min(1, dt * 1.5);
            if (Math.abs(f.vx) < 6 * u) f.vx = Math.sign(dx || 1) * 6 * u;
            f.base += dy * Math.min(1, dt * 0.8);
          }
        }
        f.x += f.vx * dt;
        f.y = f.base + Math.sin(t * 0.5 + f.ph) * 20 * u;
        if ((f.x > W + 150 * u && f.vx > 0) || (f.x < -150 * u && f.vx < 0)) f.vx = -f.vx;
        f.flip += (Math.sign(f.vx) - f.flip) * Math.min(1, dt * 4);
        if (f.far && f.vis > 0.02) {
          lg2.save();
          lg2.globalAlpha = f.vis;
          drawFish(lg2, f, t, u, 0);
          lg2.restore();
        }
      }
      g.save();
      g.globalAlpha = 0.62;
      g.filter = `blur(${(5 * u).toFixed(1)}px)`;
      g.drawImage(live, 0, 0, W, H);
      g.filter = 'none';
      g.restore();
      // a light haze in front of the kelp so the rocks stand forward
      g.fillStyle = `rgba(110,195,232,${0.05 * day})`;
      g.fillRect(0, 0, W, H);
      // the old shipwreck out in the distance
      if (play) play.drawBack(g, t, L, o);
      // the school of silver fish, out in the open water
      {
        const c = world.cursor;
        const speed = c && prevCur ? Math.hypot(c.x - prevCur.x, c.y - prevCur.y) / Math.max(dt, 1e-3) : 0;
        prevCur = c ? { x: c.x, y: c.y } : null;
        const K = sets.K;
        school.step(dt, L, {
          drip, cursor: c ? { x: c.x, y: c.y, speed } : null, current: curAt, dark: o.dark,
          hide: Math.max(K.storm, K.heavyrain, K.hail, K.fog * 0.5),
        });
        school.draw(g, t, L, o);
      }
      // the near kelp: golden-green, sharper, and it leans away when Drip comes close
      {
        const ng = near.getContext('2d');
        ng.setTransform(1, 0, 0, 1, 0, 0);
        ng.clearRect(0, 0, near.width, near.height);
        ng.setTransform(0.5, 0, 0, 0.5, 0, 0);
        // the season colours the near kelp: fresh lime in spring, lush in summer, gold in
        // autumn, a dull olive in winter
        const SK = seasonKelp(world.season || seasonWeights());
        const nk = (c) => rgb(mix(mix(c, hex('#2f8fb0'), 0.22), hex('#0b2a48'), o.dark * 0.75));
        const stalk = nk(SK[0]);
        const leaf = nk(SK[1]);
        const leafHi = nk(SK[2]);
        const bulb = nk(SK[3]);
        [[0.075, 0.78], [0.115, 0.62], [0.29, 0.5], [0.705, 0.56], [0.915, 0.74], [0.955, 0.6]].forEach(([fx, fh], i) => {
          const kx = L.X(fx);
          const d = (kx - dripX) / (220 * u);
          const push = Math.abs(d) < 3 ? Math.sign(d || 1) * Math.exp(-d * d * 0.3) * (drip && drip.moving ? 1 : 0.5) : 0;
          // tall kelp is slow and heavy: it gives to the water and swings back past upright
          const ks = kelpS[i] || (kelpS[i] = { x: 0, v: 0 });
          kelpLean[i] = spring(ks, push * 0.35 + curAt(kx) * 1.6, 9, 2.2, dt);
          giantKelp(ng, kx, H * 0.86, H * fh, u * 1.15, { t, phase: fx * 4 + i * 0.7, lean: kelpLean[i], stalk, leaf, leafHi, bulb, width: 10 });
        });
        g.save();
        g.filter = `blur(${(2.2 * u).toFixed(1)}px)`;
        g.drawImage(near, 0, 0, W, H);
        g.filter = 'none';
        g.restore();
      }
      // marine snow drifting through the whole scene
      g.save();
      for (const p of snow) {
        p.y += (3 + p.z * 9) * u * dt;
        p.x += (Math.sin(t * 0.3 + p.ph) * 4 + 3 + curAt(p.x) * (20 + p.z * 50)) * u * dt;
        if (p.y > H * 0.86) p.y = -5;
        if (p.x > W + 5) p.x = -5;
        g.fillStyle = `rgba(235,250,255,${(0.12 + p.z * 0.28) * (0.5 + day * 0.5)})`;
        g.beginPath();
        g.arc(p.x, p.y, (0.8 + p.z * 2.2) * u, 0, TAU);
        g.fill();
      }
      g.restore();
      sets.rays(g, L, t, o);
      g.drawImage(cache.mid, 0, 0, W, H);
      if (o.dark > 0.01) {
        g.save();
        g.globalAlpha = o.dark;
        g.drawImage(cache.midNight, 0, 0, W, H);
        g.restore();
      }
      // soft glows from pretty things: crystals, coral tips, polyps, the deep
      if (cache.glows.length) drawGlows(g, cache.glows, t, o.dark);
      if (sets.snowGround > 0.02) {
        if (!cache.midCap) {
          const day = rockSnow(cache.mid, u, L.dpr);
          cache.midCap = { day, night: nightSnow(day) };
        }
        drawSnow(g, cache.midCap, smoothstep(0, 0.65, sets.snowGround), o.dark, W, H);
      }
      // lightning, striking down through the water behind him
      wx.drawBolt(g, L);
      // fog between the middle and Drip's mound
      const fg = g.createLinearGradient(0, H * 0.5, 0, H * 0.85);
      fg.addColorStop(0, 'rgba(120,200,235,0)');
      fg.addColorStop(1, `rgba(120,200,235,${0.2 * day})`);
      g.fillStyle = fg;
      g.fillRect(0, H * 0.5, W, H * 0.35);
      g.drawImage(cache.ground, 0, 0, W, H);
      if (cache.lip) g.drawImage(cache.lip, 0, 0, W, H);
      // morning mist lying over the sand, drifting slowly
      if (L.light.dawnK > 0.02) {
        for (let k = 0; k < 5; k++) {
          const mx = ((k * 0.27 + t * 0.004) % 1.3 - 0.15) * W;
          const my = H * (0.74 + (k % 2) * 0.05);
          const mr = (380 + k * 60) * u;
          const mg = g.createRadialGradient(mx, my, 0, mx, my, mr);
          mg.addColorStop(0, `rgba(255,225,235,${0.3 * L.light.dawnK})`);
          mg.addColorStop(1, 'rgba(255,225,235,0)');
          g.save();
          g.translate(mx, my);
          g.scale(1, 0.28);
          g.translate(-mx, -my);
          g.fillStyle = mg;
          g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
          g.restore();
        }
      }
      // caustics dancing over the sand, strongest in the sun pool around Drip
      if (day > 0.05) {
        const gyc = L.groundAt;
        g.save();
        g.beginPath();
        g.moveTo(0, H);
        for (let x = 0; x <= W; x += 16 * u) g.lineTo(x, gyc(x) + 4 * u);
        g.lineTo(W, H);
        g.clip();
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        const amp = day * (1 - grey * 0.7);
        for (let k = 0; k < 2; k++) {
          for (let i = 0; i < 26; i++) {
            const y0 = H * 0.78 + (i / 26) * H * 0.24;
            const persp = 0.4 + (y0 - H * 0.78) / (H * 0.24) * 0.8;
            g.lineWidth = (2 + persp * 3) * u;
            g.beginPath();
            for (let x = -20 * u; x <= W + 20 * u; x += 18 * u) {
              const yy = y0 + Math.sin(x / (70 * u * persp) + t * (0.7 + k * 0.3) + i * 1.3 + k * 2) * 7 * u * persp
                + Math.sin(x / (31 * u * persp) - t * 0.9 + i) * 3 * u * persp;
              x < 0 ? g.moveTo(x, yy) : g.lineTo(x, yy);
            }
            const near = 1 - Math.min(1, Math.abs(i - 6) / 20);
            g.strokeStyle = `rgba(255,255,230,${(0.04 + near * 0.06) * amp})`;
            g.stroke();
          }
        }
        g.restore();
      }
      sets.ground(g, L, t, o, drip);
      const load = sys && sys.cpuLoad != null ? sys.cpuLoad : 0.25;
      flow += dt * (110 + load * 300) * u;
      // in-focus details on the mound: swaying sea plants, his garden, a starfish
      const gy = L.groundAt;
      const tuft = (x, h, n, cols, ph) => {
        for (let k = 0; k < n; k++) {
          const bx = x + (k - n / 2) * 12 * u;
          const hh = h * (0.65 + ((k * 37) % 10) / 22);
          // each blade is a little spring: the water Drip pushes bends it, it flicks back and
          // wobbles; standing close leans it gently aside; short blades are stiffer
          const key = Math.round(bx);
          const bs = tuftS.get(key) || (tuftS.set(key, { x: 0, v: 0 }), tuftS.get(key));
          const near = drip && drip.visible ? Math.sign(bx - drip.x) * Math.exp(-(((bx - drip.x) / (110 * u)) ** 2)) * 10 : 0;
          const bend = spring(bs, near + curAt(bx) * 46, 40 * (90 / (hh / u + 40)), 3.2, dt);
          const sway = Math.sin(t * 1.1 + ph + k * 0.7) * 12 * u + (k - n / 2) * 8 * u + bend * u;
          const base = gy(bx) + 10 * u;
          const lg = g.createLinearGradient(0, base - hh, 0, base);
          lg.addColorStop(0, cols[0]);
          lg.addColorStop(1, cols[1]);
          g.fillStyle = lg;
          g.beginPath();
          g.moveTo(bx - 8 * u, base);
          g.quadraticCurveTo(bx - 6 * u + sway * 0.4, base - hh * 0.55, bx + sway, base - hh);
          g.quadraticCurveTo(bx + 6 * u + sway * 0.4, base - hh * 0.55, bx + 8 * u, base);
          g.fill();
        }
      };
      tuft(L.X(0.155), 130 * u, 7, ['#8ee89a', '#2e8f58'], 0);
      tuft(L.X(0.245), 85 * u, 5, ['#9ff0d0', '#2f8f78'], 2);
      tuft(L.X(0.725), 110 * u, 6, ['#8ee89a', '#2e8f58'], 4);
      // low tufts scattered along Drip's path, so the ground stirs as he passes
      tuft(L.X(0.315), 60 * u, 4, ['#a6f0b0', '#3a9a64'], 1);
      tuft(L.X(0.395), 48 * u, 3, ['#9ff0d0', '#2f8f78'], 3);
      tuft(L.X(0.455), 70 * u, 5, ['#a6f0b0', '#3a9a64'], 5);
      tuft(L.X(0.525), 52 * u, 4, ['#8ee89a', '#2e8f58'], 6);
      tuft(L.X(0.6), 66 * u, 4, ['#9ff0d0', '#2f8f78'], 7);
      tuft(L.X(0.665), 46 * u, 3, ['#a6f0b0', '#3a9a64'], 8);
      // his clam bed: the lid breathes a little while he sleeps in it
      {
        const b = L.spots.bed;
        const asleep = drip && drip.visible && drip.doing === 'nap' && Math.abs(drip.x - b.x) < 30 * u;
        const hiding = drip && drip.visible && drip.doing === 'hide' && Math.abs(drip.x - b.x) < 30 * u;
        // hiding from a storm: the lid pulled low and shaking, lifting when he peeks out.
        // heading to bed: it opens wide for him. Otherwise it's shut, breathing, and every so
        // often it cracks open to let out a stream of bubbles.
        const bedtime = drip && drip.visible && drip.doing === 'nap' && !asleep;
        const storm = sets.K.storm + sets.K.hail;
        clamYawn -= dt;
        if (clamYawn < -2.4) clamYawn = 10 + Math.random() * 12;
        const yawn = clamYawn < 0 && storm < 0.5 ? Math.sin(Math.PI * Math.min(1, -clamYawn / 2.4)) : 0;
        if (yawn > 0.6 && Math.random() < dt * 9) clamBubbles.push({ x: b.x + (Math.random() - 0.5) * 120 * u, y: b.y - 24 * u, r: (2 + Math.random() * 4) * u, v: (40 + Math.random() * 40) * u, ph: Math.random() * TAU });
        const shut = 0.03 + Math.sin(t * 0.7) * 0.02 + yawn * 0.32;
        const lid = asleep ? 0.55 + Math.sin(t * 0.9) * 0.05 : hiding ? 0.5 + (drip.peek || 0) * 0.22 + Math.sin(t * 29) * 0.012 : bedtime ? 1 : shut;
        clamOpen += (lid - clamOpen) * Math.min(1, dt * (hiding ? 4 : bedtime ? 2 : 1.5));
        clamBack(g, b.x, b.y + 8 * u, u, t, { open: clamOpen, dark: o.dark });
        for (let i = clamBubbles.length - 1; i >= 0; i--) {
          const q = clamBubbles[i];
          q.y -= q.v * dt;
          q.x += Math.sin(t * 3 + q.ph) * 12 * u * dt;
          if (q.y < L.surfaceY + 10 * u) {
            clamBubbles.splice(i, 1);
            continue;
          }
          g.strokeStyle = 'rgba(230,250,255,0.75)';
          g.lineWidth = 1.4 * u;
          g.beginPath();
          g.arc(q.x, q.y, q.r, 0, TAU);
          g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.8)';
          g.beginPath();
          g.arc(q.x - q.r * 0.35, q.y - q.r * 0.35, q.r * 0.3, 0, TAU);
          g.fill();
        }
      }
      // a pink anemone and a purple soft coral: they pull in when Drip bounds past, and glow at night
      const nearDrip = (x, r) => drip && drip.visible && Math.abs(drip.x - x) < r * u;
      anemPoke = Math.max(0, anemPoke - dt);
      anemR += (((nearDrip(L.X(0.2), 230) && drip.moving) || Math.abs(curAt(L.X(0.2))) > 0.35 || anemPoke > 0 ? 1 : 0) - anemR) * Math.min(1, dt * (anemR < 0.5 ? 6 : 0.8));
      coralR += (((nearDrip(L.X(0.77), 230) && drip.moving) || Math.abs(curAt(L.X(0.77))) > 0.35 ? 1 : 0) - coralR) * Math.min(1, dt * (coralR < 0.5 ? 6 : 0.7));
      {
        const ax = L.X(0.2);
        const ay = gy(ax) + 8 * u;
        // stalk
        const sg2 = g.createLinearGradient(ax - 22 * u, 0, ax + 22 * u, 0);
        sg2.addColorStop(0, '#ffc2d4');
        sg2.addColorStop(1, '#d86a92');
        g.fillStyle = sg2;
        g.beginPath();
        g.moveTo(ax - 24 * u, ay);
        g.quadraticCurveTo(ax - 18 * u, ay - 30 * u, ax - 26 * u, ay - 46 * u);
        g.lineTo(ax + 26 * u, ay - 46 * u);
        g.quadraticCurveTo(ax + 18 * u, ay - 30 * u, ax + 24 * u, ay);
        g.fill();
        // tentacles: long and waving when open, curled in when startled
        const n = 15;
        const open = 1 - anemR * 0.75;
        g.lineCap = 'round';
        for (let pass = 0; pass < 2; pass++) {
          for (let k = 0; k < n; k++) {
            const f = k / (n - 1);
            const back = (k % 2 === 0) === (pass === 0);
            if (!back && pass === 0) continue;
            const base = -Math.PI / 2 + (f - 0.5) * 2.4;
            const len = (52 + (k % 3) * 10) * u * open;
            const sway = Math.sin(t * 1.3 + k * 0.6) * 0.25 + (L.X(0.5) - ax > 0 ? 0.1 : -0.1);
            const bx = ax + (f - 0.5) * 44 * u;
            const by = ay - 46 * u;
            const a1 = base + sway * 0.6;
            const mx = bx + Math.cos(a1) * len * 0.5;
            const my = by + Math.sin(a1) * len * 0.5;
            const a2 = a1 + sway + (f - 0.5) * 0.5 * open + anemR * (0.5 - f) * 2;
            const ex = mx + Math.cos(a2) * len * 0.5;
            const ey = my + Math.sin(a2) * len * 0.5;
            g.strokeStyle = pass === 0 ? '#e7739c' : '#ff9cc0';
            g.lineWidth = (pass === 0 ? 8 : 9) * u;
            g.beginPath();
            g.moveTo(bx, by);
            g.quadraticCurveTo(mx, my, ex, ey);
            g.stroke();
            g.fillStyle = pass === 0 ? '#ffd0e0' : '#fff0f6';
            g.beginPath();
            g.arc(ex, ey, 5.5 * u, 0, TAU);
            g.fill();
            if (o.dark > 0.05) glow(g, ex, ey, 26 * u, `rgba(255,140,200,${0.45 * o.dark})`);
          }
        }
      }
      // its clownfish: loops round the tentacles, ducks inside when it's startled
      {
        const ax = L.X(0.2);
        const ay = gy(ax) - 52 * u;
        clown.hide += ((anemR > 0.5 ? 1 : 0) - clown.hide) * Math.min(1, dt * 4);
        clown.a += dt * (0.9 + Math.sin(t * 0.4) * 0.3);
        const rr = (60 - 40 * clown.hide) * u;
        const nx = ax + Math.cos(clown.a) * rr;
        const ny = ay + Math.sin(clown.a * 2) * 14 * u - 18 * u * (1 - clown.hide);
        clown.flip = Math.sign(-Math.sin(clown.a)) || 1;
        clown.vy = (ny - clown.y) / Math.max(dt, 1e-3);
        clown.x = nx;
        clown.y = ny;
        if (clown.hide < 0.9 && o.dark < 0.7) {
          g.save();
          g.globalAlpha = 1 - clown.hide;
          drawFish(g, clown, t, u, 0);
          g.restore();
        }
      }
      if (!L.compact) {
        const cx = L.X(0.77);
        const cy = gy(cx) + 8 * u;
        const r2 = rng(77);
        const tips = [];
        const branch = (x, y, a, len, w, d) => {
          const ex = x + Math.cos(a) * len;
          const ey = y + Math.sin(a) * len;
          g.strokeStyle = d > 1 ? '#8a6ad8' : '#a98cf0';
          g.lineWidth = w;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + Math.cos(a + 0.3) * len * 0.5, y + Math.sin(a + 0.3) * len * 0.5, ex, ey);
          g.stroke();
          if (d <= 0) {
            tips.push([ex, ey, w]);
            return;
          }
          const sway = Math.sin(t * 0.9 + d) * 0.06;
          branch(ex, ey, a - 0.42 - r2() * 0.2 + sway, len * 0.78, w * 0.78, d - 1);
          branch(ex, ey, a + 0.38 + r2() * 0.2 + sway, len * 0.74, w * 0.78, d - 1);
        };
        branch(cx, cy, -Math.PI / 2 - 0.15, 40 * u, 18 * u, 3);
        // polyps: little star flowers that open and close, and snap shut when startled
        tips.forEach(([x, y, w], i) => {
          const open = clamp(0.55 + 0.45 * Math.sin(t * 0.7 + i * 1.7)) * (1 - coralR);
          g.fillStyle = '#c4b0ff';
          g.beginPath();
          g.arc(x, y, w * 0.75, 0, TAU);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.95)';
          for (let k = 0; k < 8; k++) {
            const a2 = (k / 8) * TAU + t * 0.2;
            g.beginPath();
            g.ellipse(x + Math.cos(a2) * w * 0.9 * open, y + Math.sin(a2) * w * 0.9 * open, w * 0.32 * open + 0.5, w * 0.14 * open + 0.5, a2, 0, TAU);
            g.fill();
          }
          if (o.dark > 0.05) glow(g, x, y, 22 * u, `rgba(190,160,255,${0.5 * o.dark * (0.4 + open * 0.6)})`);
        });
      }
      // the garden next to his spot: sprouts that grow and flower when he waters them
      garden = env.home ? env.home.garden : garden;
      const gx = L.spots.garden.x + 90 * u;
      for (let k = 0; k < (L.compact ? 0 : 3); k++) {
        const x = gx + (k - 1) * 34 * u;
        const h = (60 + k * 18) * u * (0.6 + garden * 0.8);
        g.strokeStyle = '#4fbf6e';
        g.lineWidth = 7 * u;
        g.beginPath();
        g.moveTo(x, gy(x) + 6 * u);
        g.quadraticCurveTo(x + Math.sin(t + k) * 6 * u, gy(x) - h * 0.5, x + Math.sin(t + k) * 8 * u, gy(x) - h);
        g.stroke();
        if (garden > 0.5) {
          const fs = 20 * u * smoothstep(0.5, 0.9, garden);
          g.fillStyle = ['#ffd27a', '#ff9ec4', '#9fe6ff'][k];
          for (let pp = 0; pp < 5; pp++) {
            const a = (pp / 5) * TAU + t * 0.2;
            g.beginPath();
            g.arc(x + Math.sin(t + k) * 8 * u + Math.cos(a) * fs * 0.7, gy(x) - h + Math.sin(a) * fs * 0.7, fs * 0.55, 0, TAU);
            g.fill();
          }
          g.fillStyle = '#fff6d6';
          g.beginPath();
          g.arc(x + Math.sin(t + k) * 8 * u, gy(x) - h, fs * 0.35, 0, TAU);
          g.fill();
        }
      }
      // a starfish
      g.save();
      g.translate(L.X(0.36), gy(L.X(0.36)) + 46 * u);
      g.scale(1, 0.55);
      g.rotate(0.3);
      g.fillStyle = '#ff9a6b';
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU - Math.PI / 2;
        const rr = (k % 2 ? 9 : 22) * u;
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
      g.restore();
      // the residents: crab on the sand, turtle, seahorse, puffer and jellies in the water
      life.step(dt, t, L, drip, o);
      if (critters && L.pano) critters.step(dt, t, L, drip || { visible: false });
      if (play) {
        play.step(dt, t, L, drip);
        play.inWreck(!!(drip && drip.inside), world.visiting);
        play.drawFloor(g, t, L);
      }
      if (critters && L.pano) critters.drawFloor(g, t, L, o);
      life.drawFloor(g, t, L);
      if (critters && L.pano) critters.drawMid(g, t, L, o);
      life.drawMid(g, t, L, o);
      if (play) {
        play.drawMid(g, t, L);
        play.drawSurface(g, t, L, o);
      }
      for (const f of fish) {
        if (f.far || f.vis < 0.02) continue;
        g.save();
        g.globalAlpha = f.vis;
        drawFish(g, f, t, u, 0);
        g.restore();
      }
      seasonLife(g, L, t, dt, o);
      drawPipe(g, L, flow, env.travel);
      if (drip && drip.visible) {
        let best = null;
        let bd = 700 * u;
        for (const f of fish) {
          if (f.far) continue;
          const d = Math.hypot(f.x - drip.x, f.y - drip.headY);
          if (d < bd) {
            bd = d;
            best = f;
          }
        }
        if (best) L.lookAt = { x: best.x, y: best.y };
        if (life.lookAt) L.lookAt = { x: life.lookAt.x, y: life.lookAt.y };
        // rain or snow on the surface: now and then he looks up at it
        const sky = wx.state.rain + wx.state.snow + wx.flash * 2;
        if (sky > 0.3 && drip && drip.visible && (wx.flash > 0.2 || (t % 11) < 2.2)) L.lookAt = { x: drip.x + 90 * u, y: L.surfaceY };
      }
      for (const ev of life.events) L.events.push(ev);
      if (drip && drip.landed) {
        const n = Math.round(8 + 22 * (drip.impact || 0.6));
        for (let k = 0; k < n; k++) {
          const a = Math.PI + R0() * Math.PI;
          puffs.push({ x: drip.x + Math.cos(a) * 50 * u, y: drip.y - 4 * u, vx: Math.cos(a) * between(50, 140) * u, vy: Math.sin(a) * between(20, 80) * u, r: between(8, 18) * u, a: 0.55 });
        }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 2.5;
        p.vy = p.vy * (1 - dt * 2.5) + 14 * u * dt;
        p.r += dt * 14 * u;
        p.a -= dt * 0.45;
        if (p.a <= 0) {
          puffs.splice(i, 1);
          continue;
        }
        p.vx += curAt(p.x) * 30 * u * dt;
        g.fillStyle = `rgba(255,245,225,${p.a})`;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, TAU);
        g.fill();
      }
      // a ring in the sand where he lands, spreading and fading
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.r += dt * 160 * u * (r.a + 0.3);
        r.a -= dt * 0.55;
        if (r.a <= 0) {
          rings.splice(i, 1);
          continue;
        }
        g.strokeStyle = `rgba(255,248,230,${r.a})`;
        g.lineWidth = 3 * u;
        g.beginPath();
        g.ellipse(r.x, r.y, r.r, r.r * 0.18, 0, 0, TAU);
        g.stroke();
      }
      // bubbles shaken off him in the air: they wobble up and pop
      for (let i = trail.length - 1; i >= 0; i--) {
        const b = trail[i];
        b.vy -= 30 * u * dt;
        b.y += b.vy * dt;
        b.x += (Math.sin(t * 6 + b.ph) * 18 + curAt(b.x) * 60) * u * dt;
        b.a -= dt * 0.5;
        if (b.a <= 0 || b.y < 0) {
          trail.splice(i, 1);
          continue;
        }
        g.strokeStyle = `rgba(235,252,255,${b.a})`;
        g.lineWidth = 1.6 * u;
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, TAU);
        g.stroke();
        g.fillStyle = `rgba(255,255,255,${b.a * 0.8})`;
        g.beginPath();
        g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, TAU);
        g.fill();
      }
      // grades that belong to the world behind Drip, not to him (smoke's amber)
      sets.backGrade(g, L, env.t, L.o || {});
    },
    front(g, env, L) {
      const { t, dt } = env;
      const { W, H, u, o } = L;
      clamFront(g, L.spots.bed.x, L.spots.bed.y + 8 * u, u);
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
      if (R0() < dt * 2) bubbles.push({ x: L.mouth.x - 10 * u, y: L.mouth.y, r: between(3, 7) * u, v: between(60, 110) * u, ph: R0() * TAU });
      if (R0() < dt * 1) bubbles.push({ x: R0() * W, y: H * 0.8, r: between(2, 5) * u, v: between(40, 80) * u, ph: R0() * TAU });
      g.lineWidth = 1.8 * u;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.ph += dt * 3;
        if (b.y < wx.ceil(b.x, L)) {
          if (!wx.trap(b.x, b.r, L)) ripples.push({ x: b.x, r: 2 * u, a: 0.5 });
          bubbles.splice(i, 1);
          continue;
        }
        const bx = b.x + Math.sin(b.ph) * 4 * u;
        g.strokeStyle = 'rgba(240,252,255,0.75)';
        g.beginPath();
        g.arc(bx, b.y, b.r, 0, TAU);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.beginPath();
        g.arc(bx - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, TAU);
        g.fill();
      }
      if (wx.state.ice < 0.9) surface(g, L, t, { ...o, chop: wx.chop }, u);
      wx.surface(g, L, t, o);
      g.save();
      const sw = Math.sin(t * 0.6) * 0.008;
      g.transform(1, 0, sw, 1, -sw * H, 0);
      g.drawImage(cache.front, 0, 0, W, H);
      if (L.pano) drawGrassBush(g, L, t, current.at((120 * u) / W) * 3, o.dark);
      if (sets.snowGround > 0.02) {
        if (!cache.frontCap) {
          // only the big boulder in the corner, not the grass at the lens
          const day = rockSnow(cache.front, u, L.dpr, (x) => x > 0.82, 8);
          cache.frontCap = { day, night: nightSnow(day) };
        }
        drawSnow(g, cache.frontCap, smoothstep(0, 0.65, sets.snowGround), o.dark, W, H);
      }
      g.restore();
      sets.front(g, L, t, o, wx.state, wx.state.ice > 0.3 ? (x) => wx.ceil(x, L) : null);
      // bokeh drifting past the lens
      for (const b of bokeh) {
        b.y -= b.v * dt;
        b.x += Math.sin(t * 0.2 + b.ph) * 6 * u * dt;
        if (b.y < -40 * u) {
          b.y = H + 40 * u;
          b.x = R0() * W;
        }
        const bg = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        const col = o.dark > 0.5 ? '150,220,255' : '255,255,240';
        bg.addColorStop(0, `rgba(${col},${b.a})`);
        bg.addColorStop(0.8, `rgba(${col},${b.a * 0.7})`);
        bg.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = bg;
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, TAU);
        g.fill();
      }
      if (o.dark > 0.02) {
        g.fillStyle = `rgba(4,10,40,${0.42 * o.dark})`;
        g.fillRect(0, 0, W, H);
        const ng = g.createLinearGradient(0, H * 0.75, 0, H);
        ng.addColorStop(0, 'rgba(4,10,40,0)');
        ng.addColorStop(1, `rgba(4,10,40,${0.35 * o.dark})`);
        g.fillStyle = ng;
        g.fillRect(0, H * 0.75, W, H * 0.25);
        g.save();
        g.globalCompositeOperation = 'lighter';
        glow(g, L.mouth.x, L.mouth.y, 200 * u, `rgba(90,220,255,${0.4 * o.dark})`);
        for (const f of [0.2, 0.5, 0.8]) glow(g, L.pipeX, L.elbowY * f, 90 * u, `rgba(90,220,255,${0.18 * o.dark})`);
        g.restore();
      }
      // night: glowing plankton everywhere, and a sparkling wake wherever Drip moves
      if (o.dark > 0.05) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (const p of plank) {
          p.x += Math.sin(t * 0.2 + p.ph) * 6 * u * dt;
          p.y += Math.cos(t * 0.17 + p.ph) * 4 * u * dt;
          const tw = 0.35 + 0.65 * Math.max(0, Math.sin(t * p.sp + p.ph));
          if (p.z > 0.6) glow(g, p.x, p.y, (6 + p.z * 8) * u, `rgba(90,255,220,${0.3 * tw * o.dark})`);
          g.fillStyle = `rgba(170,255,245,${0.85 * tw * o.dark})`;
          g.beginPath();
          g.arc(p.x, p.y, (1.3 + p.z * 2.2) * u, 0, TAU);
          g.fill();
        }
        const dr = env.drip;
        if (dr && dr.visible && dr.moving) {
          for (let k = 0; k < 3; k++) sparks.push({ x: dr.x + between(-60, 60) * u, y: dr.y - between(0, 120) * u, vx: between(-20, 20) * u, vy: between(-40, -10) * u, a: 1 });
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.a -= dt * 0.7;
          if (sp.a <= 0) {
            sparks.splice(i, 1);
            continue;
          }
          glow(g, sp.x, sp.y, 14 * u, `rgba(120,255,235,${0.5 * sp.a * o.dark})`);
          g.fillStyle = `rgba(220,255,250,${sp.a * o.dark})`;
          g.beginPath();
          g.arc(sp.x, sp.y, 1.8 * u, 0, TAU);
          g.fill();
        }
        g.restore();
      }
      // colour grade for the hour: rosy at dawn, golden in the evening, with the sun's glow on its side
      if (L.light && (L.light.dawnK > 0.02 || L.light.eveK > 0.02)) {
        const { dawnK, eveK, sunX } = L.light;
        g.save();
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = eveK > dawnK ? `rgba(255,178,105,${0.7 * eveK})` : `rgba(255,200,225,${0.55 * dawnK})`;
        g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'screen';
        const sx = W * sunX;
        const sg = g.createRadialGradient(sx, -H * 0.1, 0, sx, -H * 0.1, H * 1.1);
        const col = eveK > dawnK ? '255,170,80' : '255,160,200';
        sg.addColorStop(0, `rgba(${col},${0.45 * Math.max(dawnK, eveK)})`);
        sg.addColorStop(0.5, `rgba(${col},${0.12 * Math.max(dawnK, eveK)})`);
        sg.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = sg;
        g.fillRect(0, 0, W, H);
        g.restore();
      }
      // moonlight pooling on the sand
      if (o.dark > 0.3) {
        const mx = W * 0.5;
        const my = L.groundAt(mx) + 40 * u;
        g.save();
        g.globalCompositeOperation = 'screen';
        const mg = g.createRadialGradient(mx, my, 0, mx, my, 520 * u);
        mg.addColorStop(0, `rgba(120,160,255,${0.22 * o.dark})`);
        mg.addColorStop(1, 'rgba(120,160,255,0)');
        g.translate(mx, my);
        g.scale(1, 0.25);
        g.translate(-mx, -my);
        g.fillStyle = mg;
        g.fillRect(mx - 520 * u, my - 520 * u, 1040 * u, 1040 * u);
        g.restore();
      }
      wx.grade(g, L, t, o);
      wx.boltLight(g, L, t);
      sets.post(g, L, t, o);
      if (env.flash != null) flash = Math.max(flash, env.flash);
      if (flash > 0.02) {
        g.fillStyle = `rgba(235,240,255,${flash * 0.35})`;
        g.fillRect(0, 0, W, H);
      }
      flash = Math.max(0, flash - dt * 3);
      void smoothstep;
      void hex;
    },
    boardStyle: { bg: 'rgba(8,36,60,0.5)', frame: 'rgba(210,240,255,0.3)', ink: '#f4fbff', sub: '#bfe0f2', empty: 'rgba(255,255,255,0.2)', rule: 'rgba(255,255,255,0.2)' },
  };
  return world;
}
