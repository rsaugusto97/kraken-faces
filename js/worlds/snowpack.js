// Snowpack: crusty, clumpy snow lying on the rocks and the sand.
// Painted once per size, pixel by pixel from a noise field, so the edges break
// up into clumps the way real snow does instead of soft round blobs.
import { rng, smoothstep } from '../util.js';

// a small value-noise field with a few octaves
function makeNoise(seed) {
  const r = rng(seed);
  const N = 256;
  const tab = new Float32Array(N * N);
  for (let i = 0; i < tab.length; i++) tab[i] = r();
  const at = (x, y) => tab[(y & (N - 1)) * N + (x & (N - 1))];
  const val = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi);
    const b = at(xi + 1, yi);
    const c = at(xi, yi + 1);
    const d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x, y, oct = 4) => {
    let s = 0;
    let amp = 0.5;
    let f = 1;
    let tot = 0;
    for (let o = 0; o < oct; o++) {
      s += val(x * f + o * 31.7, y * f - o * 17.3) * amp;
      tot += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return s / tot;
  };
}

// turn a coverage field (0..1 per pixel) into shaded snow: white, a bright crust on top,
// a cool blue shadow along each clump's underside, and a little sparkle
function shade(cov, w, h, px, seed, core = null) {
  const out = new ImageData(w, h);
  const d = out.data;
  const r = rng(seed);
  const lip = Math.max(1, Math.round(3.5 * px));
  const top = Math.max(1, Math.round(1.6 * px));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const a = cov[i];
      if (a <= 0.01) continue;
      // with a core map, clumps are shaded by depth: white heart, cool blue edges
      const below = core ? a : y + lip < h ? cov[i + lip * w] : 0;
      const above = core ? a : y - top >= 0 ? cov[i - top * w] : 0;
      // the underside of a clump: cool shadow; its top: pure white
      const under = Math.max(0, a - below);
      const crest = Math.max(0, a - above);
      const grain = 0.985 + r() * 0.015;
      let R = 246 * grain;
      let G = 250 * grain;
      let B = 255;
      R += (255 - R) * crest;
      G += (255 - G) * crest;
      R -= 70 * under;
      G -= 52 * under;
      B -= 24 * under;
      if (core) {
        const e = 1 - core[i];
        R -= 48 * e;
        G -= 30 * e;
        B -= 8 * e;
      }
      if (r() < 0.004) R = G = B = 255; // glints
      const k = i * 4;
      d[k] = R;
      d[k + 1] = G;
      d[k + 2] = B;
      d[k + 3] = Math.min(255, a * 255);
    }
  }
  return out;
}

function toCanvas(img, W, H) {
  const s = document.createElement('canvas');
  s.width = img.width;
  s.height = img.height;
  s.getContext('2d').putImageData(img, 0, 0);
  // scale up to the full layer, smoothing the half-res edges a touch
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(s, 0, 0, W, H);
  return c;
}

const RES = 0.5; // paint at half the device resolution; it's soft-focus scenery anyway

/**
 * Snow lying on the rocks of a layer: a thick crust on top that breaks into clumps
 * lower down, and a sugar dusting over the rest. Works from the layer's own shapes.
 * keep(x01) can limit it to part of the layer (e.g. skip the front grass).
 */
export function rockSnow(src, u, dpr, keep = null, seed = 5) {
  const w = Math.max(1, Math.round(src.width * RES));
  const h = Math.max(1, Math.round(src.height * RES));
  const t = document.createElement('canvas');
  t.width = w;
  t.height = h;
  const tg = t.getContext('2d');
  tg.drawImage(src, 0, 0, w, h);
  const al = tg.getImageData(0, 0, w, h).data;
  const unit = u * dpr * (w / src.width); // one design unit in working pixels
  const noise = makeNoise(seed);
  const cov = new Float32Array(w * h);
  const depth = new Float32Array(w);
  const big = 16 * unit; // size of the clumps
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const solid = al[i * 4 + 3] > 140;
      if (!solid) {
        depth[x] = 0;
        continue;
      }
      depth[x] += 1;
      if (keep && !keep(x / w)) continue;
      const dU = depth[x] / unit; // how far down from the rock's top edge, in u
      // a broad patchiness so some stones hold more snow than others
      const broad = noise(x / (120 * unit) + 7, y / (120 * unit), 2);
      const n = noise(x / big, y / (big * 0.8), 4);
      // the crust: solid for the first few u, then breaking up into clumps further down
      // a thick blanket over the crown, breaking into clumps on the shoulders
      const reach = 30 + broad * 60;
      const thr = 0.12 + smoothstep(reach * 0.5, reach, dU) * 0.42 + smoothstep(reach, reach * 2.6, dU) * 0.3;
      let a = smoothstep(thr - 0.035, thr + 0.035, n);
      // a sugar dusting over the whole stone
      const fine = noise(x / (2.2 * unit) + 50, y / (2.2 * unit), 2);
      a = Math.max(a, smoothstep(0.74, 0.8, fine) * (0.5 + 0.4 * (1 - smoothstep(0, 220, dU))));
      // fade right at the rock's silhouette edge so it doesn't halo
      cov[i] = a * (al[i * 4 + 3] / 255);
    }
  }
  return toCanvas(shade(cov, w, h, unit, seed + 1), src.width, src.height);
}

/**
 * Snow on the sand. heavy=false: a frosting and small clumps, thicker along the back edge
 * and at the rocks' feet. heavy=true: deep crusty drifts banked at the sides and up close,
 * with a bare, trodden path through the middle.
 */
export function groundSnow(L, heavy, seed = 11) {
  const { W, H, u, dpr } = L;
  const w = Math.max(1, Math.round(W * dpr * RES));
  const h = Math.max(1, Math.round(H * dpr * RES));
  const s = w / W; // working px per CSS px
  const unit = u * s;
  const noise = makeNoise(seed);
  const cov = new Float32Array(w * h);
  const core = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    const X = x / s;
    const gy = L.groundAt(X) * s;
    const xf = x / w;
    // the rocks' feet: snow banks up against them
    const side = Math.max(smoothstep(0.32, 0.06, xf), smoothstep(0.74, 0.96, xf));
    for (let y = Math.max(0, Math.floor(gy - 3 * unit)); y < h; y++) {
      const i = y * w + x;
      const near = Math.max(0, (y - gy) / Math.max(1, h - gy)); // 0 at the back edge, 1 at the lens
      // perspective: clumps stretch wide and grow toward the viewer
      const sc = 16 + near * 40;
      const n = noise(x / (sc * 1.3 * unit), y / (sc * unit), 3);
      const broad = noise(x / (260 * unit) + 3, y / (90 * unit), 2);
      // a bright lip along the back edge of the sand
      const rim = 1 - smoothstep(0, 9 * unit, Math.abs(y - gy - 2 * unit));
      let bias;
      if (heavy) {
        // a path the width of the middle, trodden clear; deep everywhere else
        const path = Math.exp(-(((xf - 0.5) / 0.17) ** 2)) * smoothstep(0.05, 0.4, near);
        bias = 0.02 + side * 0.3 + near * 0.08 + (broad - 0.5) * 0.4 - path * 0.4;
      } else {
        bias = -0.18 + side * 0.22 + (1 - smoothstep(0, 0.18, near)) * 0.2 + (broad - 0.5) * 0.35;
      }
      const thr = 0.6 - bias;
      let a = smoothstep(thr - 0.025, thr + 0.015, n);
      // how deep into the drift: lit and white in the heart, blue-shadowed toward the edges and underside
      core[i] = Math.max(smoothstep(thr, thr + 0.16, n), rim * 0.7);
      a = Math.max(a, rim * (heavy ? 1 : 0.85));
      // frost grains everywhere
      const fine = noise(x / (3 * unit) + 90, y / (3 * unit), 1);
      a = Math.max(a, smoothstep(0.9, 0.95, fine) * (heavy ? 0.5 : 0.8));
      // ease in over the sand's back edge
      cov[i] = a * smoothstep(gy - 3 * unit, gy + 1 * unit, y);
    }
  }
  const flat = toCanvas(shade(cov, w, h, unit, seed + 2, core), Math.ceil(W * dpr), Math.ceil(H * dpr));
  // each drift casts a soft blue shadow on the sand just below it, so it sits up off the ground
  const c = document.createElement('canvas');
  c.width = flat.width;
  c.height = flat.height;
  const g = c.getContext('2d');
  const sh = document.createElement('canvas');
  sh.width = flat.width;
  sh.height = flat.height;
  const sg = sh.getContext('2d');
  sg.drawImage(flat, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = 'rgb(70,100,140)';
  sg.fillRect(0, 0, sh.width, sh.height);
  g.filter = `blur(${(2.5 * u * dpr).toFixed(1)}px)`;
  g.globalAlpha = 0.45;
  g.drawImage(sh, 0, 3 * u * dpr);
  g.filter = 'none';
  g.globalAlpha = 1;
  g.drawImage(flat, 0, 0);
  return { c, W, H, dpr };
}

/** A copy for night: the same snow, in cool moonlit blue. */
export function nightSnow(c) {
  const n = document.createElement('canvas');
  n.width = c.width;
  n.height = c.height;
  const g = n.getContext('2d');
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(30,58,120,0.55)';
  g.fillRect(0, 0, n.width, n.height);
  return n;
}
