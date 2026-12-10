// The water world v4: the cooler's close-up, opened out to the whole desktop.
//
// What works on the cooler is that Drip is the hero: big, close, in deep blue water full
// of light. So the desktop is a close shot too, like a camera with a shallow focus: Drip
// on a soft sand mound in sharp focus, the world behind him melting into blue (an arch,
// kelp, spires, all soft and fogged), blurred coral framing the corners, bokeh drifting
// past the lens. The glass pipe from the cooler comes down on the right.

import { TAU, clamp, hex, mix, rgb, rng, smoothstep } from '../util.js';
import { createView, outside } from './common.js';
import { drawFish, glow, surface } from './aquarium2.js';

const C = {
  top: hex('#5cc8f0'), mid: hex('#1f86c6'), deep: hex('#0b3d78'),
  nightTop: hex('#12306a'), nightDeep: hex('#030c26'), stormTop: hex('#4d7a96'),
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

function kelpStalk(g, x, base, h, u, col, leafCol, ph, sway = 0) {
  const seg = 14;
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    pts.push([x + Math.sin(ph + f * 2.4) * 30 * u * f + sway * f * f * 60 * u, base - f * h]);
  }
  g.strokeStyle = col;
  g.lineWidth = 10 * u;
  g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.stroke();
  g.fillStyle = leafCol;
  for (let i = 1; i < seg; i++) {
    const [px, py] = pts[i];
    const side = i % 2 ? 1 : -1;
    g.save();
    g.translate(px, py);
    g.rotate(side * 0.95 + Math.sin(ph * 3 + i) * 0.15);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(22 * u, -26 * u, 18 * u, -70 * u, 0, -88 * u);
    g.bezierCurveTo(-16 * u, -66 * u, -14 * u, -24 * u, 0, 0);
    g.fill();
    g.restore();
  }
}

/** The far world: soft and fogged, like it's out of focus behind Drip. */
function paintFar(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const r = rng(3);
  g.filter = `blur(${(16 * u).toFixed(1)}px)`;
  // distant spires
  for (let i = 0; i < 9; i++) {
    const x = (i + 0.5) / 9 * W + (r() - 0.5) * 80 * u;
    const h = H * (0.3 + r() * 0.3);
    const w = (60 + r() * 70) * u;
    g.fillStyle = `rgba(40,120,180,${0.35 + r() * 0.15})`;
    g.beginPath();
    g.moveTo(x - w, H * 0.78);
    g.quadraticCurveTo(x - w * 0.5, H * 0.78 - h, x, H * 0.78 - h - 20 * u);
    g.quadraticCurveTo(x + w * 0.5, H * 0.78 - h, x + w, H * 0.78);
    g.fill();
  }
  // a great arch on the left, far off
  g.fillStyle = 'rgba(30,100,160,0.55)';
  g.beginPath();
  g.ellipse(W * 0.22, H * 0.8, W * 0.17, H * 0.52, 0, Math.PI, 0);
  g.ellipse(W * 0.22, H * 0.8, W * 0.11, H * 0.4, 0, 0, Math.PI, true);
  g.closePath();
  g.fill();
  // coral glow on the arch
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * (1.05 + r() * 0.9);
    const x = W * 0.22 + Math.cos(a) * W * 0.16;
    const y = H * 0.8 + Math.sin(a) * H * 0.5;
    g.fillStyle = ['rgba(255,140,180,0.5)', 'rgba(255,170,110,0.45)', 'rgba(180,140,255,0.5)'][i % 3];
    g.beginPath();
    g.arc(x, y, (20 + r() * 30) * u, 0, TAU);
    g.fill();
  }
  // kelp forest silhouettes
  for (let i = 0; i < 12; i++) {
    const x = r() * W;
    kelpStalk(g, x, H * 0.85, H * (0.5 + r() * 0.35), u, 'rgba(30,110,120,0.5)', 'rgba(40,130,120,0.45)', r() * 6);
  }
  // a far bank of sand
  const sg = g.createLinearGradient(0, H * 0.7, 0, H);
  sg.addColorStop(0, 'rgba(110,190,215,0.9)');
  sg.addColorStop(1, 'rgba(150,200,210,1)');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(0, H);
  g.lineTo(0, H * 0.76);
  g.quadraticCurveTo(W * 0.5, H * 0.7, W, H * 0.77);
  g.lineTo(W, H);
  g.fill();
  g.filter = 'none';
  return c;
}

/** The middle distance: a little soft, closer and more coloured. */
function paintMid(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  const r = rng(17);
  g.filter = `blur(${(6 * u).toFixed(1)}px)`;
  // coral reef along a ledge behind the mound
  const ledge = (x) => H * 0.76 - Math.sin(x / W * Math.PI) * 30 * u;
  g.fillStyle = '#5aa8c4';
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 20 * u) g.lineTo(x, ledge(x));
  g.lineTo(W, H);
  g.fill();
  const pals = [['#ffc0d4', '#ff7fa8', '#c45080'], ['#ffd6a8', '#ff9a5a', '#c8602e'], ['#e2ccff', '#a884ee', '#6e4fc0'], ['#c8fff0', '#56d0b8', '#2a8c80']];
  for (let i = 0; i < 26; i++) {
    let x = r() * W;
    if (Math.abs(x - W * 0.45) < W * 0.14) x = x < W * 0.45 ? x - W * 0.12 : x + W * 0.12;
    const y = ledge(x) + 6 * u;
    const p = pals[i % pals.length];
    const s = (26 + r() * 30) * u;
    for (let k = 0; k < 5; k++) ball(g, x + (r() - 0.5) * s * 1.6, y - r() * s, s * (0.4 + r() * 0.4), p[0], p[1], p[2]);
  }
  g.filter = 'none';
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
  // soft ripples following the mound
  g.save();
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 10 * u) g.lineTo(x, gy(x));
  g.lineTo(W, H);
  g.clip();
  for (let i = 1; i < 9; i++) {
    const dy = i * i * 3.2 * u + 14 * u;
    g.strokeStyle = `rgba(190,150,95,${0.12 + i * 0.015})`;
    g.lineWidth = (1.5 + i * 0.4) * u;
    g.beginPath();
    for (let x = 0; x <= W; x += 14 * u) {
      const y = gy(x) + dy + Math.sin(x * 0.006 + i * 1.3) * (3 + i) * u;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.strokeStyle = `rgba(255,252,240,${0.18 + i * 0.02})`;
    g.beginPath();
    for (let x = 0; x <= W; x += 14 * u) {
      const y = gy(x) + dy - g.lineWidth + Math.sin(x * 0.006 + i * 1.3) * (3 + i) * u;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
  // a few pebbles and a shell, placed
  const peb = (x, dy, s) => {
    const y = gy(x) + dy;
    g.fillStyle = 'rgba(120,90,50,0.25)';
    g.beginPath();
    g.ellipse(x + s * 0.3, y + s * 0.5, s * 1.3, s * 0.4, 0, 0, TAU);
    g.fill();
    g.save();
    g.translate(x, y);
    g.scale(1, 0.75);
    ball(g, 0, 0, s, '#ffffff', '#c3cdd2', '#7d8c95');
    g.restore();
  };
  peb(W * 0.3, 40 * u, 10 * u);
  peb(W * 0.32, 52 * u, 7 * u);
  peb(W * 0.58, 70 * u, 12 * u);
  peb(W * 0.6, 60 * u, 7 * u);
  peb(W * 0.7, 30 * u, 8 * u);
  return c;
}

/** Big blurred coral and grass in the bottom corners, right in front of the lens. */
function paintFront(L) {
  const { W, H, u, dpr } = L;
  const { c, g } = makeLayer(W, H, dpr);
  g.filter = `blur(${(14 * u).toFixed(1)}px)`;
  // seagrass blades bottom-left, a coral fan and grass bottom-right, all close to the lens
  const blade = (x, h, lean, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x - 14 * u, H + 20 * u);
    g.quadraticCurveTo(x + lean * 0.3, H - h * 0.5, x + lean, H - h);
    g.quadraticCurveTo(x + lean * 0.3 + 10 * u, H - h * 0.5, x + 14 * u, H + 20 * u);
    g.fill();
  };
  for (let i = 0; i < 8; i++) blade(W * 0.015 + i * 26 * u, (240 + (i % 3) * 90) * u, (i - 3) * 22 * u, i % 2 ? '#1f6a5a' : '#2a7d66');
  const fan = g.createRadialGradient(W * 0.97, H * 1.02, 10 * u, W * 0.97, H * 1.02, 200 * u);
  fan.addColorStop(0, '#ff9ec0');
  fan.addColorStop(1, 'rgba(210,80,130,0.85)');
  g.fillStyle = fan;
  g.beginPath();
  g.moveTo(W * 0.98, H + 20 * u);
  g.bezierCurveTo(W * 0.98 - 190 * u, H - 40 * u, W * 0.98 - 140 * u, H - 220 * u, W * 0.98, H - 210 * u);
  g.bezierCurveTo(W * 0.98 + 150 * u, H - 210 * u, W * 0.98 + 160 * u, H - 40 * u, W * 0.98, H + 20 * u);
  g.fill();
  for (let i = 0; i < 4; i++) blade(W * 0.86 + i * 22 * u, (160 + (i % 2) * 70) * u, (i - 1) * 20 * u, '#235f55');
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

export function createAquariumDesk() {
  const view = createView();
  let cache = null;
  const bokeh = [];
  const bubbles = [];
  const ripples = [];
  const puffs = [];
  const splash = [];
  const fish = [];
  let flow = 0;
  let flash = 0;
  let live = null;
  let garden = 0.6;

  function setup(L) {
    const { W, H, u } = L;
    cache = { W, H, dpr: L.dpr, far: paintFar(L), mid: paintMid(L), ground: paintGround(L), front: paintFront(L) };
    live = document.createElement('canvas');
    live.width = Math.ceil(W / 4);
    live.height = Math.ceil(H / 4);
    bokeh.length = 0;
    for (let i = 0; i < 26; i++) bokeh.push({ x: R0() * W, y: R0() * H, r: between(6, 30) * u, a: between(0.05, 0.16), v: between(4, 14) * u, ph: R0() * TAU });
    fish.length = 0;
    const sp = [
      { body: '#ffd23f', belly: '#fff1a8', fin: '#f2b400', len: 50 },
      { body: '#c46cf0', belly: '#ffd0ff', fin: '#ffcf3f', len: 42 },
      { body: '#ff8a3c', belly: '#ffd2a8', fin: '#ff6a1c', stripes: '#ffffff', len: 46 },
    ];
    for (let i = 0; i < 5; i++) {
      const f = { far: i >= 2, sp: sp[i % 3], s: i >= 2 ? between(0.8, 1.0) : between(1.5, 1.9), x: between(W * 0.2, W * 0.8), vx: between(30, 50) * u * (i % 2 ? 1 : -1), vy: 0, ph: R0() * TAU, wag: 6, flee: 0 };
      f.base = i >= 2 ? between(H * 0.25, H * 0.55) : between(H * 0.18, H * 0.4);
      f.y = f.base;
      f.cruise = Math.abs(f.vx);
      f.flip = Math.sign(f.vx);
      fish.push(f);
    }
  }

  const world = {
    id: 'aquarium',
    indoors: false,
    hasTube: true,
    layout(W, H, dpr = 1) {
      const u = Math.min(H / 1080, W / 1700);
      const groundAt = (x) => H * 0.8 - Math.sin(clamp(x / W) * Math.PI) * H * 0.07 + Math.sin(x / W * 9) * 6 * u;
      const pipeX = W * 0.86;
      const elbowY = groundAt(pipeX) - 190 * u;
      const mouth = { x: pipeX - 200 * u, y: elbowY };
      const spot = (fx) => ({ x: W * fx, y: groundAt(W * fx) + 10 * u });
      return {
        u, W, H, dpr, groundAt, pipeX, elbowY, mouth,
        ground: groundAt(W * 0.5),
        floorY: H * 0.74,
        surfaceY: H * 0.03,
        poolX: mouth.x,
        scale: 1.0 * u,
        board: { x: W * 0.03, y: H * 0.06, w: 320 * u },
        spots: {
          hatch: { x: mouth.x - 230 * u, y: groundAt(mouth.x - 230 * u) + 10 * u },
          middle: spot(0.48), garden: spot(0.62), rock: spot(0.4), bed: spot(0.34), board: spot(0.3), rug: spot(0.55),
        },
      };
    },
    tubeAt() {
      return { x: 0, y: 0, a: 0 };
    },
    burst(L) {
      const { u } = L;
      for (let k = 0; k < 24; k++) {
        const a = Math.PI + (R0() - 0.5) * 1.6;
        const v = between(80, 260) * u;
        splash.push({ x: L.mouth.x, y: L.mouth.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * u, r: between(3, 8) * u, a: 1 });
      }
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
      const grey = clamp(o.cover * 0.3 + (o.kind === 'storm' ? 0.4 : 0) + (o.kind === 'rain' ? 0.15 : 0), 0, 0.75);
      const day = 1 - o.dark;
      let top = mix(mix(C.top, C.stormTop, grey), C.nightTop, o.dark);
      top = mix(top, C.dusk, o.dusk * 0.4 * day);
      const wg = g.createLinearGradient(0, 0, 0, H);
      wg.addColorStop(0, rgb(top));
      wg.addColorStop(0.45, rgb(mix(C.mid, C.nightTop, o.dark)));
      wg.addColorStop(1, rgb(mix(C.deep, C.nightDeep, o.dark)));
      g.fillStyle = wg;
      g.fillRect(0, 0, W, H);
      const lg = g.createRadialGradient(W * 0.5, -H * 0.15, 0, W * 0.5, -H * 0.15, H);
      lg.addColorStop(0, `rgba(230,255,255,${0.6 * day * (1 - grey * 0.6)})`);
      lg.addColorStop(1, 'rgba(230,255,255,0)');
      g.fillStyle = lg;
      g.fillRect(0, 0, W, H);
      g.save();
      g.beginPath();
      g.rect(0, 0, W, L.surfaceY + 2 * u);
      g.clip();
      g.filter = `blur(${(5 * u).toFixed(1)}px)`;
      view.draw(g, env, 0, -L.surfaceY * 4, W, L.surfaceY * 6 + W * 0.02, 200);
      g.filter = 'none';
      g.restore();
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
      const kelpCol = rgb(mix(mix(hex('#2c8a6e'), hex('#2a86b0'), 0.35), hex('#0e3a44'), o.dark * 0.7));
      const leafCol = rgb(mix(mix(hex('#45b585'), hex('#3a9ec4'), 0.35), hex('#14504c'), o.dark * 0.7));
      [[0.05, 0.62], [0.13, 0.78], [0.27, 0.58], [0.69, 0.7], [0.77, 0.55], [0.97, 0.66]].forEach(([fx, fh], i) => {
        kelpStalk(lg2, W * fx, H * 0.86, H * fh, u * 1.25, kelpCol, leafCol, t * 0.55 + i * 1.7, Math.sin(t * 0.3 + i) * 0.4);
      });
      for (const f of fish) {
        f.x += f.vx * dt;
        f.y = f.base + Math.sin(t * 0.5 + f.ph) * 20 * u;
        if ((f.x > W + 150 * u && f.vx > 0) || (f.x < -150 * u && f.vx < 0)) f.vx = -f.vx;
        f.flip += (Math.sign(f.vx) - f.flip) * Math.min(1, dt * 4);
        if (f.far) drawFish(lg2, f, t, u, 0);
      }
      g.drawImage(cache.mid, 0, 0, W, H);
      g.save();
      g.globalAlpha = 0.8;
      g.filter = `blur(${(5 * u).toFixed(1)}px)`;
      g.drawImage(live, 0, 0, W, H);
      g.filter = 'none';
      g.restore();
      // fog between the middle and Drip's mound
      const fg = g.createLinearGradient(0, H * 0.5, 0, H * 0.85);
      fg.addColorStop(0, 'rgba(120,200,235,0)');
      fg.addColorStop(1, `rgba(120,200,235,${0.35 * day})`);
      g.fillStyle = fg;
      g.fillRect(0, H * 0.5, W, H * 0.35);
      g.drawImage(cache.ground, 0, 0, W, H);
      const load = sys && sys.cpuLoad != null ? sys.cpuLoad : 0.25;
      flow += dt * (110 + load * 300) * u;
      // in-focus details on the mound: swaying sea plants, his garden, a starfish
      const gy = L.groundAt;
      const tuft = (x, h, n, cols, ph) => {
        for (let k = 0; k < n; k++) {
          const bx = x + (k - n / 2) * 12 * u;
          const hh = h * (0.65 + ((k * 37) % 10) / 22);
          const sway = Math.sin(t * 1.1 + ph + k * 0.7) * 12 * u + (k - n / 2) * 8 * u + (drip && drip.visible && drip.moving ? Math.sign(bx - drip.x) * Math.exp(-(((bx - drip.x) / (120 * u)) ** 2)) * 30 * u : 0);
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
      tuft(W * 0.155, 130 * u, 7, ['#8ee89a', '#2e8f58'], 0);
      tuft(W * 0.245, 85 * u, 5, ['#9ff0d0', '#2f8f78'], 2);
      tuft(W * 0.725, 110 * u, 6, ['#8ee89a', '#2e8f58'], 4);
      const bubbleClump = (x, s, pal) => {
        const pts = [[-0.5, 0.1, 0.5], [0.4, 0.15, 0.45], [0, -0.35, 0.55], [-0.2, 0.3, 0.4], [0.55, -0.2, 0.35]];
        for (const [dx, dy, r] of pts) {
          const cx = x + dx * s;
          const cy = gy(x) - s * 0.35 + dy * s;
          const bg = g.createRadialGradient(cx - r * s * 0.35, cy - r * s * 0.4, r * s * 0.1, cx, cy, r * s);
          bg.addColorStop(0, pal[0]);
          bg.addColorStop(0.55, pal[1]);
          bg.addColorStop(1, pal[2]);
          g.fillStyle = bg;
          g.beginPath();
          g.arc(cx, cy, r * s, 0, TAU);
          g.fill();
        }
      };
      bubbleClump(W * 0.2, 46 * u, ['#ffd6e4', '#ff86ad', '#c0507c']);
      bubbleClump(W * 0.77, 38 * u, ['#e6d6ff', '#a986f0', '#6c4fbf']);
      // the garden next to his spot: sprouts that grow and flower when he waters them
      garden = env.home ? env.home.garden : garden;
      const gx = L.spots.garden.x + 90 * u;
      for (let k = 0; k < 3; k++) {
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
      g.translate(W * 0.36, gy(W * 0.36) + 46 * u);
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
      for (const f of fish) if (!f.far) drawFish(g, f, t, u, 0);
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
      }
      if (drip && drip.landed) {
        for (let k = 0; k < 18; k++) {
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
        g.fillStyle = `rgba(255,245,225,${p.a})`;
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
      if (R0() < dt * 2) bubbles.push({ x: L.mouth.x - 10 * u, y: L.mouth.y, r: between(3, 7) * u, v: between(60, 110) * u, ph: R0() * TAU });
      if (R0() < dt * 1) bubbles.push({ x: R0() * W, y: H * 0.8, r: between(2, 5) * u, v: between(40, 80) * u, ph: R0() * TAU });
      g.lineWidth = 1.8 * u;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.ph += dt * 3;
        if (b.y < L.surfaceY + 4 * u) {
          ripples.push({ x: b.x, r: 2 * u, a: 0.5 });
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
      surface(g, L, t, o, u);
      g.save();
      const sw = Math.sin(t * 0.6) * 0.008;
      g.transform(1, 0, sw, 1, -sw * H, 0);
      g.drawImage(cache.front, 0, 0, W, H);
      g.restore();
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
        g.save();
        g.globalCompositeOperation = 'lighter';
        glow(g, L.mouth.x, L.mouth.y, 200 * u, `rgba(90,220,255,${0.4 * o.dark})`);
        // the reef glows at night: soft coloured lights in the distance, the pipe, the clumps
        const lights = [[0.08, 0.72, '255,120,190'], [0.2, 0.3, '120,230,255'], [0.3, 0.7, '190,140,255'], [0.62, 0.72, '255,170,120'], [0.7, 0.35, '120,255,220'], [0.82, 0.74, '255,120,190'], [0.95, 0.7, '190,140,255'], [0.45, 0.25, '120,230,255']];
        lights.forEach(([fx, fy, col], i) => glow(g, W * fx, H * fy, (90 + (i % 3) * 40) * u, `rgba(${col},${o.dark * (0.22 + 0.12 * Math.sin(t * 0.9 + i * 1.3))})`));
        glow(g, W * 0.2, L.groundAt(W * 0.2) - 20 * u, 70 * u, `rgba(255,140,190,${0.35 * o.dark})`);
        glow(g, W * 0.77, L.groundAt(W * 0.77) - 20 * u, 60 * u, `rgba(190,150,255,${0.35 * o.dark})`);
        for (const f of [0.2, 0.5, 0.8]) glow(g, L.pipeX, L.elbowY * f, 90 * u, `rgba(90,220,255,${0.18 * o.dark})`);
        g.restore();
      }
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
