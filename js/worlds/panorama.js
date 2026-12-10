// The desktop reef as a wide landscape. The scene is drawn smaller (zoomed out) and laid
// across the whole screen in zones, left to right:
//
//   trench   0.00-0.11  the ground falls away into a glowing abyss (under the desktop icons)
//   cave     0.11-0.24  a big rock hill with a cave mouth and glowing crystals
//   shelf    0.24-0.38  a raised coral shelf: brain, table and staghorn coral, sponges, fans
//   home     0.38-0.60  open sand in the sunbeam: his clam, the chest, the sandcastle
//   wreck    0.60-0.76  the shipwreck and the bubbling vent
//   kelp     0.76-0.90  the kelp forest and the seahorse
//   pipe     0.90-1.00  the pipe he arrives by, among boulders
//
// Everything placed with L.X(f) in the close-up layout is moved into its zone by remap():
// a smooth, ordered stretch from the old positions to the new ones, so nothing needs to be
// placed twice.

import { TAU, clamp, rng, smoothstep } from '../util.js';

// old close-up position -> new panorama position
const FROM = [0, 0.1, 0.2, 0.25, 0.345, 0.45, 0.6, 0.72, 0.86, 1];
const TO = [0, 0.13, 0.29, 0.355, 0.47, 0.54, 0.66, 0.8, 0.935, 1];

export function remap(f) {
  if (f <= 0) return f;
  if (f >= 1) return f;
  let i = 1;
  while (FROM[i] < f) i++;
  const k = (f - FROM[i - 1]) / (FROM[i] - FROM[i - 1]);
  return TO[i - 1] + (TO[i] - TO[i - 1]) * k;
}

export const ZONES = { trench: 0.055, cave: 0.175, shelf: 0.31, home: 0.47, wreck: 0.7, kelp: 0.83, pipe: 0.95 };

/** The sand line: gentle hills, a raised shelf, and the drop into the trench. */
export function panoGround(W, H, u) {
  return (x) => {
    const f = x / W;
    let y = H * 0.845 + Math.sin(f * 9.4 + 0.6) * H * 0.012 + Math.sin(f * 23 + 2) * 3 * u;
    // the coral shelf stands a little higher
    y -= smoothstep(0.22, 0.27, f) * (1 - smoothstep(0.36, 0.41, f)) * H * 0.025;
    // the trench: the ground rolls off the edge and down out of sight
    y += smoothstep(0.115, 0.03, f) * H * 0.42;
    return y;
  };
}

// ------------------------------------------------------------------------------------------
// painting helpers

const STONE = {
  hi: '#d9eef0', mid: '#9cc0cc', lo: '#5d8399', deep: '#3b5f78', moss: ['#8fd08a', '#5daa6c', '#3c8758'],
};

/** A noisy, flat-bottomed stone outline. */
function stonePath(cx, base, rx, ry, r, rough = 0.07) {
  const n = 40;
  const ph = [r() * TAU, r() * TAU, r() * TAU];
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI; // the top half, left to right
    const k = 1 + Math.sin(a * 3 + ph[0]) * rough + Math.sin(a * 7 + ph[1]) * rough * 0.5 + Math.sin(a * 13 + ph[2]) * rough * 0.25;
    pts.push([cx + Math.cos(a) * rx * k, base + Math.sin(a) * ry * k]);
  }
  return (g) => {
    g.beginPath();
    g.moveTo(cx - rx * 1.02, base + 4);
    pts.forEach(([x, y]) => g.lineTo(x, y));
    g.lineTo(cx + rx * 1.02, base + 4);
    g.closePath();
  };
}

/**
 * A stone in the reef's toon style: lit top-left, a shadow side, rim light, speckles,
 * a few cracks, barnacles near the foot and a fringe of algae on top.
 */
export function stone(g, cx, base, rx, ry, u, seed, opts = {}) {
  const r = rng(seed);
  const P = opts.pal || STONE;
  const path = stonePath(cx, base, rx, ry, r, opts.rough ?? 0.07);
  // contact shadow
  const sh = g.createRadialGradient(cx, base, 0, cx, base, rx * 1.2);
  sh.addColorStop(0, 'rgba(20,50,70,0.4)');
  sh.addColorStop(1, 'rgba(20,50,70,0)');
  g.save();
  g.translate(cx, base);
  g.scale(1, 0.16);
  g.fillStyle = sh;
  g.beginPath();
  g.arc(0, 0, rx * 1.2, 0, TAU);
  g.fill();
  g.restore();
  g.save();
  path(g);
  const body = g.createLinearGradient(cx - rx, base - ry, cx + rx * 0.6, base);
  body.addColorStop(0, P.mid);
  body.addColorStop(1, P.lo);
  g.fillStyle = body;
  g.fill();
  g.clip();
  // the shadow side, a soft crescent bottom-right
  g.fillStyle = P.deep;
  g.globalAlpha = 0.55;
  g.beginPath();
  g.ellipse(cx + rx * 0.55, base + ry * 0.05, rx * 0.75, ry * 0.85, 0, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
  // the lit cap, top-left
  const lit = g.createRadialGradient(cx - rx * 0.35, base - ry * 0.85, 0, cx - rx * 0.35, base - ry * 0.85, rx * 0.9);
  lit.addColorStop(0, P.hi);
  lit.addColorStop(0.6, 'rgba(217,238,240,0.25)');
  lit.addColorStop(1, 'rgba(217,238,240,0)');
  g.fillStyle = lit;
  g.fillRect(cx - rx * 1.2, base - ry * 1.3, rx * 2.4, ry * 1.4);
  // speckles: pits and flecks
  for (let i = 0; i < Math.round((rx * ry) / (220 * u * u)); i++) {
    const a = Math.PI + r() * Math.PI;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d * 0.95;
    const y = base + Math.sin(a) * ry * d * 0.95;
    g.fillStyle = r() < 0.6 ? 'rgba(40,70,90,0.22)' : 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.arc(x, y, (0.8 + r() * 2.2) * u, 0, TAU);
    g.fill();
  }
  // cracks
  g.strokeStyle = 'rgba(30,60,80,0.35)';
  g.lineWidth = 1.6 * u;
  g.lineCap = 'round';
  for (let i = 0; i < 2 + Math.floor(r() * 2); i++) {
    const x0 = cx + (r() - 0.5) * rx * 1.2;
    const y0 = base - ry * (0.2 + r() * 0.6);
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + (r() - 0.5) * rx * 0.3, y0 + ry * 0.15, x0 + (r() - 0.5) * rx * 0.4, y0 + ry * (0.25 + r() * 0.2));
    g.stroke();
  }
  // barnacles low on the stone
  for (let i = 0; i < (opts.barnacles ?? 5); i++) {
    const x = cx + (r() - 0.5) * rx * 1.6;
    const y = base - ry * r() * 0.3 - 3 * u;
    const br = (2.5 + r() * 3) * u;
    g.fillStyle = '#e8efe6';
    g.beginPath();
    g.arc(x, y, br, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(60,80,90,0.7)';
    g.beginPath();
    g.arc(x, y - br * 0.15, br * 0.4, 0, TAU);
    g.fill();
  }
  g.restore();
  // rim light along the top edge
  g.save();
  path(g);
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 3 * u;
  g.translate(rx * 0.02, ry * 0.03);
  path(g);
  g.stroke();
  g.restore();
  // a soft outline
  path(g);
  g.strokeStyle = 'rgba(30,60,85,0.55)';
  g.lineWidth = 2 * u;
  g.lineJoin = 'round';
  g.stroke();
  // moss/algae fringe on top
  if (opts.moss !== false) {
    const M = P.moss;
    for (let i = 0; i < Math.round(rx / (5 * u)); i++) {
      const a = Math.PI * (1.15 + r() * 0.7);
      const x = cx + Math.cos(a) * rx * 0.92;
      const y = base + Math.sin(a) * ry * 0.92;
      g.strokeStyle = M[Math.floor(r() * M.length)];
      g.lineWidth = (2 + r() * 2.5) * u;
      g.beginPath();
      g.moveTo(x, y + 3 * u);
      g.quadraticCurveTo(x + (r() - 0.5) * 6 * u, y - 5 * u, x + (r() - 0.5) * 10 * u, y - (6 + r() * 10) * u);
      g.stroke();
    }
  }
}

// --- coral --------------------------------------------------------------------------------

function brainCoral(g, x, y, r, u, col, seed) {
  const R = rng(seed);
  g.save();
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.6, 0, x, y - r * 0.3, r * 1.1);
  gr.addColorStop(0, col[0]);
  gr.addColorStop(1, col[1]);
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(x, y, r, r * 0.78, 0, Math.PI, TAU);
  g.closePath();
  g.fill();
  g.clip();
  // the maze of grooves
  g.strokeStyle = col[2];
  g.lineWidth = 1.6 * u;
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let px = x + (R() - 0.5) * r * 1.6;
    let py = y - R() * r * 0.75;
    let a = R() * TAU;
    g.beginPath();
    g.moveTo(px, py);
    for (let k = 0; k < 12; k++) {
      a += (R() - 0.5) * 1.6;
      px += Math.cos(a) * r * 0.12;
      py += Math.sin(a) * r * 0.08;
      g.lineTo(px, py);
    }
    g.stroke();
  }
  g.restore();
}

function tableCoral(g, x, y, w, u, col) {
  g.fillStyle = col[1];
  g.beginPath();
  g.moveTo(x - 6 * u, y);
  g.quadraticCurveTo(x - 3 * u, y - w * 0.25, x - 4 * u, y - w * 0.42);
  g.lineTo(x + 4 * u, y - w * 0.42);
  g.quadraticCurveTo(x + 3 * u, y - w * 0.25, x + 6 * u, y);
  g.fill();
  const py = y - w * 0.45;
  g.fillStyle = col[1];
  g.beginPath();
  g.ellipse(x, py + 3 * u, w * 0.5, w * 0.1, 0, 0, TAU);
  g.fill();
  const top = g.createLinearGradient(0, py - w * 0.08, 0, py + w * 0.08);
  top.addColorStop(0, col[0]);
  top.addColorStop(1, col[1]);
  g.fillStyle = top;
  g.beginPath();
  g.ellipse(x, py, w * 0.5, w * 0.085, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let k = -4; k <= 4; k++) {
    g.beginPath();
    g.arc(x + k * w * 0.1, py - w * 0.02 + Math.abs(k) * 0.4 * u, 1.5 * u, 0, TAU);
    g.fill();
  }
}

/** Branching coral; returns its tips so they can glow. */
function staghorn(g, x, y, h, u, col, seed) {
  const R = rng(seed);
  const tips = [];
  g.lineCap = 'round';
  const branch = (bx, by, a, len, w, depth) => {
    const ex = bx + Math.cos(a) * len;
    const ey = by + Math.sin(a) * len;
    g.strokeStyle = depth ? col[0] : col[1];
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo(bx + Math.cos(a + 0.3) * len * 0.5, by + Math.sin(a + 0.3) * len * 0.5, ex, ey);
    g.stroke();
    if (depth < 3) {
      const n = 2 + (R() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) branch(ex, ey, a + (i - (n - 1) / 2) * (0.5 + R() * 0.3), len * (0.62 + R() * 0.15), w * 0.72, depth + 1);
    } else {
      tips.push([ex, ey]);
      g.fillStyle = col[2];
      g.beginPath();
      g.arc(ex, ey, w * 0.7, 0, TAU);
      g.fill();
    }
  };
  for (let i = 0; i < 3; i++) branch(x + (i - 1) * 6 * u, y, -Math.PI / 2 + (i - 1) * 0.45, h * 0.38, 7 * u, 0);
  return tips;
}

function tubeSponge(g, x, y, h, u, col, seed) {
  const R = rng(seed);
  const tubes = 3 + Math.floor(R() * 3);
  for (let i = 0; i < tubes; i++) {
    const tx = x + (i - (tubes - 1) / 2) * 10 * u + (R() - 0.5) * 4 * u;
    const th = h * (0.55 + R() * 0.45);
    const tw = (6 + R() * 3) * u;
    const lean = (i - (tubes - 1) / 2) * 3 * u;
    const gr = g.createLinearGradient(tx - tw, 0, tx + tw, 0);
    gr.addColorStop(0, col[0]);
    gr.addColorStop(1, col[1]);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(tx - tw * 0.8, y);
    g.lineTo(tx - tw + lean, y - th);
    g.lineTo(tx + tw + lean, y - th);
    g.lineTo(tx + tw * 0.8, y);
    g.fill();
    g.fillStyle = col[2];
    g.beginPath();
    g.ellipse(tx + lean, y - th, tw, tw * 0.35, 0, 0, TAU);
    g.fill();
    g.strokeStyle = col[0];
    g.lineWidth = 1.5 * u;
    g.stroke();
  }
}

function seaFan(g, x, y, h, u, col, seed) {
  const R = rng(seed);
  g.strokeStyle = col;
  g.lineCap = 'round';
  const arm = (bx, by, a, len, w, d) => {
    const ex = bx + Math.cos(a) * len;
    const ey = by + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(ex, ey);
    g.stroke();
    if (d < 4) {
      arm(ex, ey, a - 0.35 - R() * 0.2, len * 0.75, w * 0.75, d + 1);
      arm(ex, ey, a + 0.35 + R() * 0.2, len * 0.75, w * 0.75, d + 1);
    }
  };
  arm(x, y, -Math.PI / 2, h * 0.3, 3.4 * u, 0);
  // the mesh between the arms
  g.globalAlpha = 0.25;
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(x, y - h * 0.62, h * 0.48, h * 0.42, 0, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
}

// ------------------------------------------------------------------------------------------

const CORAL = {
  pink: ['#ffc2d4', '#e9709a', '#b44a74'],
  peach: ['#ffd9b8', '#f2945c', '#c9673a'],
  violet: ['#e2d0ff', '#9e7cf0', '#6c4fbf'],
  mint: ['#d6fff1', '#4fd0b4', '#24887a'],
  gold: ['#fff0b8', '#ffc24d', '#c8902c'],
};

/** A natural rock arch, crusted with coral on top. Its feet stand on `base`. */
function rockArch(g, cx, base, u, glows) {
  const R = rng(4242);
  const ow = 175 * u; // outer half-width
  const oh = 230 * u; // outer height
  const iw = 92 * u;
  const ih = 150 * u;
  const wob = (a, k) => 1 + Math.sin(a * 5 + 1.3) * 0.035 * k + Math.sin(a * 11 + 0.4) * 0.02 * k;
  const shape = () => {
    g.beginPath();
    // outer edge, left foot to right foot, over the top
    for (let i = 0; i <= 48; i++) {
      const a = Math.PI + (i / 48) * Math.PI;
      const k = wob(a, 1);
      const x = cx + Math.cos(a) * ow * k;
      const y = base + Math.sin(a) * oh * k;
      i ? g.lineTo(x, y) : g.moveTo(x - 12 * u, base + 4 * u);
    }
    g.lineTo(cx + ow + 12 * u, base + 4 * u);
    // the opening, back the other way
    g.lineTo(cx + iw, base + 4 * u);
    for (let i = 48; i >= 0; i--) {
      const a = Math.PI + (i / 48) * Math.PI;
      const k = wob(a + 2, 0.8);
      g.lineTo(cx + Math.cos(a) * iw * k, base + Math.sin(a) * ih * k);
    }
    g.lineTo(cx - iw, base + 4 * u);
    g.closePath();
  };
  // contact shadows under both feet
  for (const fx of [-1, 1]) {
    const sx = cx + fx * (ow + iw) / 2;
    const sh = g.createRadialGradient(sx, base, 0, sx, base, 90 * u);
    sh.addColorStop(0, 'rgba(20,50,70,0.4)');
    sh.addColorStop(1, 'rgba(20,50,70,0)');
    g.save();
    g.translate(sx, base);
    g.scale(1, 0.18);
    g.fillStyle = sh;
    g.beginPath();
    g.arc(0, 0, 90 * u, 0, TAU);
    g.fill();
    g.restore();
  }
  g.save();
  shape();
  const body = g.createLinearGradient(cx - ow, base - oh, cx + ow, base);
  body.addColorStop(0, '#a9c9d2');
  body.addColorStop(0.55, '#7ea4b6');
  body.addColorStop(1, '#4f7690');
  g.fillStyle = body;
  g.fill();
  g.clip();
  // shade inside the opening's rim and on the right leg
  g.fillStyle = 'rgba(40,70,95,0.45)';
  g.beginPath();
  g.ellipse(cx + ow * 0.62, base - oh * 0.2, ow * 0.35, oh * 0.55, 0, 0, TAU);
  g.fill();
  const rim = g.createRadialGradient(cx, base, ih * 0.9, cx, base, ih * 1.35);
  rim.addColorStop(0, 'rgba(30,55,80,0.5)');
  rim.addColorStop(1, 'rgba(30,55,80,0)');
  g.fillStyle = rim;
  g.fillRect(cx - ow, base - oh, ow * 2, oh);
  // lit crown
  const lit = g.createRadialGradient(cx - ow * 0.3, base - oh, 0, cx - ow * 0.3, base - oh, ow);
  lit.addColorStop(0, 'rgba(235,250,250,0.8)');
  lit.addColorStop(1, 'rgba(235,250,250,0)');
  g.fillStyle = lit;
  g.fillRect(cx - ow, base - oh - 10 * u, ow * 2, oh);
  // strata: soft layered bands
  g.strokeStyle = 'rgba(40,70,95,0.18)';
  g.lineWidth = 3 * u;
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    const y = base - oh * (i / 6);
    g.moveTo(cx - ow, y + 8 * u);
    g.quadraticCurveTo(cx, y - 10 * u, cx + ow, y + 12 * u);
    g.stroke();
  }
  // pits and flecks
  for (let i = 0; i < 160; i++) {
    const x = cx + (R() - 0.5) * ow * 2;
    const y = base - R() * oh;
    g.fillStyle = R() < 0.6 ? 'rgba(30,60,85,0.22)' : 'rgba(255,255,255,0.25)';
    g.beginPath();
    g.arc(x, y, (0.8 + R() * 2.2) * u, 0, TAU);
    g.fill();
  }
  g.restore();
  shape();
  g.strokeStyle = 'rgba(30,60,85,0.55)';
  g.lineWidth = 2 * u;
  g.lineJoin = 'round';
  g.stroke();
  // life on top of it: algae fringe, then corals and sponges along the crown
  for (let i = 0; i < 46; i++) {
    const a = Math.PI * (1.08 + (i / 46) * 0.84);
    const x = cx + Math.cos(a) * ow * wob(a, 1);
    const y = base + Math.sin(a) * oh * wob(a, 1);
    g.strokeStyle = ['#8fd08a', '#5daa6c', '#3c8758'][i % 3];
    g.lineWidth = (2 + R() * 2.5) * u;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y + 3 * u);
    g.quadraticCurveTo(x + (R() - 0.5) * 6 * u, y - 5 * u, x + (R() - 0.5) * 10 * u, y - (6 + R() * 10) * u);
    g.stroke();
  }
  const crown = (f) => {
    const a = Math.PI * (1 + f);
    return [cx + Math.cos(a) * ow * 0.96, base + Math.sin(a) * oh * 0.96];
  };
  let p = crown(0.3);
  brainCoral(g, p[0], p[1] + 6 * u, 30 * u, u, CORAL.peach, 501);
  p = crown(0.62);
  tubeSponge(g, p[0], p[1] + 6 * u, 46 * u, u, CORAL.violet, 502);
  p = crown(0.47);
  for (const [tx, ty] of staghorn(g, p[0], p[1] + 4 * u, 90 * u, u, CORAL.pink, 503)) glows.push({ x: tx, y: ty, r: 4 * u, col: [255, 120, 200], ph: tx, sp: 1.2 });
  p = crown(0.8);
  brainCoral(g, p[0], p[1] + 6 * u, 22 * u, u, CORAL.gold, 504);
  p = crown(0.16);
  tableCoral(g, p[0], p[1] + 6 * u, 60 * u, u, CORAL.mint);
}

/**
 * The middle distance of the panorama, painted once: the trench lip and walls, the cave
 * hill, the coral shelf, rocks by the wreck, kelp holdfasts and the boulders by the pipe.
 * Returns { canvas, glows } where glows are spots that glow softly (drawn live).
 */
export function paintPanoMid(L, makeLayer) {
  const { W, H, u, dpr, groundAt } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const glows = [];
  const gy = groundAt;
  const fx = (f) => f * W;

  // --- the trench: a dark rock lip with the floor falling away beyond it
  {
    const edge = fx(0.115);
    // the far wall of the trench, dim and blue
    const wall = g.createLinearGradient(0, H * 0.55, 0, H);
    wall.addColorStop(0, 'rgba(40,95,140,0.55)');
    wall.addColorStop(1, 'rgba(8,25,55,0.95)');
    g.fillStyle = wall;
    g.beginPath();
    g.moveTo(0, H * 0.7);
    for (let x = 0; x <= edge; x += 12 * u) g.lineTo(x, H * 0.7 + Math.sin(x * 0.02) * 10 * u + (x / edge) * H * 0.06);
    g.lineTo(edge, H);
    g.lineTo(0, H);
    g.fill();
    // glow from far below: bioluminescent life in the deep
    for (let i = 0; i < 16; i++) {
      const r = rng(500 + i);
      glows.push({ x: r() * edge * 0.95, y: H * (0.82 + r() * 0.16), r: (6 + r() * 10) * u, col: r() < 0.5 ? [120, 255, 230] : [170, 150, 255], ph: r() * TAU, sp: 0.6 + r() });
    }
    glows.push({ x: edge * 0.45, y: H * 1.02, r: 260 * u, col: [60, 170, 220], ph: 0, sp: 0.25, soft: true });
  }

  // --- the cave hill
  {
    const cx = fx(ZONES.cave);
    const base = gy(cx) + 14 * u;
    const v = u * 1.35; // the hill is big

    stone(g, cx - 120 * v, base, 150 * v, 240 * v, v, 41, { rough: 0.09 });
    stone(g, cx + 120 * v, base + 4 * v, 160 * v, 200 * v, v, 42, { rough: 0.09 });
    stone(g, cx, base - 120 * v, 170 * v, 230 * v, v, 43, { rough: 0.08 });
    stone(g, cx - 230 * v, base + 6 * v, 70 * v, 70 * v, v, 44);
    stone(g, cx + 260 * v, base + 6 * v, 60 * v, 50 * v, v, 45);
    // the mouth
    const m = g.createRadialGradient(cx, base - 40 * v, 0, cx, base - 40 * v, 110 * v);
    m.addColorStop(0, '#02080f');
    m.addColorStop(0.7, '#0a1a28');
    m.addColorStop(1, '#203a4c');
    g.fillStyle = 'rgba(160,185,195,0.6)';
    g.beginPath();
    g.moveTo(cx - 92 * v, base);
    g.bezierCurveTo(cx - 96 * v, base - 110 * v, cx - 46 * v, base - 150 * v, cx, base - 150 * v);
    g.bezierCurveTo(cx + 46 * v, base - 150 * v, cx + 96 * v, base - 110 * v, cx + 92 * v, base);
    g.fill();
    g.fillStyle = m;
    g.beginPath();
    g.moveTo(cx - 80 * v, base);
    g.bezierCurveTo(cx - 84 * v, base - 96 * v, cx - 40 * v, base - 136 * v, cx, base - 136 * v);
    g.bezierCurveTo(cx + 40 * v, base - 136 * v, cx + 84 * v, base - 96 * v, cx + 80 * v, base);
    g.fill();
    // crystals around the mouth
    const crystal = (x, y, h, a, col) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      const cg = g.createLinearGradient(-h * 0.2, 0, h * 0.2, 0);
      cg.addColorStop(0, `rgba(${col.join(',')},0.95)`);
      cg.addColorStop(1, `rgba(${col.map((v) => v * 0.55).join(',')},0.95)`);
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(-h * 0.16, 0);
      g.lineTo(-h * 0.18, -h * 0.75);
      g.lineTo(0, -h);
      g.lineTo(h * 0.18, -h * 0.75);
      g.lineTo(h * 0.16, 0);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath();
      g.moveTo(-h * 0.05, -h * 0.1);
      g.lineTo(-h * 0.08, -h * 0.72);
      g.lineTo(0, -h * 0.92);
      g.fill();
      g.restore();
      glows.push({ x: x + Math.sin(a) * h * 0.6, y: y - Math.cos(a) * h * 0.6, r: h * 0.9, col, ph: x * 0.01, sp: 0.8 });
    };
    crystal(cx - 96 * v, base - 4 * v, 46 * v, -0.4, [120, 255, 235]);
    crystal(cx - 80 * v, base - 2 * v, 30 * v, -0.1, [150, 220, 255]);
    crystal(cx + 92 * v, base - 2 * v, 40 * v, 0.35, [200, 150, 255]);
    crystal(cx + 112 * v, base, 26 * v, 0.6, [120, 255, 235]);
    crystal(cx - 150 * v, base - 210 * v, 30 * v, -0.7, [200, 150, 255]);
    glows.push({ x: cx, y: base - 50 * v, r: 90 * v, col: [90, 220, 210], ph: 1, sp: 0.4, soft: true });
  }

  // --- the rock arch behind the shelf
  rockArch(g, fx(0.335), gy(fx(0.335)) - 4 * u, u * 1.2, glows);

  // --- the coral shelf: a low rock table crowded with coral
  {
    const v = u * 1.45;
    const x0 = fx(0.24);
    const x1 = fx(0.39);
    for (let i = 0; i < 6; i++) {
      const x = x0 + ((i + 0.5) / 6) * (x1 - x0);
      stone(g, x, gy(x) + 18 * v, (70 + (i % 3) * 18) * u, (46 + (i % 2) * 16) * u, v, 60 + i, { moss: false, barnacles: 3 });
    }
    const top = (x) => gy(x) - 16 * v;
    const R = rng(77);
    const cols = Object.values(CORAL);
    // back row: fans and tall staghorn
    for (let i = 0; i < 5; i++) {
      const x = x0 + (0.1 + i * 0.2) * (x1 - x0) + (R() - 0.5) * 30 * v;
      if (i % 2) seaFan(g, x, top(x), (110 + R() * 50) * u, v, ['#b48cff', '#ff8fb5', '#7fd8ff'][i % 3], 80 + i);
      else {
        const tips = staghorn(g, x, top(x), (120 + R() * 40) * u, v, cols[i % cols.length], 90 + i);
        for (const [tx, ty] of tips) if (R() < 0.6) glows.push({ x: tx, y: ty, r: 4 * v, col: R() < 0.5 ? [255, 90, 190] : [90, 230, 255], ph: R() * TAU, sp: 1 + R() });
      }
    }
    // front: brain coral, table coral and sponges
    for (let i = 0; i < 9; i++) {
      const x = x0 + (0.05 + i * 0.11) * (x1 - x0) + (R() - 0.5) * 20 * v;
      const col = cols[Math.floor(R() * cols.length)];
      const kind = i % 3;
      if (kind === 0) brainCoral(g, x, top(x) + 8 * v, (26 + R() * 14) * u, v, col, 100 + i);
      else if (kind === 1) tableCoral(g, x, top(x) + 6 * v, (70 + R() * 30) * u, v, col);
      else tubeSponge(g, x, top(x) + 8 * v, (40 + R() * 30) * u, v, col, 110 + i);
    }
    // polyps that glow even by day
    for (let i = 0; i < 14; i++) {
      const x = x0 + R() * (x1 - x0);
      glows.push({ x, y: top(x) - R() * 50 * v, r: (5 + R() * 6) * u, col: R() < 0.5 ? [255, 140, 210] : [120, 255, 220], ph: R() * TAU, sp: 0.8 + R() });
    }
  }

  // --- the wreck site: a few half-buried stones and an anchor
  {
    const x = fx(0.61);
    stone(g, x, gy(x) + 14 * u, 50 * u, 30 * u, u, 130);
    stone(g, fx(0.765), gy(fx(0.765)) + 12 * u, 60 * u, 40 * u, u, 131);
    const ax = fx(0.585);
    const ay = gy(ax) + 6 * u;
    g.save();
    g.translate(ax, ay);
    g.rotate(-0.5);
    g.strokeStyle = '#5a5248';
    g.lineCap = 'round';
    g.lineWidth = 7 * u;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -70 * u);
    g.stroke();
    g.beginPath();
    g.arc(0, -10 * u, 30 * u, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    g.lineWidth = 5 * u;
    g.beginPath();
    g.moveTo(-14 * u, -58 * u);
    g.lineTo(14 * u, -58 * u);
    g.stroke();
    g.beginPath();
    g.arc(0, -78 * u, 8 * u, 0, TAU);
    g.stroke();
    g.restore();
  }

  // --- kelp holdfasts and stones in the forest
  for (let i = 0; i < 4; i++) {
    const x = fx(0.775 + i * 0.033);
    stone(g, x, gy(x) + 12 * u, (34 + (i % 2) * 14) * u, (24 + (i % 3) * 8) * u, u, 140 + i);
  }

  // --- boulders around the pipe, and the edge of the world on the right
  stone(g, fx(0.99), gy(fx(0.99)) + 16 * u, 170 * u, 260 * u, u, 150, { rough: 0.08 });
  stone(g, fx(0.905), gy(fx(0.905)) + 12 * u, 80 * u, 70 * u, u, 151);
  stone(g, fx(0.96), gy(fx(0.96)) + 14 * u, 60 * u, 44 * u, u, 152);

  // water haze over all of it, deeper toward the floor
  g.globalCompositeOperation = 'source-atop';
  const hz = g.createLinearGradient(0, H * 0.3, 0, H * 0.9);
  hz.addColorStop(0, 'rgba(120,205,235,0.12)');
  hz.addColorStop(1, 'rgba(40,120,170,0.22)');
  g.fillStyle = hz;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return { canvas: c, glows };
}


/**
 * Painted over the sand: the cliff where the floor drops into the trench, and things lying
 * on the sand nearer to us (stones, shell litter, seagrass), bigger the nearer they are.
 */
export function paintPanoLip(L, makeLayer) {
  const { W, H, u, dpr, groundAt: gy } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const edge = W * 0.115;
  // the cliff: ledges stepping down into the dark
  for (let k = 0; k < 9; k++) {
    const f = k / 8;
    const x = edge - f * W * 0.07 + 30 * u;
    const y = gy(edge) + 40 * u + f * H * 0.3;
    stone(g, x, y, (70 + f * 40) * u, (60 + f * 30) * u, u, 300 + k, { barnacles: 2, moss: k < 3, rough: 0.12 });
  }
  // deeper is darker and bluer
  g.globalCompositeOperation = 'source-atop';
  const dg = g.createLinearGradient(0, gy(edge), 0, H);
  dg.addColorStop(0, 'rgba(10,40,80,0)');
  dg.addColorStop(1, 'rgba(6,22,50,0.8)');
  g.fillStyle = dg;
  g.fillRect(0, gy(edge), edge + 200 * u, H);
  g.globalCompositeOperation = 'source-over';
  // things on the sand: depth d 0 (at the back, by the crest) .. 1 (at the lens)
  const R = rng(911);
  const zone = (f) => f > 0.13 && !(f > 0.88);
  // in clusters, not sprinkled: a few patches, each with a handful of things
  const centres = [0.2, 0.3, 0.41, 0.57, 0.63, 0.75, 0.86].map((f) => [f + (R() - 0.5) * 0.04, Math.pow(R(), 1.3)]);
  for (let i = 0; i < 44; i++) {
    const [cf, cd] = centres[i % centres.length];
    const f = cf + (R() - 0.5) * 0.035;
    if (!zone(f)) continue;
    const x = f * W;
    const d = clamp(cd + (R() - 0.5) * 0.15);
    const y = gy(x) + 20 * u + d * (H - gy(x) - 30 * u);
    const k = 0.6 + d * 1.8;
    const kind = R();
    if (kind < 0.25) {
      stone(g, x, y, (10 + R() * 18) * u * k, (7 + R() * 10) * u * k, u, 1000 + i, { barnacles: 1, moss: R() < 0.5, rough: 0.1 });
    } else if (kind < 0.55) {
      // a tuft of seagrass
      const n = 4 + Math.floor(R() * 5);
      for (let j = 0; j < n; j++) {
        const bx = x + (j - n / 2) * 4 * u * k;
        const h = (16 + R() * 24) * u * k;
        const lean = (R() - 0.5) * 12 * u * k;
        g.strokeStyle = ['#7ccf7a', '#4fa86a', '#9ee08c', '#3f9468'][j % 4];
        g.lineWidth = 2.4 * u * k;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(bx, y);
        g.quadraticCurveTo(bx + lean * 0.3, y - h * 0.6, bx + lean, y - h);
        g.stroke();
      }
    } else if (kind < 0.8) {
      // pebbles
      for (let j = 0; j < 3; j++) {
        const px = x + (R() - 0.5) * 20 * u * k;
        const pr = (2 + R() * 4) * u * k;
        g.fillStyle = ['#e9eef0', '#c6d2d8', '#a9b8c0', '#f3e6d6'][j % 4];
        g.beginPath();
        g.ellipse(px, y, pr, pr * 0.7, 0, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(120,85,45,0.2)';
        g.beginPath();
        g.ellipse(px + pr * 0.3, y + pr * 0.6, pr, pr * 0.3, 0, 0, TAU);
        g.fill();
      }
    } else {
      // a broken shell
      g.save();
      g.translate(x, y);
      g.rotate((R() - 0.5) * 1.2);
      const sr = (6 + R() * 6) * u * k;
      g.fillStyle = ['#ffe2ec', '#fff2d0', '#e8f0ff'][i % 3];
      g.beginPath();
      g.arc(0, 0, sr, Math.PI, TAU);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(200,140,140,0.6)';
      g.lineWidth = 1 * u * k;
      for (let j = -2; j <= 2; j++) {
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.sin(j * 0.5) * sr, -Math.cos(j * 0.5) * sr);
        g.stroke();
      }
      g.restore();
    }
  }
  return c;
}

/** The panorama's foreground: a big sharp mossy rock in the bottom-right corner. */
export function paintPanoFront(L, makeLayer) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const v = u * 2.6;
  stone(g, W + 30 * v, H + 60 * v, 230 * v, 250 * v, v, 777, { rough: 0.06, barnacles: 9 });
  stone(g, W - 150 * v, H + 30 * v, 70 * v, 60 * v, v, 778, { rough: 0.08, barnacles: 3 });
  return c;
}

/**
 * A bush of long ribbon seagrass rising from the bottom-left corner, close to the lens.
 * Live: every blade sways on the water and bends away from Drip / the current.
 */
export function drawGrassBush(g, L, t, push = 0, dark = 0) {
  const { H, u } = L;
  const v = u * 2.2;
  const R = rng(99);
  const blades = 16;
  const cols = [['#2f7d55', '#7cc96e'], ['#2a6f5a', '#5fb487'], ['#3c8a4e', '#9bd57a'], ['#25685a', '#4fae8c']];
  g.save();
  g.filter = `blur(${(0.8 * u).toFixed(1)}px)`;
  for (let i = 0; i < blades; i++) {
    const bx = -30 * v + R() * 230 * v;
    const len = (200 + R() * 260) * v * (1 - Math.abs(bx / (260 * v) - 0.35) * 0.5);
    const lean = (0.15 + R() * 0.5) * (R() < 0.8 ? 1 : -0.6);
    const w = (24 + R() * 22) * v;
    const ph = R() * TAU;
    const [c0, c1] = cols[i % cols.length];
    const segs = 14;
    const pts = [];
    let x = bx;
    let y = H + 20 * v;
    let a = -Math.PI / 2 + lean * 0.5;
    for (let k = 0; k <= segs; k++) {
      const f = k / segs;
      pts.push([x, y, a]);
      const sway = Math.sin(t * 0.9 + ph + f * 2.2) * 0.05 + Math.sin(t * 0.37 + ph) * 0.03 + push * 0.06;
      a += (lean * 0.09 + sway) * (0.4 + f);
      x += Math.cos(a) * (len / segs);
      y += Math.sin(a) * (len / segs);
    }
    const gr = g.createLinearGradient(bx, H, pts[segs][0], pts[segs][1]);
    gr.addColorStop(0, c0);
    gr.addColorStop(1, c1);
    g.fillStyle = gr;
    g.beginPath();
    for (let k = 0; k <= segs; k++) {
      const [px, py, pa] = pts[k];
      const hw = (w / 2) * (1 - (k / segs) ** 1.6);
      const nx = Math.cos(pa + Math.PI / 2) * hw;
      const ny = Math.sin(pa + Math.PI / 2) * hw;
      k ? g.lineTo(px + nx, py + ny) : g.moveTo(px + nx, py + ny);
    }
    for (let k = segs; k >= 0; k--) {
      const [px, py, pa] = pts[k];
      const hw = (w / 2) * (1 - (k / segs) ** 1.6);
      g.lineTo(px - Math.cos(pa + Math.PI / 2) * hw, py - Math.sin(pa + Math.PI / 2) * hw);
    }
    g.closePath();
    g.fill();
    // a lit midrib
    g.strokeStyle = 'rgba(230,255,200,0.25)';
    g.lineWidth = 1.4 * v;
    g.beginPath();
    pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.stroke();
  }
  g.filter = 'none';
  if (dark > 0.01) {
    g.globalCompositeOperation = 'source-atop';
  }
  g.restore();
}

// a soft round glow, made once and stamped (cheap: no gradients per frame)
let dot = null;
function glowDot() {
  if (dot) return dot;
  dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const g = dot.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return dot;
}
const tinted = new Map();
function tintDot(col) {
  const k = col.join(',');
  let c = tinted.get(k);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.drawImage(glowDot(), 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = `rgb(${k})`;
  g.fillRect(0, 0, 64, 64);
  tinted.set(k, c);
  return c;
}

/**
 * The glows, live: they breathe slowly, brighter at night but always a little lit by day.
 * `boost` lets the caller push them (an HDR display can take more).
 */
export function drawGlows(g, glows, t, dark, boost = 1) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const base = 0.16 + dark * 0.84;
  for (const s of glows) {
    const pulse = 0.65 + 0.35 * Math.sin(t * s.sp + s.ph);
    const a = clamp(base * pulse * (s.soft ? 0.45 : 1) * boost);
    if (a < 0.01) continue;
    g.globalAlpha = a;
    const r = s.r * (s.soft ? 1 : 2);
    g.drawImage(tintDot(s.col), s.x - r, s.y - r, r * 2, r * 2);
  }
  g.restore();
}
