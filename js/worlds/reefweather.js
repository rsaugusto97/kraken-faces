// The real weather, felt from under the water. Drip's reef sits beneath the surface, so
// the weather shows the way it would to a diver looking up:
//   rain    drops pock the surface: little rings, bright plunges and fizzing bubbles
//   snow    flakes touch down on the surface and melt into soft white dots
//   cold    the surface freezes over: a slab of ice with cracks, frost and trapped
//           bubbles, snow lying on top as shadows, the light turning cool and dim
//   wind    the surface chops and the water pushes the kelp along in gusts
//   storm   dark, choppy water and lightning that flashes through it (Drip jumps)
//   fog     a milky veil that swallows the far reef
//   heat    warm, bright, shimmering water
// Everything eases in and out, so a change in the forecast drifts in rather than snaps.

import { TAU, clamp, rng, smoothstep } from '../util.js';
import { describe } from '../weather.js';

const R = rng(77);
const between = (a, b) => a + R() * (b - a);
const ease = (v, to, k, dt) => v + (to - v) * Math.min(1, dt * k);

// Looking up at the surface from below, at an angle: the underside of the surface is a
// ceiling that recedes. z = 0 is far away (high on screen), z = 1 is right overhead (low,
// big). Matches the ripples of light the reef draws on its ceiling.
export const ceilY = (L, z) => L.surfaceY + (4 + (z * 8) ** 2 * 2.2) * L.u;
const sizeAt = (z) => 0.35 + z * 1.15;

/** What the weather wants the water to look like, 0..1 each. */
export function weatherTargets(w, o) {
  const d = w ? describe(w.code) : { kind: o ? o.kind : 'partly', intensity: 0 };
  const kind = d.kind;
  const temp = w && w.temp != null ? w.temp : 10;
  const feels = w && w.feels != null ? w.feels : temp;
  const code = w ? Number(w.code) : 0;
  const freezingRain = [56, 57, 66, 67].includes(code);
  return {
    rain: kind === 'rain' || kind === 'storm' ? Math.max(0.3, d.intensity || 0.5) : 0,
    snow: kind === 'snow' ? Math.max(0.3, d.intensity || 0.5) : 0,
    storm: kind === 'storm' ? 1 : 0,
    fog: kind === 'fog' ? 1 : 0,
    // a hard freeze turns the surface to ice; freezing rain glazes it
    ice: Math.max(smoothstep(-2, -10, temp), freezingRain ? 0.7 : 0),
    bitter: smoothstep(-15, -35, feels),
    wind: clamp(((w && (w.gust || w.wind * 1.5)) || 10) / 85),
    heat: smoothstep(24, 33, feels),
    grey: clamp((w ? w.cover / 100 : 0.3) * 0.5 + (kind === 'rain' ? 0.25 : 0) + (kind === 'storm' ? 0.5 : 0) + (kind === 'fog' ? 0.3 : 0) + (kind === 'snow' ? 0.15 : 0)),
  };
}

// A lightning bolt: a jagged main channel by midpoint displacement, with forks that
// split off and taper. Returns polylines [{ pts, w }] (w = width factor, 1 = main).
function makeBolt(x0, y0, x1, y1, u, r) {
  const jag = (a, b, rough, depth) => {
    let pts = [a, b];
    for (let d = 0; d < depth; d++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1];
        const q = pts[i];
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const nx = -(q[1] - p[1]) / (len || 1);
        const ny = (q[0] - p[0]) / (len || 1);
        const off = (r() - 0.5) * len * rough;
        next.push([(p[0] + q[0]) / 2 + nx * off, (p[1] + q[1]) / 2 + ny * off], q);
      }
      pts = next;
      rough *= 0.92;
    }
    return pts;
  };
  const main = jag([x0, y0], [x1, y1], 0.55, 6);
  const out = [{ pts: main, w: 1 }];
  const forks = 3 + Math.floor(r() * 3);
  for (let f = 0; f < forks; f++) {
    const i = 6 + Math.floor(r() * (main.length * 0.7));
    const at = main[Math.min(i, main.length - 2)];
    const side = r() < 0.5 ? -1 : 1;
    const len = (90 + r() * 170) * u;
    const ang = Math.PI / 2 + side * (0.4 + r() * 0.7);
    const end = [at[0] + Math.cos(ang) * len, at[1] + Math.sin(ang) * len];
    const fork = jag(at, end, 0.6, 4);
    out.push({ pts: fork, w: 0.45 });
    if (r() < 0.6) {
      const j = 3 + Math.floor(r() * (fork.length - 5));
      const b = fork[j];
      const a2 = ang + side * (0.3 + r() * 0.5);
      const l2 = len * (0.35 + r() * 0.3);
      out.push({ pts: jag(b, [b[0] + Math.cos(a2) * l2, b[1] + Math.sin(a2) * l2], 0.6, 3), w: 0.25 });
    }
  }
  return out;
}

export function createReefWeather() {
  const S = { rain: 0, snow: 0, storm: 0, fog: 0, ice: 0, bitter: 0, wind: 0, heat: 0, grey: 0 };
  let primed = false;
  const drops = []; // rain hitting the surface
  const dots = []; // snowflakes melting on the surface
  const plunges = []; // bubbles a raindrop drags down
  const trapped = []; // bubbles pooled under the ice
  const glaze = []; // freezing rain / sleet ticking on the ice
  let drifts = []; // snow lying on the ice, seen from below as soft shadows
  let snowLay = 0; // how much snow lies on the ice (builds while it snows)
  let iceTex = null;
  let iceKey = '';
  let flash = 0;
  let flashQ = []; // upcoming pulses of a lightning strike
  let nextBolt = 20;
  let thunderIn = -1;
  let bolt = null;
  let lastStrike = 0;
  let clock = 0;
  let iceRising = false;
  let thawFrom = 0; // > 0 while the ice is breaking up: the ice level it started from
  let cuts = null; // where the sheet cracks into floes
  let aurora = 0;
  let auroraSeen = false;
  let gustPh = 0;
  let lastDt = 1 / 30;

  // the ice ceiling's look: frost, cracks and old bubbles in perspective, painted once per size
  function paintIce(L) {
    const { W, u, dpr } = L;
    const top = L.surfaceY - 8 * u;
    const H2 = ceilY(L, 1.12) - top + 30 * u;
    const c = document.createElement('canvas');
    c.width = Math.ceil(W * dpr);
    c.height = Math.ceil(H2 * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, -0 * dpr, -top * dpr);
    const r = rng(5);
    const rb = (a, b) => a + r() * (b - a);
    const Y = (z) => ceilY(L, z);
    const edge = (x) => Y(1.04) + (Math.sin(x / (190 * u)) * 7 + Math.sin(x / (61 * u) + 1.3) * 4 + Math.sin(x / (21 * u)) * 1.6) * u;
    // the sheet: bright frosty white far away, clearer and bluer overhead
    const body = g.createLinearGradient(0, top, 0, Y(1.1));
    body.addColorStop(0, 'rgba(240,250,255,0.96)');
    body.addColorStop(0.35, 'rgba(214,238,250,0.82)');
    body.addColorStop(0.8, 'rgba(178,222,244,0.6)');
    body.addColorStop(1, 'rgba(160,214,240,0.5)');
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(0, top);
    g.lineTo(W, top);
    for (let x = W; x >= -8 * u; x -= 8 * u) g.lineTo(x, edge(x));
    g.closePath();
    g.fill();
    g.save();
    g.clip();
    // frost: crystals, denser and finer in the distance
    for (let i = 0; i < W / (2.5 * u); i++) {
      const z = r() ** 1.6;
      const x = rb(0, W);
      const y = Y(z) + rb(-3, 3) * u;
      g.fillStyle = `rgba(255,255,255,${rb(0.08, 0.3)})`;
      g.beginPath();
      g.ellipse(x, y, rb(1, 4) * u * sizeAt(z), rb(0.5, 1.6) * u * sizeAt(z), 0, 0, TAU);
      g.fill();
    }
    // pressure ridges: soft brighter bands across the ice
    for (let i = 0; i < 5; i++) {
      const z = rb(0.2, 0.95);
      g.strokeStyle = `rgba(255,255,255,${rb(0.12, 0.25)})`;
      g.lineWidth = rb(4, 10) * u * sizeAt(z);
      g.beginPath();
      for (let x = 0; x <= W; x += 30 * u) (x ? g.lineTo : g.moveTo).call(g, x, Y(z + Math.sin(x / (300 * u) + i) * 0.04));
      g.stroke();
    }
    // cracks: long wandering lines with branches, wider when they're overhead
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const n = Math.max(8, Math.round(W / (110 * u)));
    for (let i = 0; i < n; i++) {
      let x = rb(-50, W) * 1;
      let z = rb(0.15, 1);
      let a = rb(-0.4, 0.4);
      const steps = Math.floor(rb(14, 34));
      const pts = [[x, z]];
      const branches = [];
      for (let k = 0; k < steps; k++) {
        a += rb(-0.5, 0.5);
        x += Math.cos(a) * rb(10, 26) * u;
        z = clamp(z + Math.sin(a) * rb(0.01, 0.05), 0.05, 1.05);
        pts.push([x, z]);
        if (r() < 0.22) branches.push([x, z, a + (r() < 0.5 ? 1 : -1) * rb(0.7, 1.3)]);
      }
      const line = (list, w, col) => {
        g.strokeStyle = col;
        g.beginPath();
        list.forEach(([px, pz], j) => {
          g.lineWidth = w * sizeAt(pz);
          (j ? g.lineTo : g.moveTo).call(g, px, Y(pz));
        });
        g.stroke();
      };
      line(pts, 4 * u, 'rgba(90,160,210,0.16)');
      line(pts, 1.4 * u, `rgba(255,255,255,${rb(0.55, 0.9)})`);
      for (const [bx, bz, ba] of branches) {
        const b2 = [[bx, bz]];
        let xx = bx;
        let zz = bz;
        for (let k = 0; k < 3; k++) {
          xx += Math.cos(ba) * rb(8, 16) * u;
          zz = clamp(zz + Math.sin(ba) * 0.03, 0.05, 1.05);
          b2.push([xx, zz]);
        }
        line(b2, 1 * u, 'rgba(255,255,255,0.6)');
      }
    }
    // old bubbles frozen in: flat, silvery, in little rising chains
    for (let i = 0; i < W / (45 * u); i++) {
      let x = rb(0, W);
      const z = rb(0.25, 1);
      const k = Math.floor(rb(1, 6));
      for (let j = 0; j < k; j++) {
        const rr = rb(2, 6) * u * sizeAt(z);
        const y = Y(z) - j * 4 * u * sizeAt(z);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.beginPath();
        g.ellipse(x, y, rr, rr * 0.4, 0, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.75)';
        g.lineWidth = 0.8 * u;
        g.stroke();
        x += rb(-4, 4) * u;
      }
    }
    g.restore();
    // the thick near edge of the ice, lit from inside
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 2.4 * u;
    g.beginPath();
    for (let x = 0; x <= W; x += 8 * u) (x ? g.lineTo : g.moveTo).call(g, x, edge(x));
    g.stroke();
    const rim = g.createLinearGradient(0, Y(1.04) - 14 * u, 0, Y(1.04) + 10 * u);
    rim.addColorStop(0, 'rgba(120,200,240,0)');
    rim.addColorStop(1, 'rgba(120,200,240,0.25)');
    g.fillStyle = rim;
    g.fillRect(0, Y(1.04) - 14 * u, W, 24 * u);
    return { c, top, h: H2, edge };
  }

  const api = {
    state: S,
    /** How choppy the surface is (1 = calm day). */
    get chop() {
      return (1 + S.wind * 1.6 + S.rain * 0.6 + S.storm * 1.8) * (1 - S.ice);
    },
    /** For the shader: how much the light is muted (clouds, rain, fog, ice). */
    get gloom() {
      return clamp(Math.max(S.storm, S.rain * 0.85, S.fog * 0.8, S.ice * 0.45, S.snow * 0.5, S.grey * 0.6));
    },
    get aurora() {
      return aurora;
    },
    get flash() {
      return flash;
    },
    /** The bolt as a light source, while it's lit: {x, y, a}. */
    get boltLight() {
      if (!bolt || bolt.a < 0.02) return null;
      const mid = bolt.lines[0].pts[Math.floor(bolt.lines[0].pts.length * 0.7)];
      return { x: mid[0], y: mid[1], a: bolt.a };
    },
    /** Strike now (previews and tests). */
    strike() {
      nextBolt = 0;
    },
    /** Seconds since the last lightning strike (Infinity if none). */
    get sinceStrike() {
      return lastStrike ? clock - lastStrike : Infinity;
    },
    /** The bolt itself, drawn in the water behind Drip (after the far reef, before the sand). */
    drawBolt(g, L) {
      if (!bolt || bolt.a < 0.02) return;
      const { u } = L;
      const a = bolt.a;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // where it ends, the water glows
      const gl = g.createRadialGradient(bolt.x, bolt.y, 0, bolt.x, bolt.y, 260 * u);
      gl.addColorStop(0, `rgba(170,200,255,${0.45 * a})`);
      gl.addColorStop(0.4, `rgba(120,160,255,${0.15 * a})`);
      gl.addColorStop(1, 'rgba(120,160,255,0)');
      g.fillStyle = gl;
      g.fillRect(bolt.x - 260 * u, bolt.y - 260 * u, 520 * u, 520 * u);
      const pass = (width, col) => {
        for (const ln of bolt.lines) {
          g.lineWidth = Math.max(0.6 * u, width * ln.w);
          g.strokeStyle = col;
          g.beginPath();
          ln.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.stroke();
        }
      };
      // soft blue halo, a bright glow, then the white-hot core
      g.filter = `blur(${Math.round(14 * u)}px)`;
      pass(48 * u, `rgba(80,150,255,${0.45 * a})`);
      g.filter = `blur(${Math.round(4 * u)}px)`;
      pass(16 * u, `rgba(150,215,255,${0.85 * a})`);
      g.filter = 'none';
      pass(6 * u, `rgba(220,245,255,${a})`);
      pass(2.6 * u, `rgba(255,255,255,${a})`);
      g.restore();
    },
    /**
     * Over the finished, graded scene: the bolt's light. A wide bloom, a few wavering copies of
     * its glow (the water bending the light, so it shimmers), a pool of light on the sand
     * beneath it, and the white-hot core again on top so it stays crisp.
     */
    boltLight(g, L, t) {
      if (!bolt || bolt.a < 0.02) return;
      const { u, W } = L;
      const a = bolt.a;
      const main = bolt.lines[0].pts;
      const trace = (pts, wob, ph) => {
        g.beginPath();
        pts.forEach(([x, y], i) => {
          const dx = wob ? Math.sin(y / (38 * u) + t * 9 + ph) * wob + Math.sin(y / (13 * u) - t * 14 + ph * 2) * wob * 0.35 : 0;
          i ? g.lineTo(x + dx, y) : g.moveTo(x + dx, y);
        });
        g.stroke();
      };
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // a broad bloom down the bolt's length
      g.filter = `blur(${Math.round(40 * u)}px)`;
      g.lineWidth = 150 * u;
      g.strokeStyle = `rgba(90,140,255,${0.28 * a})`;
      trace(main, 0, 0);
      // refracted copies, wavering through the water
      g.filter = `blur(${Math.round(6 * u)}px)`;
      for (let k = 0; k < 3; k++) {
        g.lineWidth = (10 - k * 2) * u;
        g.strokeStyle = `rgba(160,210,255,${(0.32 - k * 0.07) * a})`;
        trace(main, (10 + k * 9) * u, k * 2.1);
      }
      g.filter = 'none';
      // light pooled on the sand beneath it, rippling
      const gx = bolt.x;
      const gy = (L.groundAt ? L.groundAt(gx) : L.H * 0.85) + 30 * u;
      const pr = 360 * u;
      const pg = g.createRadialGradient(gx, gy, 0, gx, gy, pr);
      pg.addColorStop(0, `rgba(170,210,255,${0.4 * a})`);
      pg.addColorStop(0.35, `rgba(120,170,255,${0.15 * a})`);
      pg.addColorStop(1, 'rgba(120,170,255,0)');
      g.save();
      g.translate(gx, gy);
      g.scale(1, 0.22);
      g.translate(-gx, -gy);
      g.fillStyle = pg;
      g.fillRect(gx - pr, gy - pr, pr * 2, pr * 2);
      g.restore();
      // bright flickering caustic threads on the sand under the strike
      g.strokeStyle = `rgba(200,230,255,${0.35 * a})`;
      g.lineWidth = 2 * u;
      for (let i = 0; i < 9; i++) {
        const cx = gx + Math.sin(i * 2.7 + t * 6) * 180 * u;
        const cy = gy + Math.cos(i * 1.9) * 18 * u;
        g.beginPath();
        g.ellipse(cx, cy, (30 + (i % 3) * 18) * u, (6 + (i % 2) * 3) * u, 0, 0, Math.PI * (1 + (i % 2)));
        g.stroke();
      }
      // the core, crisp on top of everything
      g.filter = `blur(${Math.round(3 * u)}px)`;
      g.strokeStyle = `rgba(170,225,255,${0.9 * a})`;
      for (const ln of bolt.lines) {
        g.lineWidth = Math.max(1, 12 * u * ln.w);
        trace(ln.pts, 0, 0);
      }
      g.filter = 'none';
      g.strokeStyle = `rgba(255,255,255,${a})`;
      for (const ln of bolt.lines) {
        g.lineWidth = Math.max(0.8, 3.4 * u * ln.w);
        trace(ln.pts, 0, 0);
      }
      g.restore();
      void W;
    },
    /** Where a rising bubble stops: the surface, or the underside of the ice. */
    ceil(x, L) {
      if (S.ice > 0.5 && iceTex) return iceTex.edge(x);
      return L.surfaceY + 4 * L.u;
    },
    /** A bubble reached the surface at x: under the ice it pools instead of popping. */
    trap(x, r, L) {
      if (S.ice < 0.5) return false;
      const near = trapped.find((b) => Math.abs(b.x - x) < b.r + r);
      if (near) near.r = Math.min(34 * L.u, Math.sqrt(near.r * near.r + r * r));
      else if (trapped.length < 60) trapped.push({ x, r, ph: R() * TAU, a: 0 });
      return true;
    },

    /** Ease toward the weather and move everything along. Returns events: 'surprise' on thunder. */
    step(dt, w, o, L, t, current, opts = {}) {
      lastDt = dt;
      const events = [];
      clock += dt;
      const T = weatherTargets(w, o);
      if (!primed) {
        Object.assign(S, T);
        S.ice = 0; // the freeze plays in when you first see it: frost creeps across the surface
        snowLay = T.ice > 0.5 ? 0.4 + T.snow * 0.4 : 0;
        primed = true;
      }
      iceRising = T.ice > S.ice + 0.01;
      if (!thawFrom && S.ice > 0.5 && T.ice < S.ice - 0.15) {
        thawFrom = S.ice;
        events.push('thaw');
      }
      if (thawFrom && (S.ice < 0.03 || T.ice > S.ice + 0.05)) thawFrom = 0;
      // northern lights: a clear, dark night far enough north
      const lat = Math.abs(opts.lat ?? 0);
      // the lights only dance when the geomagnetic field is stirred up (NOAA's Kp index)
      const kp = w && w.kp != null ? w.kp : 0;
      const wantAurora = lat >= 50 && o.dark > 0.85 && (w ? w.cover < 35 : false) && S.fog < 0.2 ? smoothstep(46, 56, lat) * smoothstep(2.5, 5, kp) : 0;
      aurora = ease(aurora, wantAurora, 0.25, dt);
      if (aurora > 0.5 && !auroraSeen) {
        auroraSeen = true;
        events.push('aurora');
      }
      if (aurora < 0.1) auroraSeen = false;
      for (const k of Object.keys(T)) S[k] = ease(S[k], T[k], k === 'ice' ? (iceRising ? 0.32 : 0.12) : 0.5, dt);
      const { W, u } = L;
      const scale = W / (1000 * u);

      // wind: gusts push the water along, top harder than bottom
      gustPh += dt * (0.3 + S.wind * 0.6);
      const gust = S.wind * (0.55 + 0.45 * Math.sin(gustPh) * Math.sin(gustPh * 0.37 + 1));
      if (current && gust > 0.05) {
        for (let k = 0; k < 3; k++) current.push(R(), gust * dt * 0.5, 0.2);
      }

      // rain on open water; sleet ticking on the ice
      const rainRate = S.rain * 150 * scale;
      for (let n = R() < (rainRate * dt) % 1 ? 1 : 0, k = Math.floor(rainRate * dt) + n; k > 0; k--) {
        const x = R() * W;
        const z = Math.sqrt(R());
        if (S.ice > 0.5) glaze.push({ x, z, a: 1, r: between(1, 2.5) * u });
        else {
          const big = R() < 0.15 + S.storm * 0.25;
          drops.push({ x, z, r: between(2, 4) * u, a: 1, big, rings: big ? 2 + Math.floor(R() * 2) : 1, life: big ? between(0.9, 1.4) : between(0.5, 0.8) });
          if (z > 0.55 && R() < 0.5) plunges.push({ x: x + between(-3, 3) * u, y: ceilY(L, z) + 4 * u, top: ceilY(L, z), vy: between(70, 170) * u * z, r: between(1.2, 3) * u * sizeAt(z), a: 1 });
        }
      }
      // snowflakes landing
      const snowRate = S.snow * 90 * scale;
      for (let k = Math.floor(snowRate * dt) + (R() < (snowRate * dt) % 1 ? 1 : 0); k > 0; k--) {
        if (S.ice > 0.5) continue;
        const z = Math.sqrt(R());
        dots.push({ x: R() * W, z, r: between(2.5, 6) * u * sizeAt(z), a: 0, life: 0, dur: between(1.4, 3) });
      }
      // snow piles up on the ice while it snows, and slowly settles/blows away otherwise
      snowLay = clamp(snowLay + (S.ice > 0.5 ? S.snow * 0.02 - 0.002 * (1 - S.snow) : -0.05) * dt);
      if (drifts.length === 0 || drifts.W !== W) {
        drifts = Array.from({ length: Math.ceil(W / (60 * u)) }, () => ({ x: R() * W, z: Math.sqrt(R()), w: between(80, 260) * u, h: between(8, 22) * u, need: R() }));
        drifts.W = W;
      }

      // lightning: a strike every so often in a storm; the thunder makes Drip jump
      if (S.storm > 0.5) {
        nextBolt -= dt;
        if (nextBolt <= 0) {
          nextBolt = between(25, 70);
          flashQ = [0, 0.09, 0.22 + R() * 0.1].map((d, i) => ({ at: d, v: [1, 0.55, 0.8][i] }));
          // it strikes near Drip, a little to one side, down into the water behind him
          const near = L.dripX != null ? L.dripX + (R() < 0.5 ? -1 : 1) * between(140, 320) * u : between(0.2, 0.8) * W;
          const maxX = Math.min(W - 40 * u, (L.pipeX || W) - 160 * u);
          const x0 = clamp(near + between(-120, 120) * u, 40 * u, maxX);
          const x1 = clamp(near + between(-60, 60) * u, 40 * u, maxX);
          const y1 = (L.ground || L.H * 0.8) - between(150, 260) * u;
          bolt = { x: x1, y: y1, lines: makeBolt(x0, -20 * u, x1, y1, u, R), a: 1, age: 0 };
          lastStrike = clock;
          thunderIn = 0.12;
          if (current) current.burst(R(), 0.6, 0.3);
        }
      }
      for (const f of flashQ) {
        f.at -= dt;
        if (f.at <= 0) flash = Math.max(flash, f.v);
      }
      flashQ = flashQ.filter((f) => f.at > 0);
      flash = Math.max(0, flash - dt * 4.5);
      if (bolt) {
        bolt.age += dt;
        // flickers with the flash pulses, then fades
        bolt.a = bolt.age < 0.4 ? 0.55 + 0.45 * Math.min(1, flash * 1.4) : Math.max(0, 1 - (bolt.age - 0.4) * 3.2);
        if (bolt.a <= 0) bolt = null;
      }
      if (thunderIn > 0) {
        thunderIn -= dt;
        if (thunderIn <= 0) events.push('flinch');
      }
      void t;
      return events;
    },

    /** The surface from below: drawn right after the water's surface line. */
    surface(g, L, t, o) {
      const { W, u } = L;
      const dark = o.dark;
      const dt = lastDt;
      const wave = (x, z) => Math.sin(x / (90 * u) + t * 0.8 + z * 8 * 1.7) * (2 + z * 8) * u * 0.6;

      // ---- ice ----
      if (S.ice > 0.02) {
        const key = `${W}|${L.H}|${L.dpr}`;
        if (key !== iceKey) {
          iceTex = paintIce(L);
          iceKey = key;
        }
        const k = smoothstep(0, 1, S.ice);
        const { c, top, h, edge } = iceTex;
        g.save();
        // it freezes from far to near: the sheet creeps toward you as it sets
        const reach = thawFrom ? 1 : 0.25 + 0.75 * k;
        g.beginPath();
        g.rect(0, top, W, ceilY(L, reach * 1.12) - top + 30 * u * Math.max(k, thawFrom ? 1 : 0));
        g.clip();
        if (thawFrom) {
          // a chinook: the sheet cracks into floes that drift apart, sink a little and melt
          const p = clamp(1 - S.ice / thawFrom);
          if (!cuts || cuts.W !== W) {
            const n = Math.max(4, Math.round(W / (300 * u)));
            cuts = Array.from({ length: n + 1 }, (_, j) => {
              const bx = (j / n) * W + (j && j < n ? between(-60, 60) * u : j ? 80 * u : -80 * u);
              const pts = [];
              for (let z = 0; z <= 1.2; z += 0.1) pts.push([bx + between(-26, 26) * u, ceilY(L, z) + (z > 1.1 ? 40 * u : 0)]);
              return pts;
            });
            cuts.W = W;
          }
          const n = cuts.length - 1;
          for (let i = 0; i < n; i++) {
            const dx = (i - (n - 1) / 2) * p * 70 * u + Math.sin(t * 0.5 + i * 1.3) * 8 * u * p;
            const dy = p * 14 * u + Math.sin(t * 0.8 + i) * 3 * u * p;
            const rot = Math.sin(t * 0.4 + i * 2.1) * 0.02 * p;
            g.save();
            g.translate(dx, dy);
            g.rotate(rot);
            g.beginPath();
            cuts[i].forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
            for (let j = cuts[i + 1].length - 1; j >= 0; j--) g.lineTo(cuts[i + 1][j][0], cuts[i + 1][j][1]);
            g.closePath();
            g.save();
            g.clip();
            g.globalAlpha = Math.min(1, k * 1.6) * (1 - dark * 0.3);
            g.drawImage(c, 0, top, W, h);
            g.restore();
            // the fresh broken edges glint
            g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - p)})`;
            g.lineWidth = 2 * u;
            g.stroke();
            g.restore();
          }
          // meltwater streaming down from the floes in shimmering threads
          if (p > 0.05 && p < 0.9) {
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 18; i++) {
              const x = ((i * 0.618) % 1) * W + Math.sin(t * 0.3 + i) * 20 * u;
              const y0 = ceilY(L, 1.05);
              const len = (80 + (i % 5) * 40) * u * Math.sin(p * Math.PI);
              const mg = g.createLinearGradient(0, y0, 0, y0 + len);
              mg.addColorStop(0, `rgba(230,250,255,${0.35 * Math.sin(p * Math.PI)})`);
              mg.addColorStop(1, 'rgba(230,250,255,0)');
              g.fillStyle = mg;
              g.fillRect(x - 1.5 * u, y0, 3 * u, len);
            }
            g.globalCompositeOperation = 'source-over';
          }
        } else {
          g.globalAlpha = Math.min(1, k * 1.4) * (1 - dark * 0.3);
          g.drawImage(c, 0, top, W, h);
          g.globalAlpha = 1;
        }
        // freezing over: a glittering frost front creeps toward you
        if (iceRising && k < 0.97) {
          const fy = ceilY(L, reach * 1.12);
          g.globalCompositeOperation = 'lighter';
          const fg = g.createLinearGradient(0, fy - 26 * u, 0, fy + 8 * u);
          fg.addColorStop(0, 'rgba(220,245,255,0)');
          fg.addColorStop(0.7, `rgba(230,250,255,${0.55 * (1 - dark * 0.4)})`);
          fg.addColorStop(1, 'rgba(230,250,255,0)');
          g.fillStyle = fg;
          g.fillRect(0, fy - 26 * u, W, 34 * u);
          for (let i = 0; i < W / (26 * u); i++) {
            const sx = ((i * 97.3) % 1) * W + ((i * 53) % W);
            const tw = Math.max(0, Math.sin(t * 9 + i * 1.7));
            if (tw < 0.6) continue;
            g.fillStyle = `rgba(255,255,255,${(tw - 0.6) * 2})`;
            g.beginPath();
            g.arc(sx % W, fy - 4 * u + Math.sin(i) * 6 * u, (1.5 + tw * 2) * u, 0, TAU);
            g.fill();
          }
          g.globalCompositeOperation = 'source-over';
        }
        // snow lying on top: soft blue shadows where it blocks the light
        if (snowLay > 0.02) {
          g.globalCompositeOperation = 'multiply';
          for (const d of drifts) {
            if (d.need > snowLay) continue;
            const a = clamp((snowLay - d.need) * 4) * 0.26 * k;
            const yy = ceilY(L, d.z);
            const rx = d.w * 0.5 * sizeAt(d.z);
            const ry = d.h * sizeAt(d.z);
            const sg = g.createRadialGradient(d.x, yy, 0, d.x, yy, rx);
            sg.addColorStop(0, `rgba(80,110,150,${a})`);
            sg.addColorStop(0.6, `rgba(80,110,150,${a * 0.6})`);
            sg.addColorStop(1, 'rgba(80,110,150,0)');
            g.fillStyle = sg;
            g.save();
            g.translate(d.x, yy);
            g.scale(1, ry / rx);
            g.translate(-d.x, -yy);
            g.fillRect(d.x - rx, yy - rx, rx * 2, rx * 2);
            g.restore();
          }
          g.globalCompositeOperation = 'source-over';
        }
        // a slow sheen sliding along the ice
        g.globalCompositeOperation = 'lighter';
        const sx = ((t * 22 * u) % (W + 800 * u)) - 400 * u;
        const sh = g.createLinearGradient(sx - 220 * u, 0, sx + 220 * u, 0);
        sh.addColorStop(0, 'rgba(255,255,255,0)');
        sh.addColorStop(0.5, `rgba(255,255,255,${0.22 * (1 - dark) * k})`);
        sh.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = sh;
        g.fillRect(sx - 220 * u, top, 440 * u, h);
        g.restore();
        // light leaking through the ice in soft blue-white curtains
        if (dark < 0.9) {
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 7; i++) {
            const bx = ((i + 0.5) / 7) * W + Math.sin(t * 0.07 + i * 2.1) * 60 * u;
            const bw = (50 + (i % 3) * 40) * u;
            const y1 = ceilY(L, 1);
            const lg = g.createLinearGradient(0, y1, 0, y1 + L.H * 0.55);
            lg.addColorStop(0, `rgba(200,235,255,${0.08 * k * (1 - dark) * (1 - snowLay * 0.6)})`);
            lg.addColorStop(1, 'rgba(200,235,255,0)');
            g.fillStyle = lg;
            g.beginPath();
            g.moveTo(bx - bw * 0.5, y1);
            g.lineTo(bx + bw * 0.5, y1);
            g.lineTo(bx + bw * 1.4 + 80 * u, y1 + L.H * 0.55);
            g.lineTo(bx - bw * 0.2 + 80 * u, y1 + L.H * 0.55);
            g.fill();
          }
          g.restore();
        }
        // bubbles pooled under the ice: silver puddles that wobble
        for (const b of trapped) {
          b.a = Math.min(1, b.a + dt * 2);
          b.ph += dt;
          const yy = edge(b.x) + b.r * 0.3;
          const rx = b.r * (1.6 + Math.sin(b.ph * 1.7) * 0.06);
          g.fillStyle = `rgba(235,250,255,${0.55 * b.a * k})`;
          g.beginPath();
          g.ellipse(b.x, yy, rx, b.r * 0.38, 0, 0, TAU);
          g.fill();
          g.strokeStyle = `rgba(255,255,255,${0.85 * b.a * k})`;
          g.lineWidth = 1.2 * u;
          g.stroke();
          g.fillStyle = `rgba(255,255,255,${0.8 * b.a * k})`;
          g.beginPath();
          g.ellipse(b.x - rx * 0.4, yy - b.r * 0.12, rx * 0.25, b.r * 0.08, 0, 0, TAU);
          g.fill();
        }
        // freezing rain and sleet ticking on the ice
        for (let i = glaze.length - 1; i >= 0; i--) {
          const q = glaze[i];
          q.a -= dt * 2.5;
          if (q.a <= 0) {
            glaze.splice(i, 1);
            continue;
          }
          g.fillStyle = `rgba(255,255,255,${0.7 * q.a * k})`;
          g.beginPath();
          g.ellipse(q.x, ceilY(L, q.z), q.r * sizeAt(q.z) * 1.6, q.r * sizeAt(q.z) * 0.6, 0, 0, TAU);
          g.fill();
        }
        if (k > 0.95) {
          drops.length = 0;
          dots.length = 0;
          plunges.length = 0;
        }
      }
      if (S.ice < 0.98) {
        const open = 1 - S.ice;
        // ---- rain: rings spreading across the ceiling, bright plunges, fizzing bubbles ----
        g.save();
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.a -= dt / d.life;
          d.r += dt * (d.big ? 62 : 36) * u;
          if (d.a <= 0) {
            drops.splice(i, 1);
            continue;
          }
          const sz = sizeAt(d.z);
          const yy = ceilY(L, d.z) + wave(d.x, d.z);
          const a = d.a * open * (1 - dark * 0.35);
          g.lineWidth = 1.6 * u * sz;
          g.strokeStyle = `rgba(255,255,255,${0.7 * a})`;
          g.beginPath();
          g.ellipse(d.x, yy, d.r * sz, d.r * sz * (0.16 + d.z * 0.14), 0, 0, TAU);
          g.stroke();
          // big drops send out a set of rings, each fainter than the last
          for (let k = 1; k < d.rings; k++) {
            const rr = d.r - k * 11 * u;
            if (rr < 3 * u) break;
            g.strokeStyle = `rgba(255,255,255,${(0.5 - k * 0.12) * a})`;
            g.beginPath();
            g.ellipse(d.x, yy, rr * sz, rr * sz * (0.16 + d.z * 0.14), 0, 0, TAU);
            g.stroke();
          }
          if (d.a > 0.75) {
            // the drop punching through: a bright bead just under the surface
            g.fillStyle = `rgba(255,255,255,${(d.a - 0.75) * 3.5 * open})`;
            g.beginPath();
            g.ellipse(d.x, yy + 3 * u * sz, 2 * u * sz, 4.5 * u * sz, 0, 0, TAU);
            g.fill();
          }
        }
        g.lineWidth = 1.1 * u;
        for (let i = plunges.length - 1; i >= 0; i--) {
          const p = plunges[i];
          p.vy -= dt * 260 * u; // dragged down, then buoyancy wins
          p.y += p.vy * dt;
          p.a -= dt * 0.8;
          if (p.a <= 0 || p.y < p.top) {
            plunges.splice(i, 1);
            continue;
          }
          g.strokeStyle = `rgba(240,252,255,${0.8 * p.a * open})`;
          g.beginPath();
          g.arc(p.x + Math.sin(p.y * 0.2) * 1.5 * u, p.y, p.r, 0, TAU);
          g.stroke();
        }
        // ---- snow: flakes touch down and melt away ----
        for (let i = dots.length - 1; i >= 0; i--) {
          const d = dots[i];
          d.life += dt;
          const p = d.life / d.dur;
          if (p >= 1) {
            dots.splice(i, 1);
            continue;
          }
          const a = (p < 0.1 ? p / 0.1 : 1 - (p - 0.1) / 0.9) * open;
          const yy = ceilY(L, d.z) + wave(d.x, d.z);
          const rr = d.r * (1 - p * 0.55);
          const sg = g.createRadialGradient(d.x, yy, 0, d.x, yy, rr * 1.8);
          sg.addColorStop(0, `rgba(255,255,255,${0.95 * a})`);
          sg.addColorStop(0.45, `rgba(255,255,255,${0.5 * a})`);
          sg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sg;
          g.beginPath();
          g.ellipse(d.x, yy, rr * 1.8, rr * (0.5 + d.z * 0.5), 0, 0, TAU);
          g.fill();
        }
        g.restore();
      }
    },

    /** Over the finished scene: fog, gloom, the cold's blue, heat shimmer, lightning. */
    grade(g, L, t, o) {
      const { W, H, u } = L;
      g.save();
      // gloom under heavy cloud, rain and storms
      const gloom = clamp(S.rain * 0.55 * (1 - S.storm * 0.6) + S.grey * 0.25 * (1 - S.storm) + S.snow * 0.2) * (1 - o.dark * 0.6);
      if (gloom > 0.01) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgba(140,160,182,${gloom * 0.6})`;
        g.fillRect(0, 0, W, H);
      }
      // a storm: deep steel blue, heavy at the edges
      if (S.storm > 0.01) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgba(60,100,175,${0.45 * S.storm})`;
        g.fillRect(0, 0, W, H);
        const vg = g.createRadialGradient(W * 0.5, H * 0.55, H * 0.25, W * 0.5, H * 0.55, Math.max(W, H) * 0.75);
        vg.addColorStop(0, 'rgba(255,255,255,1)');
        vg.addColorStop(1, `rgba(60,75,110,${1 - 0.55 * S.storm})`);
        g.fillStyle = vg;
        g.fillRect(0, 0, W, H);
      }
      // ice: cooler, dimmer light (a bitter day is bluer still)
      if (S.ice > 0.02) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgba(${Math.round(190 - S.bitter * 30)},${Math.round(212 - S.bitter * 15)},235,${0.35 * S.ice})`;
        g.fillRect(0, 0, W, H);
      }
      // fog: a milky veil, thicker with distance (toward the top and the far reef)
      if (S.fog > 0.01) {
        g.globalCompositeOperation = 'source-over';
        const fg = g.createLinearGradient(0, 0, 0, H);
        const c = o.dark > 0.5 ? '70,90,120' : '200,218,228';
        fg.addColorStop(0, `rgba(${c},${0.55 * S.fog})`);
        fg.addColorStop(0.6, `rgba(${c},${0.3 * S.fog})`);
        fg.addColorStop(1, `rgba(${c},${0.12 * S.fog})`);
        g.fillStyle = fg;
        g.fillRect(0, 0, W, H);
      }
      // heat: warm and bright
      if (S.heat > 0.01) {
        g.globalCompositeOperation = 'soft-light';
        g.fillStyle = `rgba(255,200,120,${0.35 * S.heat * (1 - o.dark)})`;
        g.fillRect(0, 0, W, H);
      }
      // lightning: the whole sea lights up, brightest at the surface, a bolt glimpsed above
      if (flash > 0.01) {
        g.globalCompositeOperation = 'screen';
        const lg = g.createLinearGradient(0, 0, 0, H);
        lg.addColorStop(0, `rgba(170,205,255,${0.7 * flash})`);
        lg.addColorStop(0.5, `rgba(120,165,255,${0.3 * flash})`);
        lg.addColorStop(1, `rgba(120,165,255,${0.1 * flash})`);
        g.fillStyle = lg;
        g.fillRect(0, 0, W, H);
      }
      g.restore();
      // ---- the northern lights, rippling across the surface (and glowing through ice) ----
      if (aurora > 0.02) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const yb = ceilY(L, 1.05);
        const top = L.surfaceY + 4 * u;
        const span = yb - top;
        // three curtains of rays, seen through the moving surface: each ray is a soft vertical
        // streak, green at its foot and fading to violet at its top, the whole fold swaying slowly
        const curt = [
          { ph: 0.0, sp: 0.11, base: 0.62, len: 0.9, a: 1.0, x0: 0.05, x1: 0.62 },
          { ph: 2.4, sp: 0.08, base: 0.45, len: 0.7, a: 0.7, x0: 0.35, x1: 0.95 },
          { ph: 4.1, sp: 0.14, base: 0.8, len: 0.55, a: 0.55, x0: -0.05, x1: 0.4 },
        ];
        for (const c of curt) {
          const ph = t * c.sp + c.ph;
          const step = 9 * u;
          for (let x = c.x0 * W; x <= c.x1 * W; x += step) {
            const fx = (x - c.x0 * W) / ((c.x1 - c.x0) * W);
            const edge = Math.sin(Math.PI * Math.min(1, Math.max(0, fx))) ** 0.7;
            // the fold: the foot of the curtain snakes across the ceiling
            const foot = top + span * (c.base + 0.12 * Math.sin(x / (310 * u) + ph) + 0.05 * Math.sin(x / (88 * u) - ph * 2.3));
            // brightness pulses along the curtain (rays brighten and fade)
            const pulse = 0.55 + 0.45 * Math.sin(x / (41 * u) + ph * 3.1) * Math.sin(x / (157 * u) - ph * 1.3 + 1);
            const al = aurora * c.a * edge * Math.max(0.1, pulse);
            if (al < 0.02) continue;
            const h = span * c.len * (0.75 + 0.25 * pulse);
            const y0 = Math.max(top - 30 * u, foot - h);
            const rg = g.createLinearGradient(0, y0, 0, foot + 10 * u);
            rg.addColorStop(0, `rgba(190,90,255,0)`);
            rg.addColorStop(0.35, `rgba(150,110,255,${0.22 * al})`);
            rg.addColorStop(0.8, `rgba(80,255,170,${0.42 * al})`);
            rg.addColorStop(0.93, `rgba(200,255,220,${0.55 * al})`);
            rg.addColorStop(1, `rgba(80,255,170,0)`);
            g.fillStyle = rg;
            g.fillRect(x - step * 0.4, y0, step * 2.2, foot + 10 * u - y0);
          }
        }
        // a soft wash so the rays read as one glow, not stripes
        const wg = g.createLinearGradient(0, top, 0, yb + 60 * u);
        wg.addColorStop(0, `rgba(120,120,255,${0.1 * aurora})`);
        wg.addColorStop(0.6, `rgba(80,255,170,${0.16 * aurora})`);
        wg.addColorStop(1, 'rgba(80,255,170,0)');
        g.fillStyle = wg;
        g.fillRect(0, top, W, yb + 60 * u - top);
        // green light dancing on the sand, like caustics but slow
        for (let i = 0; i < 7; i++) {
          const cx = ((i * 0.17 + 0.06 + 0.04 * Math.sin(t * 0.07 + i)) % 1) * W;
          const cy = (L.ground || L.H * 0.8) + (10 + (i % 3) * 30) * u;
          const rr = (220 + (i % 2) * 120) * u;
          const k = aurora * (0.12 + 0.08 * Math.sin(t * 0.4 + i * 1.7));
          const sg = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
          sg.addColorStop(0, `rgba(80,255,170,${k})`);
          sg.addColorStop(1, 'rgba(80,255,170,0)');
          g.fillStyle = sg;
          g.save();
          g.translate(cx, cy);
          g.scale(1, 0.3);
          g.translate(-cx, -cy);
          g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
          g.restore();
        }
        // a green hush falling all the way down to the sand
        const fg = g.createLinearGradient(0, yb, 0, L.H);
        fg.addColorStop(0, `rgba(80,255,170,${0.08 * aurora})`);
        fg.addColorStop(1, `rgba(80,255,170,${0.03 * aurora})`);
        g.fillStyle = fg;
        g.fillRect(0, yb, W, L.H - yb);
        g.restore();
      }
      g.save();
      g.restore();
    },
  };
  return api;
}
