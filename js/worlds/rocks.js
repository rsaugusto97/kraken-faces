/**
 * Rock styles for the water world, drawn in Drip's soft cute style.
 * Each painter: (g, x, base, w, h, u, seed) draws one formation whose foot sits on `base`.
 * A: stacked slabs (layered sandstone ledges)
 * B: smooth boulders (big rounded river stones with mossy caps)
 * C: reef bommie (the rock is covered in living coral)
 * D: sea stacks (tall tapering spires with an arch and holes)
 */
import { TAU, rng } from '../util.js';

function blob(cx, cy, rx, ry, r, bumps = 7, wob = 0.08, flatBottom = false) {
  const n = 56;
  const ph = r() * TAU;
  const ph2 = r() * TAU;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k = 1 + Math.sin(a * bumps * 0.5 + ph) * wob + Math.sin(a * bumps + ph2) * wob * 0.5;
    let py = cy + Math.sin(a) * ry * k;
    if (flatBottom) py = Math.min(py, cy + ry * 0.55);
    pts.push([cx + Math.cos(a) * rx * k, py]);
  }
  return (g) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
}
const blobPath = (g, cx, cy, rx, ry, r, bumps, wob) => blob(cx, cy, rx, ry, r, bumps, wob)(g);

/**
 * Cute toon shading: a shadow crescent bottom-right, a soft lit cap top-left,
 * warm bounce from the sand and a gentle darker outline.
 */
function toon(g, path, cx, cy, w, h, pal, u) {
  g.save();
  path(g);
  g.fillStyle = pal.lo;
  g.fill();
  g.clip();
  g.save();
  g.translate(-w * 0.07, -h * 0.06);
  path(g);
  g.fillStyle = pal.mid;
  g.fill();
  g.restore();
  g.save();
  g.translate(cx, cy);
  g.scale(0.78, 0.7);
  g.translate(-cx - w * 0.16, -cy - h * 0.22);
  path(g);
  const hg = g.createLinearGradient(0, cy - h / 2, 0, cy + h * 0.1);
  hg.addColorStop(0, pal.hi);
  hg.addColorStop(1, pal.mid);
  g.fillStyle = hg;
  g.fill();
  g.restore();
  const bg = g.createLinearGradient(0, cy + h * 0.2, 0, cy + h / 2);
  bg.addColorStop(0, 'rgba(255,225,180,0)');
  bg.addColorStop(1, 'rgba(255,225,180,0.22)');
  g.fillStyle = bg;
  g.fillRect(cx - w, cy - h, w * 2, h * 2);
  g.restore();
  path(g);
  g.strokeStyle = pal.line;
  g.lineWidth = 3 * u;
  g.lineJoin = 'round';
  g.stroke();
}

// ---------- A: stacked slabs ----------
export function slabs(g, x, base, w, h, u, seed) {
  const r = rng(seed);
  const pal = { hi: '#fff1dc', mid: '#e8c7a2', lo: '#b98d72', line: 'rgba(120,80,70,0.45)' };
  const n = 3 + Math.floor(r() * 3);
  let y = base + 10 * u;
  let cx = x;
  const ledges = [];
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const sw = w * (1 - f * 0.6) * (0.8 + r() * 0.25);
    const sh = (h / n) * (0.9 + r() * 0.4);
    cx += (r() - 0.5) * w * 0.14;
    const cy = y - sh * 0.5;
    const path = blob(cx, cy, sw / 2, sh * 0.62, r, 6, 0.06, true);
    toon(g, path, cx, cy, sw, sh, pal, u);
    // a crack
    g.strokeStyle = 'rgba(150,100,80,0.5)';
    g.lineWidth = 2.5 * u;
    g.beginPath();
    const kx = cx + (r() - 0.3) * sw * 0.4;
    g.moveTo(kx, cy - sh * 0.2);
    g.lineTo(kx + 8 * u, cy);
    g.lineTo(kx + 2 * u, cy + sh * 0.18);
    g.stroke();
    ledges.push([cx, cy - sh * 0.55, sw]);
    y = cy - sh * 0.3;
  }
  const top = ledges[ledges.length - 1];
  // a little garden on the top ledge
  const cols = [['#ff9ab8', '#d25c86'], ['#ffd27a', '#d8963a'], ['#b8a2ff', '#7a5ad8'], ['#8ff0c8', '#3fb08a']];
  for (let k = 0; k < 5; k++) {
    const [c1, c2] = cols[k % 4];
    const px = top[0] + (k - 2) * top[2] * 0.16;
    const py = top[1] + 6 * u;
    const rr = (12 + r() * 10) * u;
    const gg = g.createRadialGradient(px - rr * 0.3, py - rr * 0.4, 0, px, py, rr);
    gg.addColorStop(0, c1);
    gg.addColorStop(1, c2);
    g.fillStyle = gg;
    g.beginPath();
    g.arc(px, py - rr * 0.5, rr, 0, TAU);
    g.fill();
  }
}

// ---------- B: smooth boulders ----------
export function boulders(g, x, base, w, h, u, seed) {
  const r = rng(seed);
  const pal = { hi: '#f2fbfa', mid: '#b4cfd2', lo: '#7a98a6', line: 'rgba(50,80,100,0.4)' };
  const stones = [];
  const n = 3 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const big = i === 0;
    const rx = w * (big ? 0.34 : 0.16 + r() * 0.12);
    const ry = big ? h * 0.48 : rx * (0.7 + r() * 0.3);
    const sx = x + (big ? 0 : (r() - 0.5) * w * 0.9);
    stones.push([sx, base - ry * 0.85, rx, ry, big]);
  }
  // biggest at the back, the rest in front
  for (const [sx, sy, rx, ry] of stones) {
    const path = blob(sx, sy, rx, ry, r, 5, 0.05);
    toon(g, path, sx, sy, rx * 2, ry * 2, pal, u);
    g.save();
    path(g);
    g.clip();
    // soft specular
    const sp = g.createRadialGradient(sx - rx * 0.35, sy - ry * 0.5, 0, sx - rx * 0.35, sy - ry * 0.5, rx * 0.6);
    sp.addColorStop(0, 'rgba(255,255,255,0.25)');
    sp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sp;
    g.fillRect(sx - rx, sy - ry, rx * 2, ry * 2);
    // a mossy cap
    const mg = g.createLinearGradient(0, sy - ry, 0, sy - ry * 0.35);
    mg.addColorStop(0, 'rgba(120,205,140,0.95)');
    mg.addColorStop(1, 'rgba(90,170,120,0)');
    g.fillStyle = mg;
    blobPath(g, sx + rx * 0.05, sy - ry * 0.85, rx * 0.8, ry * 0.45, r, 9, 0.12);
    g.fill();
    // a few speckles
    g.fillStyle = 'rgba(60,80,90,0.18)';
    for (let k = 0; k < 10; k++) {
      g.beginPath();
      g.arc(sx + (r() - 0.5) * rx * 1.4, sy + (r() - 0.2) * ry * 0.9, (2 + r() * 4) * u, 0, TAU);
      g.fill();
    }
    g.restore();
    // a soft contact shadow
    g.fillStyle = 'rgba(40,60,70,0.25)';
    g.beginPath();
    g.ellipse(sx, base + 4 * u, rx * 0.9, 10 * u, 0, 0, TAU);
    g.fill();
  }
}

// ---------- C: reef bommie ----------
export function reef(g, x, base, w, h, u, seed) {
  const r = rng(seed);
  // the hidden rock mound
  toon(g, blob(x, base, w * 0.5, h * 0.75, r, 5, 0.1), x, base - h * 0.35, w, h * 1.5, { hi: '#c9e3e6', mid: '#93b8c4', lo: '#5f8698', line: 'rgba(40,70,90,0.4)' }, u);
  const surfaceAt = (px) => base - h * 0.75 * Math.sqrt(Math.max(0, 1 - ((px - x) / (w * 0.5)) ** 2));
  const items = [];
  for (let i = 0; i < 30; i++) items.push([x + (r() - 0.5) * w * 0.85, r()]);
  items.sort((a, b) => surfaceAt(a[0]) - surfaceAt(b[0]));
  for (const [px, kind] of items) {
    const py = surfaceAt(px) + 6 * u;
    const s = (0.6 + r() * 0.7) * u * (w / (500 * u));
    if (kind < 0.25) {
      // brain coral dome
      const R = 46 * s;
      const dome = (gg) => {
        gg.beginPath();
        gg.ellipse(px, py, R, R * 0.75, 0, Math.PI, TAU);
        gg.closePath();
      };
      toon(g, dome, px, py - R * 0.35, R * 2, R * 0.8, { hi: '#fff0c0', mid: '#f4c06a', lo: '#c48440', line: 'rgba(140,80,30,0.45)' }, u);
      g.save();
      dome(g);
      g.clip();
      g.strokeStyle = 'rgba(150,90,40,0.45)';
      g.lineWidth = 2.5 * u;
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        for (let a = 0; a <= 20; a++) {
          const xx = px - R + (a / 20) * R * 2;
          const yy = py - R * 0.75 + k * R * 0.14 + Math.sin(a * 1.3 + k * 2) * 4 * u;
          a ? g.lineTo(xx, yy) : g.moveTo(xx, yy);
        }
        g.stroke();
      }
      g.restore();
    } else if (kind < 0.45) {
      // tube coral cluster
      const pal = r() < 0.5 ? ['#ffb3c8', '#ff6f98', '#b03e68'] : ['#c8b4ff', '#9070e8', '#5a3fb0'];
      for (let k = 0; k < 5; k++) {
        const tx = px + (k - 2) * 12 * s;
        const th = (50 + r() * 50) * s;
        const tg = g.createLinearGradient(tx - 7 * s, 0, tx + 7 * s, 0);
        tg.addColorStop(0, pal[0]);
        tg.addColorStop(0.6, pal[1]);
        tg.addColorStop(1, pal[2]);
        g.fillStyle = tg;
        g.beginPath();
        g.roundRect(tx - 7 * s, py - th, 14 * s, th, 7 * s);
        g.fill();
        g.fillStyle = pal[2];
        g.beginPath();
        g.ellipse(tx, py - th + 3 * s, 5 * s, 2.5 * s, 0, 0, TAU);
        g.fill();
      }
    } else if (kind < 0.65) {
      // sea fan
      const col = ['#ff9a6a', '#ff7fa8', '#ffd060'][Math.floor(r() * 3)];
      g.strokeStyle = col;
      g.lineCap = 'round';
      const fh = 120 * s;
      for (let k = 0; k < 11; k++) {
        const a = -Math.PI / 2 + (k - 5) * 0.12;
        g.lineWidth = 4 * s;
        g.beginPath();
        g.moveTo(px, py);
        g.quadraticCurveTo(px + Math.cos(a) * fh * 0.5, py + Math.sin(a) * fh * 0.5, px + Math.cos(a) * fh, py + Math.sin(a) * fh);
        g.stroke();
      }
      g.globalAlpha = 0.35;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(px, py);
      g.arc(px, py, fh, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62);
      g.fill();
      g.globalAlpha = 1;
    } else if (kind < 0.85) {
      // anemone
      const pal = r() < 0.5 ? ['#b8ffe8', '#46d2b0'] : ['#ffe0f0', '#ff88c0'];
      g.strokeStyle = pal[1];
      g.lineCap = 'round';
      g.lineWidth = 6 * s;
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI / 2 + (k - 4) * 0.28;
        g.beginPath();
        g.moveTo(px, py - 10 * s);
        g.quadraticCurveTo(px + Math.cos(a) * 30 * s, py - 10 * s + Math.sin(a) * 40 * s, px + Math.cos(a) * 44 * s + 6 * s, py - 10 * s + Math.sin(a) * 50 * s);
        g.stroke();
      }
      g.fillStyle = pal[0];
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI / 2 + (k - 4) * 0.28;
        g.beginPath();
        g.arc(px + Math.cos(a) * 44 * s + 6 * s, py - 10 * s + Math.sin(a) * 50 * s, 4 * s, 0, TAU);
        g.fill();
      }
    } else {
      // staghorn
      g.strokeStyle = '#7fe0c8';
      g.lineCap = 'round';
      const grow = (qx, qy, a, len, wd, d) => {
        const ex = qx + Math.cos(a) * len;
        const ey = qy + Math.sin(a) * len;
        g.lineWidth = wd;
        g.beginPath();
        g.moveTo(qx, qy);
        g.lineTo(ex, ey);
        g.stroke();
        if (d > 0) {
          grow(ex, ey, a - 0.45, len * 0.75, wd * 0.8, d - 1);
          grow(ex, ey, a + 0.45, len * 0.75, wd * 0.8, d - 1);
        }
      };
      grow(px, py, -Math.PI / 2, 40 * s, 10 * s, 3);
    }
  }
}

// ---------- D: sea stacks ----------
export function stacks(g, x, base, w, h, u, seed) {
  const r = rng(seed);
  const pal = { hi: '#e6f4f6', mid: '#a2c4d2', lo: '#6a90aa', line: 'rgba(40,70,100,0.4)' };
  const n = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const sx = x + (i - (n - 1) / 2) * w * 0.38 + (r() - 0.5) * w * 0.1;
    const sh = h * (i === 0 ? 1 : 0.55 + r() * 0.35);
    const sw = w * (0.22 + r() * 0.1);
    const lean = (r() - 0.5) * sw * 0.5;
    const path = (gg) => {
      gg.beginPath();
      gg.moveTo(sx - sw, base + 10 * u);
      gg.bezierCurveTo(sx - sw * 0.9, base - sh * 0.4, sx - sw * 0.35 + lean, base - sh * 0.7, sx - sw * 0.28 + lean, base - sh);
      gg.quadraticCurveTo(sx + lean, base - sh - sw * 0.25, sx + sw * 0.3 + lean, base - sh * 0.97);
      gg.bezierCurveTo(sx + sw * 0.4 + lean, base - sh * 0.7, sx + sw * 0.9, base - sh * 0.4, sx + sw, base + 10 * u);
      gg.closePath();
    };
    toon(g, path, sx, base - sh / 2, sw * 2, sh, pal, u);
    g.save();
    path(g);
    g.clip();
    // gentle strata bands
    for (let k = 0; k < 7; k++) {
      const by = base - sh * (k + 0.5) / 7;
      g.fillStyle = k % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(30,60,90,0.07)';
      g.fillRect(sx - sw, by - sh / 14, sw * 2, sh / 14);
    }
    // a hole worn through
    if (i === 0) {
      const hy = base - sh * 0.45;
      const hg = g.createRadialGradient(sx + lean * 0.5, hy, 0, sx + lean * 0.5, hy, sw * 0.32);
      hg.addColorStop(0, 'rgba(120,200,230,1)');
      hg.addColorStop(0.8, 'rgba(90,170,210,1)');
      hg.addColorStop(1, 'rgba(40,90,130,1)');
      g.fillStyle = hg;
      g.beginPath();
      g.ellipse(sx + lean * 0.5, hy, sw * 0.28, sw * 0.4, 0.1, 0, TAU);
      g.fill();
    }
    // a lit edge on the left
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 5 * u;
    g.beginPath();
    g.moveTo(sx - sw * 0.9, base - sh * 0.3);
    g.bezierCurveTo(sx - sw * 0.6, base - sh * 0.6, sx - sw * 0.35 + lean, base - sh * 0.75, sx - sw * 0.28 + lean, base - sh);
    g.stroke();
    g.restore();
    // hanging weed and a coral crown on top
    g.strokeStyle = '#56b88e';
    g.lineCap = 'round';
    g.lineWidth = 5 * u;
    for (let k = 0; k < 4; k++) {
      const wx = sx + lean + (k - 1.5) * sw * 0.18;
      const wy = base - sh * 0.98;
      g.beginPath();
      g.moveTo(wx, wy);
      g.bezierCurveTo(wx + 10 * u, wy + 30 * u, wx - 10 * u, wy + 50 * u, wx + 4 * u, wy + (60 + r() * 60) * u);
      g.stroke();
    }
    const cols = ['#ff8fb0', '#ffc861', '#a98cf0', '#6fe0c0'];
    for (let k = 0; k < 5; k++) {
      const cx = sx + lean + (k - 2) * sw * 0.14;
      const cy = base - sh - 6 * u - Math.cos((k - 2) * 0.6) * 10 * u;
      g.fillStyle = cols[k % 4];
      g.beginPath();
      g.arc(cx, cy, (9 + r() * 7) * u, 0, TAU);
      g.fill();
    }
  }
}

export const ROCKS = { a: slabs, b: boulders, c: reef, d: stacks };

const STONE = { hi: '#f4fbfa', mid: '#b9d3d6', lo: '#7c9aa8', line: 'rgba(50,80,100,0.38)' };

/**
 * One mossy boulder, finished: toon-shaded stone, a soft moss cap with drips and sprouts,
 * lichen spots, a crack, and a contact shadow. `base` is where it meets the sand.
 */
export function mossyBoulder(g, cx, base, rx, ry, u, seed, opts = {}) {
  const r = rng(seed);
  const cy = base - ry * 0.82;
  const path = blob(cx, cy, rx, ry, r, 5, 0.045);
  // contact shadow first, so the stone sits in the sand
  const sh = g.createRadialGradient(cx, base, 0, cx, base, rx * 1.05);
  sh.addColorStop(0, 'rgba(30,60,80,0.35)');
  sh.addColorStop(1, 'rgba(30,60,80,0)');
  g.fillStyle = sh;
  g.save();
  g.translate(cx, base);
  g.scale(1, 0.14);
  g.beginPath();
  g.arc(0, 0, rx * 1.05, 0, TAU);
  g.fill();
  g.restore();
  toon(g, path, cx, cy, rx * 2, ry * 2, STONE, u);
  g.save();
  path(g);
  g.clip();
  // a gentle sheen
  const sp = g.createRadialGradient(cx - rx * 0.4, cy - ry * 0.35, 0, cx - rx * 0.4, cy - ry * 0.35, rx * 0.55);
  sp.addColorStop(0, 'rgba(255,255,255,0.22)');
  sp.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sp;
  g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  // soft darker patches for texture
  for (let k = 0; k < 5; k++) {
    const px = cx + (r() - 0.5) * rx * 1.4;
    const py = cy + (r() - 0.1) * ry * 0.9;
    const pr = (0.12 + r() * 0.15) * rx;
    const pg = g.createRadialGradient(px, py, 0, px, py, pr);
    pg.addColorStop(0, 'rgba(70,100,120,0.16)');
    pg.addColorStop(1, 'rgba(70,100,120,0)');
    g.fillStyle = pg;
    g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  // a crack
  g.strokeStyle = 'rgba(60,90,110,0.45)';
  g.lineWidth = Math.max(2, rx * 0.012);
  g.lineCap = 'round';
  const kx = cx + rx * (0.15 + r() * 0.3);
  g.beginPath();
  g.moveTo(kx, cy - ry * 0.05);
  g.quadraticCurveTo(kx + rx * 0.08, cy + ry * 0.2, kx + rx * 0.02, cy + ry * 0.42);
  g.moveTo(kx + rx * 0.05, cy + ry * 0.18);
  g.lineTo(kx + rx * 0.16, cy + ry * 0.26);
  g.stroke();
  // moss cap: a lumpy blanket over the top, with drips running down
  const capY = cy - ry * (0.62 + r() * 0.08);
  const capRx = rx * (0.92 + r() * 0.06);
  const capRy = ry * 0.5;
  const mossTop = (gg) => {
    gg.beginPath();
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + (i / n) * Math.PI;
      gg.lineTo(cx + Math.cos(a) * capRx * 1.2, capY + Math.sin(a) * capRy * 1.6 - ry * 0.2);
    }
    // the lower edge: wavy, with a few drips
    const drips = [0.24, 0.5, 0.76].map((d) => [d + (r() - 0.5) * 0.1, (0.05 + r() * 0.1) * ry]);
    for (let i = n; i >= 0; i--) {
      const f = i / n;
      const xx = cx - capRx + f * capRx * 2;
      let yy = capY + Math.sin(f * Math.PI) * capRy * 0.45 + Math.sin(f * 17 + seed) * ry * 0.018;
      for (const [d, len] of drips) {
        const k = Math.exp(-(((f - d) / 0.07) ** 2));
        yy += k * len;
      }
      gg.lineTo(xx, yy);
    }
    gg.closePath();
  };
  // the moss's shaded underside first, then the moss
  g.save();
  g.translate(rx * 0.01, ry * 0.035);
  mossTop(g);
  g.fillStyle = 'rgba(40,110,80,0.75)';
  g.fill();
  g.restore();
  mossTop(g);
  const mg = g.createLinearGradient(0, cy - ry, 0, capY + capRy);
  mg.addColorStop(0, '#bff0a8');
  mg.addColorStop(0.45, '#7fd18e');
  mg.addColorStop(1, '#4fae7c');
  g.fillStyle = mg;
  g.fill();
  // lit fuzz on the moss: small lighter bumps along the top
  g.fillStyle = 'rgba(225,255,200,0.55)';
  for (let k = 0; k < 14; k++) {
    const a = Math.PI * (1.12 + r() * 0.5);
    const px = cx + Math.cos(a) * rx * (0.55 + r() * 0.3);
    const py = cy + Math.sin(a) * ry * (0.75 + r() * 0.15);
    g.beginPath();
    g.arc(px, py, rx * (0.02 + r() * 0.025), 0, TAU);
    g.fill();
  }
  // lichen dots
  const lich = ['rgba(255,236,150,0.85)', 'rgba(255,170,190,0.8)', 'rgba(220,250,190,0.85)'];
  for (let k = 0; k < 3; k++) {
    const lx = cx + (r() - 0.5) * rx * 1.2;
    const ly = cy + (0.05 + r() * 0.45) * ry;
    g.fillStyle = lich[k % 3];
    for (let d = 0; d < 6; d++) {
      g.beginPath();
      g.arc(lx + (r() - 0.5) * rx * 0.12, ly + (r() - 0.5) * ry * 0.08, rx * (0.008 + r() * 0.012), 0, TAU);
      g.fill();
    }
  }
  g.restore();
  // sprouts poking up from the moss
  if (opts.sprouts !== false) {
    for (let k = 0; k < 3; k++) {
      const a = Math.PI * (1.25 + k * 0.22 + (r() - 0.5) * 0.08);
      const px = cx + Math.cos(a) * rx * 0.86;
      const py = cy + Math.sin(a) * ry * 0.98;
      const sz = Math.max(10 * u, rx * 0.06) * (0.8 + r() * 0.4);
      g.strokeStyle = '#4fae7c';
      g.lineWidth = sz * 0.14;
      g.beginPath();
      g.moveTo(px, py + sz * 0.2);
      g.quadraticCurveTo(px + sz * 0.1, py - sz * 0.4, px, py - sz * 0.8);
      g.stroke();
      g.fillStyle = '#8fe09a';
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.ellipse(px + sd * sz * 0.28, py - sz * 0.78, sz * 0.3, sz * 0.14, sd * -0.5, 0, TAU);
        g.fill();
      }
    }
  }
}

/** A little scatter of pebbles at a boulder's foot. */
export function pebbles(g, x, base, spread, u, seed) {
  const r = rng(seed);
  for (let k = 0; k < 5; k++) {
    const px = x + (r() - 0.5) * spread;
    const pr = (8 + r() * 14) * u;
    const py = base + (r() - 0.3) * 10 * u;
    const p = blob(px, py - pr * 0.4, pr, pr * 0.65, r, 4, 0.05);
    toon(g, p, px, py - pr * 0.4, pr * 2, pr * 1.3, STONE, u);
  }
}
