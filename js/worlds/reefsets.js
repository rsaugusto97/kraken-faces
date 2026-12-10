// The reef's weather looks, one per state (see js/reefstate.js), painted the way the weather
// storyboard paints them: a sun hotspot with god rays and golden caustics on a sunny day, a
// cloud's shadow drifting over the surface, rain streaking through the water, hail that
// plinks through the surface and sinks, icicles and frosted rocks in the cold, the current
// streaming in the wind, a golden shimmer in the heat, an orange haze in smoke, and the moon
// wobbling in its window on a clear night.
//
// The reef weather (reefweather.js) does the surface itself (rings, ice, lightning); this
// adds the set dressing on top. Each state fades in and out over about 20 seconds, so a
// change in the weather drifts in the way real light does.
//
// Hooks, in drawing order: sky (just under the surface), rays (in the water, behind the
// rocks), ground (on the sand, behind Drip), front (over Drip), post (after the grade).

import { REEF_STATES, reefState } from '../reefstate.js';
import { TAU, clamp, rng, smoothstep } from '../util.js';
import { ceilY } from './reefweather.js';
import { groundSnow, nightSnow } from './snowpack.js';

const R = rng(4242);
const between = (a, b) => a + R() * (b - a);
const FADE = 0.12; // per second: about 20 s to fully change

// A caustic tile: the bright network of light a rippled surface throws on the sand.
// Worley noise (distance to the second-nearest point minus the nearest) gives thin bright
// lines between cells; it tiles seamlessly.
function causticTile(seed, n = 18, size = 256) {
  const r = rng(seed);
  const pts = Array.from({ length: n }, () => [r() * size, r() * size]);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let f1 = 1e9;
      let f2 = 1e9;
      for (const [px, py] of pts) {
        let dx = Math.abs(px - x);
        let dy = Math.abs(py - y);
        if (dx > size / 2) dx = size - dx;
        if (dy > size / 2) dy = size - dy;
        const d = dx * dx + dy * dy;
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) f2 = d;
      }
      const e = Math.sqrt(f2) - Math.sqrt(f1);
      const v = Math.exp(-e * 0.32);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * Math.min(1, v * 1.1));
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// A hailstone: a lumpy, faceted ball of ice.
function hailShape(r, seed) {
  const q = rng(seed);
  const n = 7 + Math.floor(q() * 3);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + q() * 0.3;
    const rr = r * (0.82 + q() * 0.3);
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  });
}
function drawHail(g, s, u) {
  g.save();
  g.translate(s.x, s.y);
  g.rotate(s.rot);
  const r = s.r;
  const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.6, '#eef4fa');
  gr.addColorStop(1, '#c2d2e2');
  g.fillStyle = gr;
  g.beginPath();
  s.shape.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(110,135,165,0.9)';
  g.lineWidth = Math.max(1, r * 0.1);
  g.stroke();
  // facets
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = Math.max(0.6, r * 0.07);
  g.beginPath();
  g.moveTo(s.shape[0][0] * 0.4, s.shape[0][1] * 0.4);
  g.lineTo(s.shape[2][0] * 0.9, s.shape[2][1] * 0.9);
  g.moveTo(s.shape[0][0] * 0.4, s.shape[0][1] * 0.4);
  g.lineTo(s.shape[5][0] * 0.9, s.shape[5][1] * 0.9);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.ellipse(-r * 0.35, -r * 0.4, r * 0.22, r * 0.14, -0.6, 0, TAU);
  g.fill();
  g.restore();
  void u;
}

// A snowflake crystal, six arms with little branches.
function flake(g, x, y, r, rot, a) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.strokeStyle = `rgba(255,255,255,${a})`;
  g.lineWidth = Math.max(1, r * 0.16);
  g.lineCap = 'round';
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const c = Math.cos((k * TAU) / 6);
    const s = Math.sin((k * TAU) / 6);
    g.moveTo(0, 0);
    g.lineTo(c * r, s * r);
    const bx = c * r * 0.55;
    const by = s * r * 0.55;
    for (const d of [-1, 1]) {
      const a2 = (k * TAU) / 6 + d * 0.8;
      g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(a2) * r * 0.32, by + Math.sin(a2) * r * 0.32);
    }
  }
  g.stroke();
  g.restore();
}

// A four-point twinkle.
function twinkle(g, x, y, r, a, col = '255,255,255') {
  g.fillStyle = `rgba(${col},${a})`;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.quadraticCurveTo(x, y, x, y - r);
  g.fill();
  const gl = g.createRadialGradient(x, y, 0, x, y, r * 0.9);
  gl.addColorStop(0, `rgba(${col},${a * 0.5})`);
  gl.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gl;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// A fog billow: a soft heap of cloud, bright on top where the light catches it and
// blue-grey underneath. Several are drawn drifting at different depths.
function billow(seed, w = 640, h = 300) {
  const q = rng(seed);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  // the heap: big puffs along a low base, smaller ones riding on top
  for (let i = 0; i < 46; i++) {
    const f = q();
    const x = w * (0.12 + f * 0.76);
    const top = Math.sin(f * Math.PI); // taller in the middle
    const r = h * (0.14 + q() * 0.16) * (0.6 + top * 0.6);
    const y = h * 0.78 - top * h * (0.18 + q() * 0.26);
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(255,255,255,0.55)');
    rg.addColorStop(0.6, 'rgba(255,255,255,0.32)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // light from above, shadow below
  g.globalCompositeOperation = 'source-atop';
  const sh = g.createLinearGradient(0, h * 0.1, 0, h);
  sh.addColorStop(0, '#fbfdff');
  sh.addColorStop(0.55, '#dde8f0');
  sh.addColorStop(1, '#9fb4c6');
  g.fillStyle = sh;
  g.fillRect(0, 0, w, h);
  // soften
  const s = document.createElement('canvas');
  s.width = w;
  s.height = h;
  const sg = s.getContext('2d');
  sg.filter = 'blur(5px)';
  sg.drawImage(c, 0, 0);
  return s;
}
let billows = null;

const tintCache = new Map();
function tinted(tile, col) {
  const key = tile.id + col.join(',');
  let c = tintCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = tile.width;
    c.height = tile.height;
    const g = c.getContext('2d');
    g.drawImage(tile, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = `rgb(${col.join(',')})`;
    g.fillRect(0, 0, c.width, c.height);
    tintCache.set(key, c);
  }
  return c;
}

export function createReefSets() {
  const K = Object.fromEntries(REEF_STATES.map((s) => [s, 0]));
  let current = reefState(null, 0);
  let primed = false;
  let tiles = null;
  const streaks = []; // rain falling through the water
  const hail = []; // hailstones sinking
  const lying = []; // hailstones on the sand
  const flakes = []; // snow drifting down
  const crystals = []; // ice crystals hanging in the water (extreme cold)
  const currentLines = []; // the wind's current streaming past
  const soot = []; // smoke specks
  const glints = []; // sparkles in the sun
  const drips = []; // drops falling off icicles
  let icicles = null;
  let snowGround = 0; // snow lying on the sand and rocks, 0..1
  let groundTex = null;
  let lantern = null; // the lantern fish in the fog
  let gradeBuf = null; // a copy of the frame for the final grade
  let moonAt = 0.47; // where the moon's shimmer sits (fraction of the width)
  let tink = 0;
  let lastDt = 1 / 30;

  // shorthand weights
  const w = () => ({
    sun: Math.max(K.sunny, K.uv * 1.05, K.hot * 0.95),
    rain: Math.max(K.rain, K.heavyrain * 1.6, K.nightrain, K.storm * 1.3, K.hail * 0.8),
    snow: Math.max(K.snow, K.nightsnow),
    cold: Math.max(K.freezing, K.extremecold, K.snow * 0.5, K.nightsnow * 0.5),
    night: Math.max(K.nightclear, K.nightrain * 0.6, K.nightsnow * 0.6),
  });

  function makeIcicles(L) {
    const { W, u } = L;
    const list = [];
    let x = between(4, 30) * u;
    while (x < W) {
      const big = R() < 0.3;
      list.push({ x, len: (big ? between(80, 200) : between(22, 80)) * u, w: (big ? between(16, 28) : between(7, 15)) * u, ph: R() * TAU, seg: R(), drip: between(2, 9) });
      x += (big ? between(40, 90) : between(14, 40)) * u;
    }
    list.W = W;
    return list;
  }

  function drawIcicle(g, x, y, len, wd, a) {
    if (len < 2) return;
    const lg = g.createLinearGradient(x - wd / 2, 0, x + wd / 2, 0);
    lg.addColorStop(0, `rgba(190,228,250,${0.85 * a})`);
    lg.addColorStop(0.35, `rgba(250,254,255,${0.95 * a})`);
    lg.addColorStop(0.6, `rgba(200,236,252,${0.8 * a})`);
    lg.addColorStop(1, `rgba(140,200,235,${0.85 * a})`);
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(x - wd / 2, y);
    // a lumpy taper: a few bulges on the way to the point
    const n = 5;
    for (let i = 1; i <= n; i++) {
      const p = i / n;
      const ww = wd / 2 * (1 - p) ** 0.9 * (1 + Math.sin(i * 2.3 + x) * 0.12);
      g.lineTo(x - ww, y + len * p);
    }
    for (let i = n; i >= 1; i--) {
      const p = i / n;
      const ww = wd / 2 * (1 - p) ** 0.9 * (1 + Math.sin(i * 1.7 + x * 0.3) * 0.12);
      g.lineTo(x + ww, y + len * p);
    }
    g.lineTo(x + wd / 2, y);
    g.closePath();
    g.fill();
    g.strokeStyle = `rgba(120,180,220,${0.45 * a})`;
    g.lineWidth = 1;
    g.stroke();
    // the glint down its length
    g.strokeStyle = `rgba(255,255,255,${0.9 * a})`;
    g.lineWidth = Math.max(1, wd * 0.12);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - wd * 0.18, y + len * 0.06);
    g.lineTo(x - wd * 0.05, y + len * 0.7);
    g.stroke();
  }

  const api = {
    get id() {
      return current.id;
    },
    get state() {
      return current;
    },
    K,
    /** Ease toward the weather's state and move the particles along. */
    step(dt, wthr, o, L, t, drip, wxState) {
      lastDt = dt;
      const { W, H, u } = L;
      current = reefState(wthr, o.dark);
      if (!primed) {
        for (const s of REEF_STATES) K[s] = s === current.id ? 1 : 0;
        snowGround = current.id === 'extremecold' ? 1 : current.id === 'snow' || current.id === 'nightsnow' ? 0.7 : current.id === 'freezing' ? 0.45 : 0;
        primed = true;
      }
      for (const s of REEF_STATES) K[s] += ((s === current.id ? 1 : 0) - K[s]) * Math.min(1, dt * FADE * 3);
      const k = w();
      if (!tiles) {
        tiles = [causticTile(11), causticTile(23, 14)];
        tiles[0].id = 'a';
        tiles[1].id = 'b';
      }
      // snow builds up on the sand while it snows or stays frozen, and melts away otherwise
      const wantSnow = Math.max(K.extremecold, k.snow * 0.75, K.freezing * 0.45, (wxState ? wxState.ice : 0) * 0.3);
      snowGround += (wantSnow - snowGround) * Math.min(1, dt * (wantSnow > snowGround ? 0.05 : 0.02));
      const scale = W / (1000 * u);
      const wind = (wthr && (wthr.gust || wthr.wind * 1.5)) || 10;
      const slant = clamp(wind / 120, 0, 0.6) * (K.windy > 0.5 ? 1.3 : 1);

      // rain: streaks falling through the water, thinning with depth
      const rainRate = k.rain * 110 * scale * (1 + K.heavyrain * 0.8);
      for (let n = Math.floor(rainRate * dt) + (R() < (rainRate * dt) % 1 ? 1 : 0); n > 0; n--) {
        const z = R();
        streaks.push({ x: R() * (W + 200 * u) - 100 * u, y: ceilY(L, z) + between(0, 40) * u, z, v: (700 + z * 600) * u, len: (30 + z * 70) * u, a: 0.2 + z * 0.4, life: between(0.4, 1.4) });
      }
      for (let i = streaks.length - 1; i >= 0; i--) {
        const s = streaks[i];
        s.y += s.v * dt;
        s.x += s.v * slant * dt;
        s.v *= 1 - dt * 1.4; // the water slows them
        s.life -= dt;
        if (s.life <= 0 || s.y > H) streaks.splice(i, 1);
      }

      // hail: stones plink through the surface, sink, bounce on the sand and lie there
      const hailRate = K.hail * 10 * scale;
      for (let n = Math.floor(hailRate * dt) + (R() < (hailRate * dt) % 1 ? 1 : 0); n > 0; n--) {
        const z = R();
        const x = between(0.03, 0.85) * W;
        const r = (9 + z * 15 + R() * 6) * u;
        hail.push({ x, y: ceilY(L, z), z, r, vx: between(-20, 20) * u, vy: between(150, 260) * u, rot: R() * TAU, vr: between(-3, 3), shape: hailShape(r, Math.floor(R() * 1e6)), splash: 1, bounced: false });
      }
      const shield = L.shield;
      for (let i = hail.length - 1; i >= 0; i--) {
        const s = hail[i];
        s.splash = Math.max(0, s.splash - dt * 2.2);
        s.vy += (260 * u - s.vy) * Math.min(1, dt * 1.2); // terminal speed in water
        s.vy += Math.sin(t * 6 + s.rot) * 6 * u * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vr * dt;
        // off Drip's shell: a bounce and a tink
        if (shield && !s.bounced && s.z > 0.5 && Math.abs(s.x - shield.x) < shield.w / 2 && s.y > shield.y - s.r && s.y < shield.y + 30 * u) {
          s.bounced = true;
          s.vy = -s.vy * 0.45;
          s.vx = Math.sign(s.x - shield.x || 1) * between(120, 220) * u;
          s.vr *= 3;
          glints.push({ x: s.x, y: shield.y, a: 1, r: 18 * u, life: 0.35, t: 0 });
          tink = 1;
        }
        const floor = L.groundAt(s.x) + (6 + s.z * 70) * u;
        if (s.y > floor) {
          s.y = floor;
          if (Math.abs(s.vy) > 60 * u) {
            s.vy = -s.vy * 0.3;
            s.vx *= 0.5;
          } else {
            hail.splice(i, 1);
            if (lying.length > 70) lying.shift();
            lying.push({ ...s, life: between(30, 60) });
          }
        }
        if (s.x < -50 * u || s.x > W + 50 * u) hail.splice(i, 1);
      }
      for (let i = lying.length - 1; i >= 0; i--) {
        lying[i].life -= dt * (K.hail > 0.5 ? 0.3 : 1.5);
        if (lying[i].life <= 0) lying.splice(i, 1);
      }

      // snow: flakes drifting down like marine snow, swaying in the current
      const snowRate = k.snow * 34 * scale;
      for (let n = Math.floor(snowRate * dt) + (R() < (snowRate * dt) % 1 ? 1 : 0); n > 0; n--) {
        const z = R();
        flakes.push({ x: R() * W, y: ceilY(L, z * 0.6) - 10 * u, z, r: (2 + z * 6) * u, crystal: z > 0.55 && R() < 0.55, rot: R() * TAU, vr: between(-0.8, 0.8), ph: R() * TAU, v: (26 + z * 38) * u });
      }
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.v * dt;
        f.x += (Math.sin(t * 0.7 + f.ph) * 14 + wind * 0.4) * u * dt;
        f.rot += f.vr * dt;
        if (f.y > L.groundAt(f.x) + f.z * 120 * u || f.x > W + 20 * u) flakes.splice(i, 1);
      }

      // the deep cold: ice crystals hanging in the water, glinting
      if (K.extremecold > 0.05 && crystals.length < 40 * scale) crystals.push({ x: R() * W, y: between(0.12, 0.7) * H, z: R(), ph: R() * TAU, r: between(8, 18) * u });
      if (K.extremecold < 0.05) crystals.length = 0;
      for (const c of crystals) {
        c.y += Math.sin(t * 0.4 + c.ph) * 3 * u * dt;
        c.x += Math.cos(t * 0.3 + c.ph) * 3 * u * dt;
      }

      // wind: the current streaming past in long bright streaks
      const curRate = K.windy * 16 * scale;
      for (let n = Math.floor(curRate * dt) + (R() < (curRate * dt) % 1 ? 1 : 0); n > 0; n--) {
        currentLines.push({ x: between(-400, 0.6 * W / u) * u, y: between(0.12, 0.8) * H, len: between(220, 620) * u, v: between(420, 700) * u, a: between(0.35, 0.75), curve: between(-0.12, 0.08), w: between(2, 6) * u, ph: R() * TAU });
      }
      for (let i = currentLines.length - 1; i >= 0; i--) {
        const c = currentLines[i];
        c.x += c.v * dt;
        if (c.x - c.len > W) currentLines.splice(i, 1);
      }

      // smoke: soot specks drifting
      if (K.smoke > 0.05 && soot.length < 140 * scale) soot.push({ x: R() * W, y: R() * H * 0.85, z: R(), ph: R() * TAU, v: between(4, 16) * u });
      if (K.smoke < 0.05) soot.length = 0;
      for (const p of soot) {
        p.x += (p.v + wind * 0.3 * u) * dt;
        p.y += Math.sin(t * 0.5 + p.ph) * 4 * u * dt + 3 * u * dt;
        if (p.x > W) p.x = 0;
        if (p.y > H * 0.9) p.y = 0;
      }

      // sparkles in the sun, crowding around Drip
      const glintRate = k.sun * 18;
      for (let n = Math.floor(glintRate * dt) + (R() < (glintRate * dt) % 1 ? 1 : 0); n > 0; n--) {
        const nearDrip = drip && drip.visible && R() < 0.6;
        const x = nearDrip ? drip.x + between(-200, 200) * u : R() * W;
        const y = nearDrip ? drip.y - between(30, 340) * u : between(0.06, 0.5) * H;
        glints.push({ x, y, a: 0, r: between(8, 22) * u, life: between(0.6, 1.4), t: 0 });
      }
      for (let i = glints.length - 1; i >= 0; i--) {
        const s = glints[i];
        s.t += dt;
        if (s.t > s.life) glints.splice(i, 1);
      }

      // icicles drip now and then
      const iceK = Math.max(K.freezing, K.extremecold) * (wxState ? clamp(wxState.ice * 1.5) : 1);
      if (iceK > 0.3 && icicles) {
        for (const ic of icicles) {
          ic.drip -= dt;
          if (ic.drip <= 0) {
            ic.drip = between(3, 12);
            if (ic.len > 40 * u) drips.push({ x: ic.x, y: ic.y0 + ic.len * iceK, vy: 0, a: 1 });
          }
        }
      }
      for (let i = drips.length - 1; i >= 0; i--) {
        const d = drips[i];
        d.vy += 300 * u * dt;
        d.vy *= 1 - dt * 2;
        d.y += d.vy * dt;
        d.a -= dt * 0.5;
        if (d.a <= 0) drips.splice(i, 1);
      }

      // the lantern fish: swims slowly near Drip in the fog
      if (K.fog > 0.05) {
        if (!lantern) lantern = { x: (drip && drip.visible ? drip.x : W * 0.5) - 420 * u, y: H * 0.62, dir: 1, ph: 0 };
        const home = (drip && drip.visible ? drip.x : W * 0.5) - 300 * u;
        lantern.ph += dt;
        lantern.x += ((home + Math.sin(lantern.ph * 0.2) * 50 * u) - lantern.x) * Math.min(1, dt * 0.4);
        lantern.y = L.groundAt(lantern.x) - 150 * u + Math.sin(lantern.ph * 0.7) * 14 * u;
        // faces Drip, lighting his way
        const dx = (drip && drip.visible ? drip.x : W * 0.5) - lantern.x;
        lantern.dir = dx >= 0 ? 1 : -1;
      } else lantern = null;

      tink = Math.max(0, tink - dt * 3);
      void o;
      return { snowGround, tink };
    },

    /** The angler's lure, as a light: {x, y, a}. */
    get lure() {
      return lantern && lantern.lure ? { ...lantern.lure, a: K.fog } : null;
    },
    get moonX() {
      return moonAt;
    },
    get snowGround() {
      return snowGround;
    },
    /** 1 just after a hailstone bounced off Drip's shell. */
    get tink() {
      return tink;
    },

    /** Just under the surface: the sun's hotspot, a cloud's shadow, the moon, the churn. */
    sky(g, L, t, o) {
      const { W, H, u } = L;
      const k = w();
      const sunX = (L.light ? L.light.sunX : 0.4) * W;
      g.save();
      // ---- the surface band: the underside of the water, lit from above, always moving ----
      {
        const day = 1 - o.dark;
        const calm = 1 - Math.max(K.heavyrain, K.storm, K.windy * 0.8);
        const sy = L.surfaceY;
        const bh = 90 * u;
        g.globalCompositeOperation = 'lighter';
        const bg2 = g.createLinearGradient(0, sy, 0, sy + bh);
        const tint = o.dark > 0.5 ? '120,160,230' : '200,235,255';
        bg2.addColorStop(0, `rgba(${tint},${0.22 * day + 0.08})`);
        bg2.addColorStop(1, `rgba(${tint},0)`);
        g.fillStyle = bg2;
        g.fillRect(0, sy, W, bh);
        // rippling highlight lines: the surface's undulations catching the light
        g.lineCap = 'round';
        for (let row = 0; row < 4; row++) {
          const yy = sy + (8 + row * 14) * u;
          const amp = (2.5 + row) * u;
          const a = (0.26 - row * 0.05) * (0.45 + 0.55 * day);
          g.lineWidth = (1.8 - row * 0.3) * u;
          g.strokeStyle = `rgba(${tint},${a})`;
          g.beginPath();
          // broken into dashes so it reads as glints on moving water, not a ruled line
          for (let x = 0; x < W; x += 6 * u) {
            const f = x / (90 * u);
            const y = yy + Math.sin(f + t * (0.9 + row * 0.2) + row * 1.7) * amp + Math.sin(f * 2.7 - t * 1.3 + row) * amp * 0.4;
            const on = Math.sin(f * 1.9 + t * 0.6 + row * 2.2) > -0.1;
            on ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.stroke();
        }
        // the bright meniscus where water meets air
        g.fillStyle = `rgba(230,245,255,${0.35 * day + 0.15})`;
        g.fillRect(0, sy, W, 1.6 * u);
        // now and then a ring spreads from a drip or a fish touching the surface (calm water)
        if (calm > 0.3 && K.rain + K.nightrain + K.heavyrain + K.storm + K.hail < 0.3) {
          for (let i = 0; i < 4; i++) {
            const cyc = 7 + i * 1.3;
            const p = ((t + i * 2.9) % cyc) / cyc;
            if (p > 0.6) continue;
            const q = p / 0.6;
            const seed = Math.floor((t + i * 2.9) / cyc) * 7.31 + i * 3.7;
            const rx0 = W * (0.1 + (Math.sin(seed) * 0.5 + 0.5) * 0.8);
            const rr = (20 + q * 170) * u;
            g.lineWidth = 1.6 * u;
            g.strokeStyle = `rgba(${tint},${0.4 * (1 - q) * calm * (0.5 + 0.5 * day)})`;
            g.beginPath();
            g.ellipse(rx0, sy + 22 * u, rr, rr * 0.14, 0, 0, TAU);
            g.stroke();
          }
        }
        g.globalCompositeOperation = 'source-over';
      }
      // ---- the sun: a white-hot hotspot breaking through the ripples ----
      if (k.sun > 0.02 && o.dark < 0.9) {
        const a = k.sun * (1 - o.dark) * (1 - K.uv * 0.3);
        const gold = K.hot;
        const col = gold > 0.3 ? '255,236,170' : '255,252,235';
        g.globalCompositeOperation = 'lighter';
        const r0 = (190 - K.uv * 30) * u;
        const hg = g.createRadialGradient(sunX, L.surfaceY, 0, sunX, L.surfaceY, r0);
        hg.addColorStop(0, `rgba(${col},${0.7 * a})`);
        hg.addColorStop(0.18, `rgba(${col},${0.38 * a})`);
        hg.addColorStop(0.5, `rgba(${col},${0.16 * a})`);
        hg.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = hg;
        g.fillRect(sunX - r0, 0, r0 * 2, r0 + L.surfaceY);
        // the hotspot breaks up in the ripples: bright shards dancing around it
        for (let i = 0; i < 34; i++) {
          const ang = i * 2.39996;
          const rr = Math.sqrt(i / 34) * 170 * u;
          const x = sunX + Math.cos(ang + t * 0.15) * rr * 1.6;
          const y = L.surfaceY + 8 * u + Math.abs(Math.sin(ang)) * rr * 0.22;
          const tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.3);
          g.fillStyle = `rgba(255,255,255,${0.55 * a * tw * (1 - rr / (180 * u))})`;
          g.beginPath();
          g.ellipse(x, y, (6 + tw * 8) * u, (1.5 + tw) * u, 0, 0, TAU);
          g.fill();
        }
      }
      // ---- a cloud's shadow drifting over the surface ----
      if (K.cloudy > 0.02 || K.smoke > 0.02) {
        const a = Math.max(K.cloudy, K.smoke * 0.6);
        g.globalCompositeOperation = 'multiply';
        for (let i = 0; i < 3; i++) {
          const cx = ((t * 9 * u + i * W * 0.43) % (W + 900 * u)) - 450 * u;
          const cy = L.surfaceY + (26 + i * 10) * u;
          const rx = (260 + i * 80) * u;
          const cg = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
          cg.addColorStop(0, `rgba(30,42,60,${0.85 * a})`);
          cg.addColorStop(0.6, `rgba(60,78,100,${0.45 * a})`);
          cg.addColorStop(1, 'rgba(110,130,150,0)');
          g.fillStyle = cg;
          g.save();
          g.translate(cx, cy);
          g.scale(1, 0.16);
          g.translate(-cx, -cy);
          g.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
          g.restore();
        }
      }
      g.restore();
    },

    /** In the water, behind the rocks: god rays from the sun or the moon. */
    rays(g, L, t, o) {
      const { W, H, u } = L;
      const k = w();
      const sunA = k.sun * (1 - o.dark);
      const moonA = K.nightclear * smoothstep(0.3, 0.9, o.dark);
      if (sunA < 0.02 && moonA < 0.02) return;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const draw = (sx, a, col, n, spread, len) => {
        for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n - 0.5;
          const ang = f * spread + Math.sin(t * 0.13 + i * 1.7) * 0.03;
          const wd = (16 + ((i * 53) % 7) * 9) * u;
          const flick = 0.55 + 0.45 * Math.sin(t * 0.6 + i * 2.3) * Math.sin(t * 0.23 + i);
          const ex = sx + Math.sin(ang) * len;
          const ey = L.surfaceY + Math.cos(ang) * len;
          const rg = g.createLinearGradient(sx, L.surfaceY, ex, ey);
          rg.addColorStop(0, `rgba(${col},${0.42 * a * flick})`);
          rg.addColorStop(0.45, `rgba(${col},${0.18 * a * flick})`);
          rg.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = rg;
          const px = Math.cos(ang);
          const py = -Math.sin(ang);
          g.beginPath();
          g.moveTo(sx - px * wd * 0.2, L.surfaceY - py * wd * 0.2);
          g.lineTo(sx + px * wd * 0.2, L.surfaceY + py * wd * 0.2);
          g.lineTo(ex + px * wd * 1.6, ey + py * wd * 1.6);
          g.lineTo(ex - px * wd * 1.6, ey - py * wd * 1.6);
          g.closePath();
          g.fill();
        }
      };
      if (sunA > 0.02) {
        const sx = (L.light ? L.light.sunX : 0.4) * W;
        const col = K.hot > 0.3 ? '255,226,150' : K.smoke > 0.3 ? '255,170,90' : '235,250,255';
        draw(sx, sunA * (0.85 - K.uv * 0.2) * (1 - K.hot * 0.3), col, 13, 1.5, H * 0.78);
        // UV: hard rainbow-edged flare across the water
        if (K.uv > 0.05) {
          const cx = W * 0.5;
          const cy = H * 0.45;
          for (let i = 1; i <= 5; i++) {
            const p = i / 5;
            const fx = sx + (cx - sx) * p * 1.6;
            const fy = L.surfaceY + (cy - L.surfaceY) * p * 1.6;
            const fr = (14 + i * 9) * u;
            const hue = ['255,120,220', '150,160,255', '120,230,255', '170,255,170', '255,230,130'][i - 1];
            const fg = g.createRadialGradient(fx, fy, fr * 0.4, fx, fy, fr);
            fg.addColorStop(0, `rgba(${hue},0)`);
            fg.addColorStop(0.8, `rgba(${hue},${0.08 * K.uv})`);
            fg.addColorStop(1, `rgba(${hue},0)`);
            g.fillStyle = fg;
            g.beginPath();
            g.arc(fx, fy, fr, 0, TAU);
            g.fill();
          }
        }
      }
      if (moonA > 0.02) {
        // moonbeams: soft wide shafts fanning down from the whole shimmer, not one point
        const mx = W * moonAt;
        const top = L.surfaceY + 40 * u;
        g.filter = `blur(${Math.round(10 * u)}px)`;
        for (let i = 0; i < 15; i++) {
          const f = (i + 0.5) / 15 - 0.5;
          const ox = mx + f * 220 * u;
          const ang = f * 1.0 + Math.sin(t * 0.11 + i * 1.7) * 0.03;
          const len = H * (0.5 + ((i * 37) % 5) * 0.06);
          const wd = (18 + ((i * 53) % 7) * 8) * u;
          const flick = 0.55 + 0.45 * Math.sin(t * 0.5 + i * 2.3) * Math.sin(t * 0.21 + i);
          const ex = ox + Math.sin(ang) * len;
          const ey = top + Math.cos(ang) * len;
          const rg = g.createLinearGradient(ox, top, ex, ey);
          rg.addColorStop(0, `rgba(170,200,255,${0.2 * moonA * flick})`);
          rg.addColorStop(0.5, `rgba(140,175,255,${0.08 * moonA * flick})`);
          rg.addColorStop(1, 'rgba(140,175,255,0)');
          g.fillStyle = rg;
          const px = Math.cos(ang);
          const py = -Math.sin(ang);
          g.beginPath();
          g.moveTo(ox - px * wd * 0.5, top - py * wd * 0.5);
          g.lineTo(ox + px * wd * 0.5, top + py * wd * 0.5);
          g.lineTo(ex + px * wd * 1.8, ey + py * wd * 1.8);
          g.lineTo(ex - px * wd * 1.8, ey - py * wd * 1.8);
          g.closePath();
          g.fill();
        }
        g.filter = 'none';
      }
      g.restore();
    },

    /** On the sand, behind Drip: caustics, snow, hail lying, the lantern fish. */
    ground(g, L, t, o, drip) {
      const { W, H, u } = L;
      const k = w();
      // ---- caustics: a bright net of light rippling over the sand ----
      const sunA = k.sun * (1 - o.dark);
      const moonA = K.nightclear * smoothstep(0.3, 0.9, o.dark) * 0.6;
      const ca = Math.max(sunA * 0.6, moonA) * (1 - snowGround * 0.4);
      if (ca > 0.02 && tiles) {
        g.save();
        g.beginPath();
        g.moveTo(0, H);
        for (let x = 0; x <= W; x += 16 * u) g.lineTo(x, L.groundAt(x) + 2 * u);
        g.lineTo(W, H);
        g.clip();
        g.globalCompositeOperation = 'lighter';
        const col = moonA > sunA ? [190, 210, 255] : K.hot > 0.3 ? [255, 215, 120] : [255, 240, 180];
        const gy0 = L.ground - 30 * u;
        // a few bands from far (small, faint) to near (big, bright), two layers drifting
        const bands = 6;
        for (let b = 0; b < bands; b++) {
          const y0 = gy0 + ((H - gy0) * b) / bands;
          const y1 = gy0 + ((H - gy0) * (b + 1)) / bands;
          const s = (0.55 + b * 0.22) * u * 1.4;
          for (let l = 0; l < 2; l++) {
            const tile = tinted(tiles[l], col);
            const pat = g.createPattern(tile, 'repeat');
            const dx = (l ? -1 : 1) * t * 14 * u + b * 37;
            const dy = t * (l ? 6 : -4) * u;
            pat.setTransform(new DOMMatrix([s, 0, 0, s * 0.42, dx, y0 + dy]));
            g.fillStyle = pat;
            g.globalAlpha = ca * (0.18 + b * 0.05) * (l ? 0.8 : 1);
            g.fillRect(0, y0, W, y1 - y0 + 1);
          }
        }
        g.globalAlpha = 1;
        g.restore();
        // a bright pool of sun around Drip's spot
        if (drip && drip.visible && sunA > 0.05) {
          g.save();
          g.globalCompositeOperation = 'lighter';
          const px = drip.x;
          const py = drip.y + 10 * u;
          const pr = 300 * u;
          const pg = g.createRadialGradient(px, py, 0, px, py, pr);
          pg.addColorStop(0, `rgba(${col.join(',')},${0.07 * sunA})`);
          pg.addColorStop(1, `rgba(${col.join(',')},0)`);
          g.translate(px, py);
          g.scale(1, 0.3);
          g.translate(-px, -py);
          g.fillStyle = pg;
          g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
          g.restore();
        }
      }
      // ---- snow lying on the sand ----
      if (snowGround > 0.02) {
        if (!groundTex || groundTex.W !== W || groundTex.H !== H || groundTex.dpr !== L.dpr) groundTex = { W, H, dpr: L.dpr };
        // a frosting first; deep crusty drifts once it's properly cold
        const light = smoothstep(0.03, 0.45, snowGround);
        const heavy = smoothstep(0.62, 0.95, snowGround);
        for (const [key, a, isHeavy] of [['light', light * (1 - heavy * 0.6), false], ['heavy', heavy, true]]) {
          if (a < 0.01) continue;
          if (!groundTex[key]) {
            const day = groundSnow(L, isHeavy).c;
            groundTex[key] = { day, night: nightSnow(day) };
          }
          const tex = groundTex[key];
          g.save();
          g.globalAlpha = a * (1 - o.dark);
          if (o.dark < 0.99) g.drawImage(tex.day, 0, 0, W, H);
          g.globalAlpha = a * o.dark;
          if (o.dark > 0.01) g.drawImage(tex.night, 0, 0, W, H);
          g.restore();
        }
      }
      // ---- a cloud's shadow sliding over the sand ----
      if (K.cloudy > 0.02) {
        g.save();
        g.globalCompositeOperation = 'multiply';
        const cx = ((t * 14 * u) % (W + 1200 * u)) - 600 * u;
        const cy = L.ground + 70 * u;
        const rx = 520 * u;
        const cg = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
        cg.addColorStop(0, `rgba(90,110,135,${0.45 * K.cloudy})`);
        cg.addColorStop(1, 'rgba(150,170,190,0)');
        g.translate(cx, cy);
        g.scale(1, 0.22);
        g.translate(-cx, -cy);
        g.fillStyle = cg;
        g.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
        g.restore();
      }
      // ---- hailstones lying on the sand ----
      for (const s of lying) {
        g.save();
        g.globalAlpha = Math.min(1, s.life / 4);
        drawHail(g, s, u);
        g.restore();
      }
      // ---- fog banks rolling through behind Drip ----
      if (K.fog > 0.02) this.fogBanks(g, L, t, K.fog, 'back', o.dark);
    },

    /**
     * Fog banks rolling slowly through the reef. 'back' banks drift behind Drip across the
     * middle distance; 'front' is a low bank hugging the sand and billows over the corners.
     */
    fogBanks(g, L, t, a, layer, dark) {
      const { W, H, u } = L;
      if (!billows) billows = [billow(71), billow(72), billow(73), billow(74, 760, 260)];
      g.save();
      const night = dark > 0.5;
      if (night) g.filter = 'brightness(0.45) saturate(1.3)';
      const banks =
        layer === 'back'
          ? [
              // [sprite, speed u/s, y (×H), width (×W), alpha, phase]
              [0, 9, 0.36, 0.55, 0.4, 0.1],
              [1, -6, 0.5, 0.6, 0.55, 0.55],
              [2, 12, 0.62, 0.5, 0.65, 0.3],
              [3, -8, 0.7, 0.75, 0.7, 0.8],
              [1, 15, 0.76, 0.45, 0.6, 0.05],
            ]
          : [
              [3, 10, 0.95, 0.8, 0.6, 0.2],
              [0, -13, 0.99, 0.65, 0.55, 0.65],
              [2, 7, 0.9, 0.32, 0.35, 0.95],
            ];
      for (const [i, sp, fy, fw, fa, ph] of banks) {
        const b = billows[i];
        const bw = W * fw;
        const bh = bw * (b.height / b.width);
        const span = W + bw;
        let x = (((ph * span + t * sp * u) % span) + span) % span - bw;
        // a slow swell as each bank rolls
        const y = H * fy - bh * 0.75 + Math.sin(t * 0.21 + ph * 9) * 10 * u;
        const breathe = 1 + Math.sin(t * 0.17 + ph * 5) * 0.04;
        g.globalAlpha = a * fa;
        g.drawImage(b, x, y, bw * breathe, bh * breathe);
      }
      // the low blanket over the sand, in front
      if (layer === 'front') {
        const gy = H * 0.9;
        const fg = g.createLinearGradient(0, gy - 90 * u, 0, H);
        const c = night ? '90,110,140' : '226,236,243';
        fg.addColorStop(0, `rgba(${c},0)`);
        fg.addColorStop(0.5, `rgba(${c},${0.45 * a})`);
        fg.addColorStop(1, `rgba(${c},${0.7 * a})`);
        g.globalAlpha = 1;
        g.fillStyle = fg;
        g.fillRect(0, gy - 90 * u, W, H);
      }
      g.restore();
    },

    lanternFish(g, L, t, a) {
      const { u } = L;
      const f = lantern;
      const s = 1.3 * u;
      const bob = Math.sin(t * 1.7) * 3;
      g.save();
      g.translate(f.x, f.y + bob * u);
      g.scale(f.dir * s, s);
      g.rotate(Math.sin(t * 0.9) * 0.05);
      g.globalAlpha = a;
      // tail, beating
      const beat = Math.sin(t * 5) * 7;
      g.fillStyle = '#e27f22';
      g.beginPath();
      g.moveTo(-38, -4);
      g.quadraticCurveTo(-64, -30 + beat, -74, -24 + beat);
      g.quadraticCurveTo(-62, 0, -74, 26 + beat);
      g.quadraticCurveTo(-62, 26 + beat, -38, 6);
      g.closePath();
      g.fill();
      // the body: a round, chubby angler, golden on top, warmer below
      const bg = g.createRadialGradient(-6, -18, 4, 0, 2, 50);
      bg.addColorStop(0, '#ffe08a');
      bg.addColorStop(0.55, '#f8b545');
      bg.addColorStop(1, '#d9761c');
      g.fillStyle = bg;
      g.beginPath();
      g.ellipse(0, 0, 48, 40, 0, 0, TAU);
      g.fill();
      // freckles
      g.fillStyle = 'rgba(190,90,20,0.35)';
      for (const [x, y, r] of [[-20, -18, 4], [-30, -4, 3], [-12, -28, 2.6], [-26, 12, 3.2], [-4, -32, 2.2]]) {
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
      // a shine
      g.fillStyle = 'rgba(255,255,240,0.55)';
      g.beginPath();
      g.ellipse(-8, -24, 14, 6, -0.3, 0, TAU);
      g.fill();
      // little fins, paddling
      g.fillStyle = '#f09a30';
      g.beginPath();
      g.ellipse(-6, 24, 15, 7, 0.6 + Math.sin(t * 4) * 0.25, 0, TAU);
      g.fill();
      g.beginPath();
      g.moveTo(-18, -36);
      g.quadraticCurveTo(-8, -50, 4, -38);
      g.fill();
      // the big underbite: a wide mouth with a few tiny teeth
      g.fillStyle = '#7a2e12';
      g.beginPath();
      g.moveTo(16, 10);
      g.quadraticCurveTo(34, 26, 48, 6);
      g.quadraticCurveTo(34, 16, 16, 10);
      g.fill();
      g.fillStyle = '#fffaf0';
      for (const tx of [22, 30, 38, 44]) {
        g.beginPath();
        g.moveTo(tx - 2.5, 13 + (tx - 30) * 0.15);
        g.lineTo(tx, 6 + (tx - 30) * 0.1);
        g.lineTo(tx + 2.5, 13 + (tx - 30) * 0.15);
        g.fill();
      }
      // eye: big, looking at the lure
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(20, -12, 12, 0, TAU);
      g.fill();
      g.fillStyle = '#1b2233';
      g.beginPath();
      g.arc(24, -14, 7, 0, TAU);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(26, -17, 2.4, 0, TAU);
      g.fill();
      // a determined little brow
      g.strokeStyle = '#a44c12';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(10, -28);
      g.lineTo(30, -26);
      g.stroke();
      // the lure on its stalk, arching out ahead of his face
      const lx = 70 + Math.sin(t * 1.3) * 5;
      const ly = -34 + Math.cos(t * 1.1) * 5;
      g.strokeStyle = '#c9721f';
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(6, -38);
      g.bezierCurveTo(14, -82, 60, -84, lx, ly - 6);
      g.stroke();
      // the bulb: a hot core in a soft halo
      const fl = 0.85 + 0.15 * Math.sin(t * 5) * Math.sin(t * 2.3);
      const hg = g.createRadialGradient(lx, ly, 0, lx, ly, 34);
      hg.addColorStop(0, `rgba(255,250,210,${0.9 * fl})`);
      hg.addColorStop(0.3, `rgba(255,220,120,${0.45 * fl})`);
      hg.addColorStop(1, 'rgba(255,200,100,0)');
      g.fillStyle = hg;
      g.beginPath();
      g.arc(lx, ly, 34, 0, TAU);
      g.fill();
      g.fillStyle = '#fffbe6';
      g.beginPath();
      g.arc(lx, ly, 7, 0, TAU);
      g.fill();
      g.restore();
      f.lure = { x: f.x + f.dir * lx * s, y: f.y + (ly + bob) * s };
    },

    /** Over Drip: rain streaks, hail falling, snowflakes, current, crystals, icicles, sparkles. */
    front(g, L, t, o, wxState, iceEdge) {
      const { W, H, u } = L;
      const dt = lastDt;
      const k = w();
      const night = o.dark;
      g.save();
      // ---- heavy rain and wind: the surface churns (in front, it fills the top of the view) ----
      const churn = Math.max(K.heavyrain, K.windy * 0.8, K.storm * 0.5);
      if (churn > 0.02) {
        g.globalCompositeOperation = 'source-over';
        const big = 1 + K.heavyrain * 1.3;
        const base = L.surfaceY + (22 + K.heavyrain * 40) * u;
        const crest = (x, ph, amp) => base + Math.sin(x / (120 * u) + t * 2.2 + ph) * amp * big * u + Math.sin(x / (47 * u) - t * 3.1 + ph * 2) * amp * big * 0.45 * u;
        // the dark rough water above the crests
        const dg = g.createLinearGradient(0, 0, 0, base + 20 * u);
        dg.addColorStop(0, `rgba(30,45,65,${(0.55 + K.heavyrain * 0.35) * churn})`);
        dg.addColorStop(1, `rgba(60,90,125,${(0.25 + K.heavyrain * 0.3) * churn})`);
        g.fillStyle = dg;
        g.beginPath();
        g.moveTo(0, 0);
        for (let x = 0; x <= W; x += 12 * u) g.lineTo(x, crest(x, 0, 10));
        g.lineTo(W, 0);
        g.fill();
        // foaming white crests, two rows
        g.lineCap = 'round';
        for (let row = 0; row < 2; row++) {
          g.strokeStyle = `rgba(245,252,255,${(0.75 - row * 0.3) * churn})`;
          g.lineWidth = (4 - row * 1.5) * u;
          g.beginPath();
          for (let x = 0; x <= W; x += 10 * u) {
            const y = crest(x, row * 1.7, 10 - row * 3) + row * 14 * u;
            x ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.stroke();
        }
        // spray and foam flecks under the crests
        for (let i = 0; i < W / (14 * u); i++) {
          const x = (i * 14 * u + Math.sin(i * 7.1) * 10 * u + t * 30 * u * (K.windy > 0.3 ? 1 : 0.2)) % W;
          const y = crest(x, 0, 10) + (Math.sin(i * 3.3 + t * 2) * (16 + K.heavyrain * 26)) * u;
          g.fillStyle = `rgba(255,255,255,${0.6 * churn * Math.abs(Math.sin(i + t * 1.5))})`;
          g.beginPath();
          g.arc(x, y, (1.2 + (i % 3)) * u, 0, TAU);
          g.fill();
        }
      }
      g.globalCompositeOperation = 'source-over';
      // ---- rain streaks ----
      if (streaks.length) {
        g.lineCap = 'round';
        const wind = 0;
        void wind;
        for (const s of streaks) {
          const a = s.a * Math.min(1, s.life * 3) * (1 - night * 0.1);
          const dx = (s.v * 0.0006 + 0.08) * s.len * (K.windy > 0.3 ? 2 : 1);
          g.strokeStyle = `rgba(225,240,255,${a})`;
          g.lineWidth = (0.8 + s.z * 1.4) * u;
          g.beginPath();
          g.moveTo(s.x, s.y);
          g.lineTo(s.x + dx * 0.2, s.y + s.len);
          g.stroke();
        }
      }
      // ---- hail ----
      for (const s of hail) {
        if (s.splash > 0) {
          const y0 = ceilY(L, s.z);
          g.strokeStyle = `rgba(255,255,255,${0.7 * s.splash})`;
          g.lineWidth = 1.6 * u;
          const rr = (1 - s.splash) * 40 * u + 6 * u;
          g.beginPath();
          g.ellipse(s.x, y0, rr, rr * 0.25, 0, 0, TAU);
          g.stroke();
        }
        // a trail of fizz behind it
        g.fillStyle = 'rgba(240,250,255,0.5)';
        for (let j = 1; j < 4; j++) {
          g.beginPath();
          g.arc(s.x + Math.sin(t * 8 + j) * 2 * u, s.y - j * s.r * 1.1, s.r * (0.25 - j * 0.05), 0, TAU);
          g.fill();
        }
        drawHail(g, s, u);
      }
      // ---- snowflakes ----
      for (const f of flakes) {
        const a = (0.55 + f.z * 0.4) * (1 - night * 0.25);
        if (f.crystal) flake(g, f.x, f.y, f.r * 1.5, f.rot, a);
        else {
          const sg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          sg.addColorStop(0, `rgba(255,255,255,${a})`);
          sg.addColorStop(0.5, `rgba(255,255,255,${a * 0.7})`);
          sg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sg;
          g.beginPath();
          g.arc(f.x, f.y, f.r, 0, TAU);
          g.fill();
        }
      }
      // ---- ice crystals hanging in the deep cold ----
      for (const c of crystals) {
        const tw = 0.5 + 0.5 * Math.sin(t * 2 + c.ph);
        const a = K.extremecold * (0.45 + 0.5 * tw);
        g.save();
        g.translate(c.x, c.y);
        g.rotate(Math.sin(t * 0.5 + c.ph) * 0.4);
        g.fillStyle = `rgba(220,245,255,${a * 0.7})`;
        g.strokeStyle = `rgba(255,255,255,${a})`;
        g.lineWidth = 1.2 * u;
        g.beginPath();
        g.moveTo(0, -c.r * 1.5);
        g.lineTo(c.r * 0.6, 0);
        g.lineTo(0, c.r * 1.5);
        g.lineTo(-c.r * 0.6, 0);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
        if (tw > 0.92) twinkle(g, c.x, c.y - c.r * 1.4, c.r * 1.4, (tw - 0.92) * 10 * K.extremecold);
      }
      // ---- icicles under the ice ----
      const iceK = Math.max(K.freezing, K.extremecold) * (wxState ? clamp(wxState.ice * 1.4) : 1);
      if (iceK > 0.03 && iceEdge) {
        if (!icicles || icicles.W !== W) icicles = makeIcicles(L);
        const grow = smoothstep(0, 1, iceK);
        // the cooler's close-up is small: keep the icicles up out of Drip's face
        const longer = (1 + K.extremecold * 1.1) * (L.compact ? 0.4 : 1);
        // in the deep cold a thick, snowy shelf of ice hangs under the surface
        const shelf = K.extremecold * grow;
        if (shelf > 0.02) {
          const sg = g.createLinearGradient(0, 0, 0, iceEdge(W * 0.5) + 30 * u);
          sg.addColorStop(0, `rgba(255,255,255,${0.95 * shelf})`);
          sg.addColorStop(0.7, `rgba(240,248,255,${0.92 * shelf})`);
          sg.addColorStop(1, `rgba(200,230,250,${0.85 * shelf})`);
          g.fillStyle = sg;
          g.beginPath();
          g.moveTo(0, 0);
          for (let x = 0; x <= W + 10 * u; x += 10 * u) {
            const lump = Math.abs(Math.sin(x / (70 * u))) * 16 * u + Math.max(0, Math.sin(x / (260 * u) + 1.3)) * 46 * u + Math.sin(x / (23 * u)) * 4 * u;
            g.lineTo(x, iceEdge(x) + 4 * u + lump * shelf);
          }
          g.lineTo(W, 0);
          g.closePath();
          g.fill();
          g.strokeStyle = `rgba(150,195,230,${0.8 * shelf})`;
          g.lineWidth = 3 * u;
          g.stroke();
          // snow texture: soft lumps and glints on the shelf
          for (let i = 0; i < W / (12 * u); i++) {
            const x = (i * 12 * u + Math.sin(i * 7.3) * 8 * u) % W;
            const y = iceEdge(x) - Math.abs(Math.sin(i * 3.1)) * 30 * u;
            g.fillStyle = `rgba(${i % 3 ? '255,255,255' : '205,228,245'},${0.8 * shelf})`;
            g.beginPath();
            g.arc(x, y, (4 + (i % 4) * 3) * u, 0, TAU);
            g.fill();
          }
        }
        for (const ic of icicles) {
          const y = iceEdge(ic.x) - 4 * u;
          ic.y0 = y;
          const len = ic.len * grow * longer * (0.9 + 0.1 * Math.sin(ic.ph));
          drawIcicle(g, ic.x, y + (shelf > 0.02 ? 12 * u * shelf : 0), len, ic.w * (0.7 + 0.3 * grow) * (1 + K.extremecold * 0.9), (1 - night * 0.35));
        }
        // the pipe's horn freezes: frost on the brass and an icicle hanging off its lip
        if (L.mouth && K.extremecold > 0.05) {
          const m = L.mouth;
          const a = K.extremecold * grow;
          g.fillStyle = `rgba(240,250,255,${0.7 * a})`;
          g.beginPath();
          g.ellipse(m.x + 10 * u, m.y - 40 * u, 42 * u, 12 * u, 0, 0, TAU);
          g.fill();
          drawIcicle(g, m.x + 6 * u, m.y + 30 * u, 150 * u * a, 26 * u, a);
          drawIcicle(g, m.x + 34 * u, m.y + 36 * u, 80 * u * a, 16 * u, a);
        }
        g.fillStyle = 'rgba(220,245,255,0.85)';
        for (const d of drips) {
          g.globalAlpha = d.a;
          g.beginPath();
          g.ellipse(d.x, d.y, 2.4 * u, 3.6 * u, 0, 0, TAU);
          g.fill();
        }
        g.globalAlpha = 1;
      }
      // ---- the wind's current streaming past ----
      if (currentLines.length) {
        g.lineCap = 'round';
        for (const c of currentLines) {
          const x0 = c.x - c.len;
          const lg = g.createLinearGradient(x0, 0, c.x, 0);
          lg.addColorStop(0, 'rgba(255,255,255,0)');
          lg.addColorStop(0.7, `rgba(240,250,255,${c.a * K.windy})`);
          lg.addColorStop(1, 'rgba(255,255,255,0)');
          g.strokeStyle = lg;
          g.lineWidth = c.w;
          g.beginPath();
          for (let i = 0; i <= 10; i++) {
            const x = x0 + (c.len * i) / 10;
            const y = c.y + Math.sin(x / (160 * u) + c.ph) * 18 * u + c.curve * (x - x0);
            i ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.stroke();
        }
      }
      // ---- smoke specks ----
      if (soot.length) {
        for (const p of soot) {
          g.fillStyle = `rgba(70,40,20,${(0.18 + p.z * 0.3) * K.smoke})`;
          g.beginPath();
          g.arc(p.x, p.y, (0.8 + p.z * 2.2) * u, 0, TAU);
          g.fill();
        }
      }
      // ---- heat shimmer: wobbling bands of light rising ----
      if (K.hot > 0.02) {
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 8; i++) {
          const y = H - (((t * 40 * u) + i * H / 8) % H);
          g.strokeStyle = `rgba(255,230,160,${0.05 * K.hot})`;
          g.lineWidth = 10 * u;
          g.beginPath();
          for (let x = 0; x <= W; x += 24 * u) {
            const yy = y + Math.sin(x / (60 * u) + t * 3 + i) * 5 * u;
            x ? g.lineTo(x, yy) : g.moveTo(x, yy);
          }
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }
      // ---- sparkles ----
      g.globalCompositeOperation = 'lighter';
      for (const s of glints) {
        const p = s.t / s.life;
        const a = Math.sin(p * Math.PI) * (s.a === 1 ? 1 : 0.9);
        twinkle(g, s.x, s.y, s.r * (0.6 + 0.4 * Math.sin(p * Math.PI)), a, K.hot > 0.3 ? '255,240,190' : '255,255,255');
      }
      g.restore();
      // ---- the angler, swimming just ahead of him with its lure lit ----
      if (lantern) this.lanternFish(g, L, t, K.fog);
      // ---- the fog's low bank, rolling over the sand in front of him ----
      if (K.fog > 0.02) this.fogBanks(g, L, t, K.fog, 'front', o.dark);
      void dt;
    },

    /** The moon's shimmer and its rings, laid over the graded scene so they stay silver. */
    moonShimmer(g, L, t, o) {
      const { W, u } = L;
      g.save();
      // ---- the moon in its window: a broken silver shimmer just under the surface, ----
      // ---- ripple rings spreading wide around it across the surface band ----
      if (K.nightclear > 0.02 && o.dark > 0.3) {
        const lm = L.light || {};
        // phase and height matter, but a clear night always shows the moon's shimmer
        const lit = 0.75 + 0.25 * (lm.moonLit ?? 0.7);
        const a = K.nightclear * smoothstep(0.3, 0.9, o.dark) * lit * (0.8 + 0.2 * (lm.moonUp ?? 1));
        const mx = W * clamp(lm.moonUp > 0.2 ? lm.moonX ?? 0.47 : 0.47, 0.3, 0.62);
        const my = L.surfaceY + 52 * u;
        moonAt = mx / W;
        g.globalCompositeOperation = 'lighter';
        // Snell's window: a soft wide glow of sky
        const wg = g.createRadialGradient(mx, my, 0, mx, my, 560 * u);
        wg.addColorStop(0, `rgba(150,185,250,${0.4 * a})`);
        wg.addColorStop(0.35, `rgba(100,140,230,${0.16 * a})`);
        wg.addColorStop(1, 'rgba(90,120,200,0)');
        g.fillStyle = wg;
        g.save();
        g.translate(mx, my);
        g.scale(1, 0.24);
        g.translate(-mx, -my);
        g.fillRect(mx - 560 * u, my - 560 * u, 1120 * u, 1120 * u);
        g.restore();
        // the ripple rings: many, wide and flat, each a bright broken arc that wavers
        g.lineCap = 'round';
        const NR = 9;
        for (let i = 0; i < NR; i++) {
          const p = (t * 0.035 + i / NR) % 1;
          const rx = (50 + p * 620) * u;
          const ry = rx * 0.13;
          const fade = smoothstep(0, 0.08, p) * (1 - p) ** 1.3;
          g.lineWidth = (3.4 - p * 1.8) * u;
          // broken into arcs: brightest on the near (lower) side, where the light catches
          for (let s2 = 0; s2 < 6; s2++) {
            const a0 = (s2 / 6) * TAU + Math.sin(i * 3.1 + s2) * 0.3 + t * 0.05;
            const len = 0.6 + 0.35 * Math.sin(i * 1.7 + s2 * 2.3);
            const near = 0.55 + 0.45 * Math.sin(a0 + len * 0.5);
            g.strokeStyle = `rgba(195,220,255,${1.0 * a * fade * near})`;
            g.beginPath();
            g.ellipse(mx, my + 4 * u, rx, ry, 0, a0, a0 + len);
            g.stroke();
          }
        }
        // the moon itself, broken by the ripples into bright wobbling squiggles
        const mr = 60 * u;
        g.lineWidth = 3.6 * u;
        for (let i = -7; i <= 7; i++) {
          const yy = my - 8 * u + i * mr * 0.12;
          const half = Math.sqrt(Math.max(0, 1 - (i / 7.5) ** 2)) * mr * 1.3;
          const off = Math.sin(t * 1.6 + i * 0.9) * 9 * u + Math.sin(t * 0.7 + i * 2.1) * 5 * u;
          const bright = 0.6 + 0.4 * Math.sin(t * 3.1 + i * 1.3);
          g.strokeStyle = `rgba(240,246,255,${0.85 * a * bright})`;
          g.beginPath();
          // each slice is a little squiggle, not a straight bar
          for (let q = 0; q <= 10; q++) {
            const xx = mx + off - half + (q / 10) * half * 2;
            const y2 = yy + Math.sin(q * 1.4 + t * 4 + i) * 2.2 * u;
            q ? g.lineTo(xx, y2) : g.moveTo(xx, y2);
          }
          g.stroke();
        }
        const halo = g.createRadialGradient(mx, my, mr * 0.3, mx, my, mr * 3.2);
        halo.addColorStop(0, `rgba(225,236,255,${0.55 * a})`);
        halo.addColorStop(1, 'rgba(220,232,255,0)');
        g.fillStyle = halo;
        g.save();
        g.translate(mx, my);
        g.scale(1, 0.55);
        g.translate(-mx, -my);
        g.fillRect(mx - mr * 3.2, my - mr * 3.2, mr * 6.4, mr * 6.4);
        g.restore();
        // a faint bright line where the surface meets the air
        const lg = g.createLinearGradient(mx - 600 * u, 0, mx + 600 * u, 0);
        lg.addColorStop(0, 'rgba(170,200,255,0)');
        lg.addColorStop(0.5, `rgba(190,215,255,${0.5 * a})`);
        lg.addColorStop(1, 'rgba(170,200,255,0)');
        g.fillStyle = lg;
        g.fillRect(mx - 600 * u, L.surfaceY, 1200 * u, 2 * u);
      }
      g.restore();
    },

    /** Behind Drip: smoke turns the whole reef a dusty amber, thicker with distance. */
    backGrade(g, L, t, o) {
      if (K.smoke < 0.02) return;
      const { W, H } = L;
      const a = K.smoke;
      g.save();
      // everything takes on the smoke's hue, keeping its light and shade
      g.globalCompositeOperation = 'color';
      g.fillStyle = `rgba(205,125,65,${0.85 * a})`;
      g.fillRect(0, 0, W, H);
      // and a thick, warm haze that swallows the distance (the near sand shows through more)
      g.globalCompositeOperation = 'source-over';
      const hg = g.createLinearGradient(0, 0, 0, H);
      hg.addColorStop(0, `rgba(225,150,90,${0.6 * a})`);
      hg.addColorStop(0.5, `rgba(205,135,85,${0.42 * a})`);
      hg.addColorStop(0.8, `rgba(190,125,80,${0.25 * a})`);
      hg.addColorStop(1, `rgba(170,110,70,${0.15 * a})`);
      g.fillStyle = hg;
      g.fillRect(0, 0, W, H);
      g.restore();
      void t;
      void o;
    },

    /** After the grade: what glows through fog, smoke and the night. */
    post(g, L, t, o) {
      const { W, H, u } = L;
      g.save();
      // smoke: Drip is in front of most of it (see backGrade); a thin veil and the dim red sun
      if (K.smoke > 0.02) {
        const a = K.smoke;
        // the near things (grass, the close boulder) take a little of the amber too
        g.globalCompositeOperation = 'color';
        g.fillStyle = `rgba(205,125,65,${0.3 * a})`;
        g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'source-over';
        const hg = g.createLinearGradient(0, 0, 0, H);
        hg.addColorStop(0, `rgba(215,140,80,${0.3 * a})`);
        hg.addColorStop(0.6, `rgba(200,130,80,${0.1 * a})`);
        hg.addColorStop(1, `rgba(170,110,70,${0.12 * a})`);
        g.fillStyle = hg;
        g.fillRect(0, 0, W, H);
        const sx = (L.light ? L.light.sunX : 0.4) * W;
        const sg = g.createRadialGradient(sx, L.surfaceY + 30 * u, 0, sx, L.surfaceY + 30 * u, 90 * u);
        sg.addColorStop(0, `rgba(255,200,130,${0.7 * a * (1 - o.dark)})`);
        sg.addColorStop(0.45, `rgba(255,150,80,${0.35 * a * (1 - o.dark)})`);
        sg.addColorStop(1, 'rgba(255,150,80,0)');
        g.fillStyle = sg;
        g.fillRect(sx - 90 * u, 0, 180 * u, 180 * u);
      }
      // hot: everything warms to gold
      if (K.hot > 0.02) {
        g.globalCompositeOperation = 'soft-light';
        g.fillStyle = `rgba(255,190,80,${0.45 * K.hot})`;
        g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'source-over';
        const tg = g.createLinearGradient(0, 0, 0, H);
        tg.addColorStop(0, `rgba(255,220,130,${0.22 * K.hot})`);
        tg.addColorStop(1, `rgba(255,200,110,${0.05 * K.hot})`);
        g.fillStyle = tg;
        g.fillRect(0, 0, W, H);
      }
      // high UV: harsh, bright and a little bleached
      if (K.uv > 0.02) {
        g.globalCompositeOperation = 'screen';
        g.fillStyle = `rgba(120,170,210,${0.04 * K.uv})`;
        g.fillRect(0, 0, W, H);
      }
      // a downpour: dark, heavy water
      if (K.heavyrain > 0.02) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgba(95,115,150,${0.5 * K.heavyrain})`;
        g.fillRect(0, 0, W, H);
      }
      // cloudy: flat, grey-blue and a little dim
      if (K.cloudy > 0.02) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgba(120,150,190,${0.45 * K.cloudy})`;
        g.fillRect(0, 0, W, H);
      }
      // the lantern fish's light, cutting through the fog
      if (lantern && lantern.lure) {
        g.globalCompositeOperation = 'lighter';
        const { x, y } = lantern.lure;
        const fl = 0.85 + 0.15 * Math.sin(t * 5) * Math.sin(t * 2.3);
        const lg = g.createRadialGradient(x, y, 0, x, y, 160 * u);
        lg.addColorStop(0, `rgba(255,240,170,${0.55 * K.fog * fl})`);
        lg.addColorStop(0.1, `rgba(255,220,130,${0.22 * K.fog * fl})`);
        lg.addColorStop(1, 'rgba(255,200,110,0)');
        g.fillStyle = lg;
        g.fillRect(x - 160 * u, y - 160 * u, 320 * u, 320 * u);
        // and a warm pool on the sand below it
        const py = L.groundAt(x) + 30 * u;
        const pg = g.createRadialGradient(x, py, 0, x, py, 200 * u);
        pg.addColorStop(0, `rgba(255,220,140,${0.3 * K.fog * fl})`);
        pg.addColorStop(1, 'rgba(255,220,140,0)');
        g.save();
        g.translate(x, py);
        g.scale(1, 0.25);
        g.translate(-x, -py);
        g.fillStyle = pg;
        g.fillRect(x - 200 * u, py - 200 * u, 400 * u, 400 * u);
        g.restore();
      }
      g.restore();
      this.moonShimmer(g, L, t, o);
      this.finish(g, L, o);
    },

    /**
     * The last word on the picture: clear water. Lifts contrast and colour so the scene reads
     * deep blue with bright highlights instead of milky. Fog and smoke are meant to be hazy,
     * so they get less of it.
     */
    finish(g, L, o) {
      const k = 1 - 0.75 * Math.max(K.fog, K.smoke);
      if (k < 0.05) return;
      const cv = g.canvas;
      if (!gradeBuf || gradeBuf.width !== cv.width || gradeBuf.height !== cv.height) {
        gradeBuf = document.createElement('canvas');
        gradeBuf.width = cv.width;
        gradeBuf.height = cv.height;
      }
      const bg = gradeBuf.getContext('2d');
      bg.globalCompositeOperation = 'copy';
      bg.drawImage(cv, 0, 0);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      const c = 1 + 0.16 * k * (1 - o.dark * 0.4);
      const sat = 1 + 0.2 * k;
      g.filter = `contrast(${c.toFixed(3)}) saturate(${sat.toFixed(3)}) brightness(${(1 + 0.02 * k).toFixed(3)})`;
      g.globalCompositeOperation = 'copy';
      g.drawImage(gradeBuf, 0, 0);
      g.filter = 'none';
      g.restore();
      // a lens vignette: the corners and the near sand fall into deeper blue, which keeps
      // the bright floor from glaring and pulls the eye to Drip
      const { W, H } = L;
      g.save();
      g.globalCompositeOperation = 'multiply';
      const vg = g.createRadialGradient(W * 0.5, H * 0.45, H * 0.35, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.56);
      vg.addColorStop(0, 'rgb(255,255,255)');
      const e = 0.3 * k;
      vg.addColorStop(1, `rgb(${Math.round(255 - 200 * e)},${Math.round(255 - 150 * e)},${Math.round(255 - 90 * e)})`);
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
      // the near sand: a touch darker and warmer toward the bottom edge
      const sg = g.createLinearGradient(0, H * 0.8, 0, H);
      sg.addColorStop(0, 'rgb(255,255,255)');
      sg.addColorStop(1, `rgb(${Math.round(255 - 60 * k)},${Math.round(255 - 75 * k)},${Math.round(255 - 70 * k)})`);
      g.fillStyle = sg;
      g.fillRect(0, H * 0.8, W, H * 0.2);
      g.restore();
    },
  };
  return api;
}
