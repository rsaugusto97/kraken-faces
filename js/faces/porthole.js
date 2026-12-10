// Weather: a little illustrated world that fills the whole screen. The sky follows the
// real sun (and moon phase), the weather comes from the live forecast, and the land
// changes with the seasons: blossoms in spring, fireflies on summer nights, falling
// leaves in autumn, snow that settles in winter. A cottage lights up after dark.

import { TAU, clamp, ease, fmtClock, fmtHour, hex, mix, rgb, rng, smoothstep, tempStr, text, textWidth, roundRect } from '../util.js';
import { guessLocation, moonPhase, moonPosition, sunPosition } from '../astro.js';
import { describe, weather } from '../weather.js';
import { pill } from '../ui.js';

const H = hex;
const HORIZON = 400;
const COTTAGE_X = 548;

// [sun altitude, sky top, sky near horizon] for a clear sky: bright and saturated.
const SKY = [
  [-18, H('#070b24'), H('#14204a')],
  [-12, H('#0c1440'), H('#263070')],
  [-6, H('#1f2a6e'), H('#8a5aa8')],
  [-2, H('#3a3f8f'), H('#ff8f8f')],
  [1, H('#4c63b8'), H('#ffad6b')],
  [6, H('#4a8ae0'), H('#ffd59a')],
  [15, H('#3e96f0'), H('#b6e3ff')],
  [45, H('#2f8cf0'), H('#a8dcff')],
];
function skyAt(alt) {
  if (alt <= SKY[0][0]) return [SKY[0][1], SKY[0][2]];
  for (let i = 1; i < SKY.length; i++) {
    if (alt <= SKY[i][0]) {
      const [a0, t0, b0] = SKY[i - 1];
      const [a1, t1, b1] = SKY[i];
      const t = (alt - a0) / (a1 - a0);
      return [mix(t0, t1, t), mix(b0, b1, t)];
    }
  }
  const last = SKY[SKY.length - 1];
  return [last[1], last[2]];
}

const LAND = {
  spring: { hills: ['#a8e09a', '#76cc80', '#4cb468'], trees: ['#3fa05c', '#5dbb6c'], accent: '#ffb6d5' },
  summer: { hills: ['#8fd47c', '#5cba66', '#38994f'], trees: ['#2e8c48', '#43a457'], accent: '#ffe066' },
  autumn: { hills: ['#dcc983', '#c6a85e', '#a48d4c'], trees: ['#f28c3a', '#e2572f', '#f5b83f'], accent: '#e2572f' },
  winter: { hills: ['#a7beb6', '#88a698', '#6f8f80'], trees: ['#3d6e5c'], accent: null },
  snow: { hills: ['#f4f8fe', '#e6eef9', '#d8e4f3'], trees: ['#3d6e5c'], accent: null },
};
const NIGHT = H('#0d1631');

function seasonOf(date, lat) {
  let m = date.getMonth();
  if (lat < 0) m = (m + 6) % 12;
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

/** Horizontal position for an azimuth, looking toward the equator. */
function azToX(az, lat) {
  const rel = lat >= 0 ? az - 180 : az > 180 ? az - 360 : az;
  return 320 + (rel / 100) * 250;
}
const altToY = (alt) => Math.max(78, HORIZON - (alt / 60) * 310);

function makeLayer(R, base, amp, freq) {
  const ph = [R() * TAU, R() * TAU];
  const pts = [];
  for (let x = -16; x <= 656; x += 8) {
    pts.push([x, base + Math.sin(x / freq + ph[0]) * amp + Math.sin(x / (freq * 0.43) + ph[1]) * amp * 0.3]);
  }
  return pts;
}
const yAt = (pts, x) => {
  const i = clamp(Math.floor((x + 16) / 8), 0, pts.length - 2);
  const t = (x + 16 - i * 8) / 8;
  return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
};

function fillLayer(g, pts, color) {
  g.beginPath();
  g.moveTo(pts[0][0], 700);
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(pts[pts.length - 1][0], 700);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function cloudPath(g, c, dx = 0, dy = 0, grow = 0) {
  g.beginPath();
  for (const p of c.puffs) {
    g.moveTo(c.x + p.dx + dx + p.r + grow, c.y + p.dy + dy);
    g.arc(c.x + p.dx + dx, c.y + p.dy + dy, p.r + grow, 0, TAU);
  }
  roundRect(g, c.x - c.w / 2 + dx, c.y + dy - 6, c.w, c.base + 6 + grow, Math.min(16, c.base), false);
}

function makeCloud(R, y0, y1) {
  const w = 90 + R() * 110;
  const n = 3 + Math.floor(R() * 3);
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const r = 20 + Math.sin(t * Math.PI) * (16 + R() * 18);
    puffs.push({ dx: (t - 0.5) * (w - 30), dy: -r * 0.55, r });
  }
  return { x: R() * 900 - 130, y: y0 + R() * (y1 - y0), w, base: 22, puffs, speed: 0.5 + R() * 0.8, s: 0.8 + R() * 0.4 };
}

function drawMoon(g, x, y, r, phase, mirror, alpha) {
  g.save();
  g.translate(x, y);
  g.globalAlpha = alpha;
  const glow = g.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 3.5);
  glow.addColorStop(0, 'rgba(255,240,200,0.35)');
  glow.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = glow;
  g.beginPath();
  g.arc(0, 0, r * 3.5, 0, TAU);
  g.fill();
  if (mirror) g.scale(-1, 1);
  g.fillStyle = 'rgba(40,48,90,0.6)';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  const waxing = phase < 0.5;
  if (!waxing) g.scale(-1, 1);
  const k = Math.cos(phase * TAU);
  g.fillStyle = '#fff3cf';
  g.beginPath();
  g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  g.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
  g.fill();
  g.restore();
}

function drawSun(g, x, y, low, vis, t) {
  const col = mix(H('#ffe680'), H('#ff9d4d'), low);
  const glow = g.createRadialGradient(x, y, 20, x, y, 190);
  glow.addColorStop(0, rgb(col, 0.55 * vis));
  glow.addColorStop(1, rgb(col, 0));
  g.fillStyle = glow;
  g.fillRect(x - 190, y - 190, 380, 380);
  g.save();
  g.globalAlpha = vis;
  g.translate(x, y);
  g.rotate(t * 0.12);
  g.strokeStyle = rgb(mix(col, H('#ffffff'), 0.2), 0.9);
  g.lineCap = 'round';
  g.lineWidth = 9;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const r0 = 50 + Math.sin(t * 2 + i) * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    g.lineTo(Math.cos(a) * (r0 + 14), Math.sin(a) * (r0 + 14));
    g.stroke();
  }
  const disc = g.createRadialGradient(-10, -10, 4, 0, 0, 38);
  disc.addColorStop(0, '#fffbe0');
  disc.addColorStop(1, rgb(col));
  g.fillStyle = disc;
  g.beginPath();
  g.arc(0, 0, 37, 0, TAU);
  g.fill();
  g.restore();
}

/** Colourful forecast icon centred on (x, y). */
export function drawIcon(g, kind, isDay, x, y, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const cloud = (cx, cy, c = '#ffffff', sh = '#c9dcf2') => {
    const puff = (col, oy) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(cx - 8, cy + 2 + oy, 8, 0, TAU);
      g.arc(cx + 1, cy - 4 + oy, 10, 0, TAU);
      g.arc(cx + 10, cy + 2 + oy, 8, 0, TAU);
      roundRect(g, cx - 16, cy + 1 + oy, 34, 9, 4.5, false);
      g.fill();
    };
    puff(sh, 2.5);
    puff(c, 0);
  };
  const sun = (cx, cy, r) => {
    g.strokeStyle = '#ffb02e';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r + 3.5), cy + Math.sin(a) * (r + 3.5));
      g.lineTo(cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7));
      g.stroke();
    }
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fill();
  };
  const moon = (cx, cy, r) => {
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.arc(cx, cy, r, 0.35 * Math.PI, 1.65 * Math.PI, false);
    g.arc(cx + r * 0.45, cy - r * 0.1, r * 0.78, 1.55 * Math.PI, 0.45 * Math.PI, true);
    g.closePath();
    g.fill();
  };
  if (kind === 'clear') isDay ? sun(0, 0, 8) : moon(0, 0, 10);
  else if (kind === 'partly') {
    isDay ? sun(-6, -6, 7) : moon(-6, -7, 8);
    cloud(4, 3);
  } else if (kind === 'fog') {
    g.strokeStyle = '#e2e8f0';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-13 + (i % 2) * 4, -7 + i * 7);
      g.lineTo(13 - ((i + 1) % 2) * 4, -7 + i * 7);
      g.stroke();
    }
  } else {
    if (kind === 'storm') cloud(0, -5, '#aab3c5', '#7c869c');
    else cloud(0, -5);
    if (kind === 'rain') {
      g.fillStyle = '#5ab4ff';
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.ellipse(i * 8 - 1, 14, 2.4, 4, 0.25, 0, TAU);
        g.fill();
      }
    } else if (kind === 'snow') {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.8;
      for (let i = -1; i <= 1; i++) {
        const fx = i * 8;
        const fy = 15 + (i % 2) * 3;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          g.beginPath();
          g.moveTo(fx - Math.cos(a) * 3.5, fy - Math.sin(a) * 3.5);
          g.lineTo(fx + Math.cos(a) * 3.5, fy + Math.sin(a) * 3.5);
          g.stroke();
        }
      }
    } else if (kind === 'storm') {
      g.fillStyle = '#ffc83d';
      g.beginPath();
      g.moveTo(2, 4);
      g.lineTo(-5, 14);
      g.lineTo(0, 14);
      g.lineTo(-3, 22);
      g.lineTo(6, 11);
      g.lineTo(1, 11);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}

export default function createPorthole() {
  const R = rng(42);
  const stars = Array.from({ length: 110 }, () => ({
    x: R() * 640, y: 20 + R() * (HORIZON - 40), r: 0.8 + R() * 1.6, tw: R() * TAU, sp: 0.6 + R() * 2,
  }));
  const sparkles = Array.from({ length: 7 }, () => ({ x: 60 + R() * 520, y: 40 + R() * 260, tw: R() * TAU }));
  const far = makeLayer(R, 392, 16, 120);
  const mid = makeLayer(R, 432, 20, 95);
  const near = makeLayer(R, 478, 14, 140);
  const farTrees = Array.from({ length: 9 }, () => ({ x: 20 + R() * 600, h: 26 + R() * 14, k: R(), pine: R() < 0.4 }));
  const midTrees = Array.from({ length: 6 }, () => ({ x: 30 + R() * 580, h: 36 + R() * 16, k: R(), pine: R() < 0.35 }));
  const clouds = Array.from({ length: 10 }, () => makeCloud(R, 70, 300));
  const blanket = Array.from({ length: 9 }, (_, i) => ({ x: -40 + i * 90, r: 60 + R() * 30, dy: R() * 20 }));
  const drops = Array.from({ length: 160 }, () => ({ x: R() * 700 - 30, y: R() * 640, s: 0.75 + R() * 0.5, ph: R() * TAU, layer: R() < 0.6 ? 0 : 1, rot: R() * TAU }));
  const bits = Array.from({ length: 14 }, () => ({ x: R() * 640, y: R() * 640, ph: R() * TAU, s: 0.6 + R() * 0.8, c: R() }));
  const flies = Array.from({ length: 14 }, () => ({ x: 40 + R() * 560, y: 380 + R() * 140, ph: R() * TAU, sp: 0.5 + R() }));
  const birds = [];
  let birdTimer = 4;
  const smoke = [];
  let smokeTimer = 0;
  let flash = 0;
  let nextFlash = 2 + R() * 6;
  let bolt = null;
  let cloudAmt = null;
  let precipAmt = null;
  let seen = false;

  return {
    render(g, env) {
      const { settings, now, dt, t } = env;
      const units = settings.units;
      const h24 = settings.clock24;
      const hasLoc = settings.weather.lat != null;
      const loc = hasLoc ? { lat: settings.weather.lat, lon: settings.weather.lon } : guessLocation();
      const w = weather.data;
      const desc = w ? describe(w.code) : { text: '', kind: 'partly', intensity: 0 };
      const sun = sunPosition(now, loc.lat, loc.lon);
      const moon = moonPosition(now, loc.lat, loc.lon);
      const { phase } = moonPhase(now);
      const season = seasonOf(now, loc.lat);

      const coverT = w ? clamp(w.cover / 100) : 0.25;
      const precipT = w ? desc.intensity : 0;
      if (cloudAmt == null || (w && !seen)) {
        cloudAmt = coverT;
        precipAmt = precipT;
        if (w) seen = true;
      }
      cloudAmt += (coverT - cloudAmt) * ease(dt, 0.5);
      precipAmt += (precipT - precipAmt) * ease(dt, 0.5);

      const dark = smoothstep(4, -10, sun.alt);
      const sunset = smoothstep(14, 0, sun.alt) * (1 - smoothstep(-2, -8, sun.alt));
      const stormy = desc.kind === 'storm' ? 1 : 0;
      const grey = clamp(cloudAmt * 0.42 + precipAmt * 0.22 + stormy * 0.25 + (desc.kind === 'fog' ? 0.45 : 0), 0, 0.85);
      const raining = desc.kind === 'rain' || desc.kind === 'storm';
      const snowing = desc.kind === 'snow';
      const snowGround = snowing || (season === 'winter' && w && w.temp <= 0.5);
      const fair = !raining && !snowing && cloudAmt < 0.7;

      // ---------- sky ----------
      let [top, bottom] = skyAt(sun.alt);
      top = mix(top, mix(H('#7b8799'), H('#10141d'), dark), grey);
      bottom = mix(bottom, mix(H('#bcc5d1'), H('#1c212c'), dark), grey * 0.85);
      const sky = g.createLinearGradient(0, 0, 0, HORIZON + 40);
      sky.addColorStop(0, rgb(top));
      sky.addColorStop(1, rgb(bottom));
      g.fillStyle = sky;
      g.fillRect(0, 0, 640, 640);

      // stars
      const starA = dark * (1 - cloudAmt * 0.85);
      if (starA > 0.02) {
        g.fillStyle = '#fff';
        for (const s of stars) {
          g.globalAlpha = starA * (0.5 + 0.5 * Math.sin(t * s.sp + s.tw));
          g.beginPath();
          g.arc(s.x, s.y, s.r * 0.7, 0, TAU);
          g.fill();
        }
        g.fillStyle = '#fff7d6';
        for (const s of sparkles) {
          const a = starA * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.8 + s.tw)));
          if (a < 0.05) continue;
          g.globalAlpha = a;
          const r = 6;
          g.beginPath();
          g.moveTo(s.x, s.y - r);
          g.quadraticCurveTo(s.x, s.y, s.x + r, s.y);
          g.quadraticCurveTo(s.x, s.y, s.x, s.y + r);
          g.quadraticCurveTo(s.x, s.y, s.x - r, s.y);
          g.quadraticCurveTo(s.x, s.y, s.x, s.y - r);
          g.fill();
        }
        g.globalAlpha = 1;
      }

      // moon & sun
      if (moon.alt > -4) {
        const mx = azToX(moon.az, loc.lat);
        if (mx > -40 && mx < 680) drawMoon(g, mx, altToY(moon.alt), 26, phase, loc.lat < 0, (0.4 + 0.6 * dark) * (1 - cloudAmt * 0.6));
      }
      if (sun.alt > -4) {
        drawSun(g, azToX(sun.az, loc.lat), altToY(sun.alt), smoothstep(16, 0, sun.alt), 1 - cloudAmt * 0.7, t);
      }

      // rainbow: sun out while it rains
      if (raining && !stormy && sun.alt > 3 && cloudAmt < 0.92) {
        const cols = ['#ff6b6b', '#ffb84d', '#ffe66b', '#7ee08a', '#5ab4ff', '#a98bff'];
        g.save();
        g.globalAlpha = 0.32;
        g.lineWidth = 9;
        cols.forEach((c, i) => {
          g.strokeStyle = c;
          g.beginPath();
          g.arc(320, 470, 250 - i * 9, Math.PI * 1.05, Math.PI * 1.95);
          g.stroke();
        });
        g.restore();
      }

      // clouds
      const wind = w ? w.wind : 8;
      let cloudC = mix(H('#ffffff'), H('#3c4870'), dark);
      let cloudS = mix(H('#d4e4f7'), H('#2a3356'), dark);
      cloudC = mix(cloudC, H('#ffd9c7'), sunset * 0.6);
      cloudS = mix(cloudS, H('#f0a99a'), sunset * 0.6);
      const wet = clamp(precipAmt * 0.8 + stormy * 0.4);
      cloudC = mix(cloudC, mix(H('#a3abba'), H('#262c3c'), dark), wet);
      cloudS = mix(cloudS, mix(H('#7f889a'), H('#1a1f2c'), dark), wet);
      if (cloudAmt > 0.75) {
        // overcast blanket across the top
        const a = smoothstep(0.75, 0.95, cloudAmt);
        g.save();
        g.globalAlpha = a;
        g.fillStyle = rgb(cloudS);
        g.beginPath();
        for (const b of blanket) {
          const x = ((b.x + t * 4 + 80) % 800) - 80;
          g.moveTo(x + b.r, 40 + b.dy + 10);
          g.arc(x, 40 + b.dy + 10, b.r, 0, TAU);
        }
        g.rect(-10, -10, 660, 60);
        g.fill();
        g.fillStyle = rgb(cloudC);
        g.beginPath();
        for (const b of blanket) {
          const x = ((b.x + t * 4 + 80) % 800) - 80;
          g.moveTo(x + b.r, 30 + b.dy);
          g.arc(x, 30 + b.dy, b.r, 0, TAU);
        }
        g.rect(-10, -10, 660, 50);
        g.fill();
        g.restore();
      }
      const nClouds = Math.min(clouds.length, Math.floor(cloudAmt * 8 + 0.4) + (precipAmt > 0.05 ? 2 : 0));
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.x += dt * c.speed * (3 + wind * 0.45);
        if (c.x > 760) c.x -= 900;
        if (i >= nClouds) continue;
        g.fillStyle = rgb(cloudS);
        cloudPath(g, c, 0, 7);
        g.fill();
        g.fillStyle = rgb(cloudC);
        cloudPath(g, c);
        g.fill();
      }

      // ---------- land ----------
      const land = LAND[snowGround ? 'snow' : season];
      const lit = (c) => {
        let x = H(c);
        x = mix(x, mix(x, [150, 155, 160], 0.6), grey * 0.5);
        x = mix(x, H('#ff9a6a'), sunset * 0.18);
        return mix(x, NIGHT, dark * 0.78);
      };
      fillLayer(g, far, rgb(lit(land.hills[0])));
      for (const tr of farTrees) drawTree(g, tr, yAt(far, tr.x) + 3, 0.75, land, lit, season, snowGround, t);
      drawCottage(g, COTTAGE_X, yAt(far, COTTAGE_X) + 4, dark, snowGround, lit);
      fillLayer(g, mid, rgb(lit(land.hills[1])));
      for (const tr of midTrees) drawTree(g, tr, yAt(mid, tr.x) + 4, 1, land, lit, season, snowGround, t);
      fillLayer(g, near, rgb(lit(land.hills[2])));
      // spring/summer flowers on the near hill
      if (!snowGround && land.accent && (season === 'spring' || season === 'summer')) {
        g.fillStyle = rgb(lit(land.accent));
        for (let i = 0; i < 26; i++) {
          const x = (i * 97.3) % 640;
          const y = yAt(near, x) + 10 + ((i * 37) % 60);
          g.beginPath();
          g.arc(x, y, 3, 0, TAU);
          g.fill();
        }
      }

      // chimney smoke when it's chilly
      if (w && w.temp < 12) {
        smokeTimer -= dt;
        if (smokeTimer <= 0) {
          smoke.push({ x: COTTAGE_X + 15, y: yAt(far, COTTAGE_X) - 40, r: 5, a: 0.55 });
          smokeTimer = 0.9;
        }
      }
      g.fillStyle = dark > 0.5 ? 'rgb(150,160,190)' : 'rgb(235,238,245)';
      for (let i = smoke.length - 1; i >= 0; i--) {
        const p = smoke[i];
        p.y -= dt * 14;
        p.x += dt * (4 + wind * 0.4);
        p.r += dt * 4;
        p.a -= dt * 0.12;
        if (p.a <= 0) {
          smoke.splice(i, 1);
          continue;
        }
        g.globalAlpha = p.a;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;

      // ---------- weather & seasonal particles ----------
      const nDrops = Math.round(precipAmt * drops.length);
      if (nDrops > 0 && raining) {
        const slant = clamp(wind / 45, 0, 0.45);
        g.strokeStyle = dark > 0.5 ? 'rgba(170,200,240,0.5)' : 'rgba(210,235,255,0.75)';
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i < nDrops; i++) {
          const d = drops[i];
          d.y += dt * 560 * d.s;
          d.x += dt * 560 * d.s * slant;
          if (d.y > 660) {
            d.y -= 700;
            d.x = Math.random() * 700 - 60;
          }
          g.moveTo(d.x, d.y);
          g.lineTo(d.x + 14 * slant, d.y + 14);
        }
        g.stroke();
      } else if (nDrops > 0 && snowing) {
        for (let i = 0; i < nDrops; i++) {
          const d = drops[i];
          const big = d.layer === 1;
          d.y += dt * (big ? 55 : 32) * d.s;
          d.ph += dt;
          d.rot += dt * 0.6;
          if (d.y > 650) {
            d.y -= 680;
            d.x = Math.random() * 660 - 10;
          }
          const x = d.x + Math.sin(d.ph * 1.2) * 12;
          if (big) drawFlake(g, x, d.y, 6 + d.s * 3, d.rot);
          else {
            g.fillStyle = 'rgba(255,255,255,0.8)';
            g.beginPath();
            g.arc(x, d.y, 2 + d.s, 0, TAU);
            g.fill();
          }
        }
      }
      // leaves (autumn) / petals (spring) drifting down in calm weather
      if (!raining && !snowing && (season === 'autumn' || season === 'spring')) {
        const cols = season === 'autumn' ? ['#f28c3a', '#e2572f', '#f5b83f'] : ['#ffc2dc', '#ffe0ee'];
        for (const b of bits) {
          b.y += dt * 26 * b.s;
          b.x += dt * (10 + wind * 0.8) * b.s + Math.sin(t + b.ph) * 0.4;
          b.ph += dt * 2;
          if (b.y > 660 || b.x > 680) {
            b.y = -20;
            b.x = Math.random() * 600 - 40;
          }
          g.save();
          g.translate(b.x, b.y);
          g.rotate(Math.sin(b.ph) * 1.2);
          g.globalAlpha = 1 - dark * 0.5;
          g.fillStyle = cols[Math.floor(b.c * cols.length)];
          g.beginPath();
          g.ellipse(0, 0, season === 'autumn' ? 7 : 5, season === 'autumn' ? 3.5 : 3.5, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      }
      // fireflies on warm nights
      if (season === 'summer' && dark > 0.4 && !raining) {
        for (const f of flies) {
          f.ph += dt * f.sp;
          const x = f.x + Math.sin(f.ph * 0.7) * 20;
          const y = f.y + Math.cos(f.ph * 0.5) * 12;
          const a = Math.max(0, Math.sin(f.ph * 2.3)) * dark;
          const gl = g.createRadialGradient(x, y, 0, x, y, 10);
          gl.addColorStop(0, `rgba(230,255,140,${a})`);
          gl.addColorStop(1, 'rgba(230,255,140,0)');
          g.fillStyle = gl;
          g.fillRect(x - 10, y - 10, 20, 20);
        }
      }
      // birds on fair days
      if (fair && dark < 0.3) {
        birdTimer -= dt;
        if (birdTimer <= 0) {
          const y = 120 + Math.random() * 120;
          for (let i = 0; i < 3; i++) birds.push({ x: -30 - i * 26, y: y + (i % 2) * 14, ph: Math.random() * TAU });
          birdTimer = 25 + Math.random() * 25;
        }
      }
      g.strokeStyle = dark > 0.2 ? 'rgba(220,225,240,0.8)' : 'rgba(40,52,80,0.75)';
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        b.x += dt * 55;
        b.ph += dt * 9;
        if (b.x > 680) {
          birds.splice(i, 1);
          continue;
        }
        const f = Math.sin(b.ph) * 6;
        g.beginPath();
        g.moveTo(b.x - 9, b.y - f);
        g.quadraticCurveTo(b.x - 4, b.y - 2, b.x, b.y);
        g.quadraticCurveTo(b.x + 4, b.y - 2, b.x + 9, b.y - f);
        g.stroke();
      }
      // fog
      if (desc.kind === 'fog') {
        for (let i = 0; i < 3; i++) {
          const y = 300 + i * 80;
          const fx = Math.sin(t * 0.05 + i) * 60;
          const fg = g.createLinearGradient(0, y - 60, 0, y + 60);
          const fc = mix(H('#e4e9f0'), H('#2a3140'), dark);
          fg.addColorStop(0, rgb(fc, 0));
          fg.addColorStop(0.5, rgb(fc, 0.5));
          fg.addColorStop(1, rgb(fc, 0));
          g.fillStyle = fg;
          g.fillRect(-80 + fx, y - 60, 800, 120);
        }
      }
      // lightning
      if (stormy) {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          flash = 1;
          nextFlash = 5 + Math.random() * 9;
          const x0 = 120 + Math.random() * 400;
          bolt = [[x0, 60]];
          for (let i = 1; i < 7; i++) bolt.push([bolt[i - 1][0] + (Math.random() - 0.5) * 50, 60 + i * 50]);
        }
      }
      if (flash > 0.02) {
        g.fillStyle = `rgba(235,240,255,${0.45 * flash})`;
        g.fillRect(0, 0, 640, 640);
        if (bolt && flash > 0.4) {
          g.strokeStyle = `rgba(255,240,170,${flash})`;
          g.lineWidth = 5;
          g.lineJoin = 'round';
          g.beginPath();
          bolt.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.stroke();
        }
        flash *= Math.exp(-dt * 6);
      }

      // ---------- readout ----------
      if (env.view) return; // just the view (Drip's window in the cozy room)
      const place = (settings.weather.place || '').split(',')[0].trim().slice(0, 18);
      const head = place ? `${place}  ·  ${fmtClock(now, h24)}` : fmtClock(now, h24);
      const hw = textWidth(g, head, 22, 800) + 44;
      pill(g, 320 - hw / 2, 58, hw, 44, { fill: 'rgba(8,16,36,0.42)', stroke: 'rgba(255,255,255,0.22)' });
      text(g, head, 320, 88, { size: 22, weight: 800 });

      if (w) {
        const ink = dark > 0.5 ? 'rgba(5,10,30,0.45)' : 'rgba(10,40,90,0.42)';
        text(g, tempStr(w.temp, units), 336, 252, { size: 168, weight: 800, spacing: -5, shadow: 26, shadowColor: 'rgba(0,20,60,.45)', outline: ink, outlineWidth: 12 });
        const stale = Date.now() - weather.fetchedAt > 3 * 3600 * 1000;
        text(g, desc.text + (stale ? ' · offline' : ''), 320, 298, { size: 32, weight: 800, shadow: 16, shadowColor: 'rgba(0,20,60,.5)', outline: ink, outlineWidth: 7 });
        const hl = [];
        if (w.hi != null) hl.push(`H ${tempStr(w.hi, units)}`);
        if (w.lo != null) hl.push(`L ${tempStr(w.lo, units)}`);
        if (w.feels != null && Math.abs(w.feels - w.temp) >= 3) hl.push(`Feels ${tempStr(w.feels, units)}`);
        text(g, hl.join('   ·   '), 320, 336, { size: 24, weight: 800, shadow: 14, shadowColor: 'rgba(0,20,60,.5)', outline: ink, outlineWidth: 6 });

        // Forecast tiles along the bottom curve, every 3 hours.
        const nowMs = now.getTime();
        const upcoming = w.hours.filter((h) => h.t > nowMs);
        const cols = [0, 3, 6, 9, 12].map((i) => upcoming[i]).filter(Boolean);
        const TW = 78;
        const TH = 124;
        cols.forEach((h, i) => {
          const a = ((90 + (2 - i) * 24) * Math.PI) / 180;
          const cx = 320 + Math.cos(a) * 200;
          const cy = 322 + Math.sin(a) * 200;
          const x = cx - TW / 2;
          const y = cy - TH / 2;
          roundRect(g, x, y, TW, TH, 24);
          g.fillStyle = dark > 0.5 ? 'rgba(10,16,40,0.55)' : 'rgba(10,30,60,0.38)';
          g.fill();
          g.lineWidth = 1.5;
          g.strokeStyle = 'rgba(255,255,255,0.22)';
          g.stroke();
          const d = new Date(h.t);
          const isDay = sunPosition(d, loc.lat, loc.lon).alt > -0.8;
          text(g, fmtHour(d, h24), cx, y + 27, { size: 19, weight: 900, alpha: 0.85 });
          drawIcon(g, describe(h.code).kind, isDay, cx, y + 58, 1.5);
          text(g, tempStr(h.temp, units), cx + 3, y + 101, { size: 26, weight: 900 });
          if (h.pop >= 30) text(g, `${h.pop}%`, cx, y + 119, { size: 14, weight: 900, color: '#9fd6ff' });
        });
      } else {
        const msg =
          weather.status === 'nolocation' ? 'Pick your city in settings' : weather.status === 'error' ? 'Weather is offline' : 'Loading weather…';
        text(g, msg, 320, 250, { size: 30, weight: 800, shadow: 16, shadowColor: 'rgba(0,20,60,.5)', outline: 'rgba(10,40,90,0.42)', outlineWidth: 7 });
      }
    },
  };
}

function drawFlake(g, x, y, r, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(-r, 0);
    g.lineTo(r, 0);
    g.moveTo(r * 0.55, 0);
    g.lineTo(r * 0.8, -r * 0.25);
    g.moveTo(r * 0.55, 0);
    g.lineTo(r * 0.8, r * 0.25);
    g.moveTo(-r * 0.55, 0);
    g.lineTo(-r * 0.8, -r * 0.25);
    g.moveTo(-r * 0.55, 0);
    g.lineTo(-r * 0.8, r * 0.25);
    g.stroke();
  }
  g.restore();
}

function drawTree(g, tr, y, s, land, lit, season, snowy, t) {
  const h = tr.h * s;
  const x = tr.x;
  const sway = Math.sin(t * 1.3 + tr.k * 10) * 0.03;
  g.save();
  g.translate(x, y);
  g.rotate(sway);
  if (tr.pine || season === 'winter' || snowy) {
    const c = rgb(lit('#2f6b55'));
    g.fillStyle = c;
    for (let i = 0; i < 3; i++) {
      const w = h * (0.42 - i * 0.1);
      const top = -h * (0.45 + i * 0.25);
      g.beginPath();
      g.moveTo(0, top - h * 0.28);
      g.lineTo(-w, top + h * 0.22);
      g.lineTo(w, top + h * 0.22);
      g.closePath();
      g.fill();
    }
    g.fillStyle = rgb(lit('#7a5236'));
    g.fillRect(-2.5 * s, -h * 0.22, 5 * s, h * 0.24);
    if (snowy) {
      g.fillStyle = rgb(lit('#ffffff'));
      for (let i = 0; i < 3; i++) {
        const top = -h * (0.45 + i * 0.25) - h * 0.28;
        const w = h * (0.42 - i * 0.1) * 0.45;
        g.beginPath();
        g.moveTo(0, top);
        g.lineTo(-w, top + h * 0.22);
        g.quadraticCurveTo(0, top + h * 0.15, w, top + h * 0.22);
        g.closePath();
        g.fill();
      }
    }
  } else {
    g.fillStyle = rgb(lit('#7a5236'));
    g.fillRect(-3 * s, -h * 0.5, 6 * s, h * 0.52);
    const crowns = land.trees;
    g.fillStyle = rgb(lit(crowns[Math.floor(tr.k * crowns.length)]));
    g.beginPath();
    g.arc(0, -h * 0.68, h * 0.34, 0, TAU);
    g.arc(-h * 0.2, -h * 0.52, h * 0.24, 0, TAU);
    g.arc(h * 0.2, -h * 0.52, h * 0.24, 0, TAU);
    g.fill();
    if (season === 'spring') {
      g.fillStyle = rgb(lit('#ffc2dc'));
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + tr.k * 5;
        g.beginPath();
        g.arc(Math.cos(a) * h * 0.22, -h * 0.62 + Math.sin(a) * h * 0.16, 2.4 * s, 0, TAU);
        g.fill();
      }
    }
  }
  g.restore();
}

function drawCottage(g, x, y, dark, snowy, lit) {
  g.save();
  g.translate(x, y);
  // walls
  g.fillStyle = rgb(lit('#f3d9a8'));
  g.fillRect(-22, -30, 44, 30);
  // roof
  g.fillStyle = rgb(lit('#e0574a'));
  g.beginPath();
  g.moveTo(-28, -28);
  g.lineTo(0, -52);
  g.lineTo(28, -28);
  g.closePath();
  g.fill();
  if (snowy) {
    g.fillStyle = rgb(lit('#ffffff'));
    g.beginPath();
    g.moveTo(-28, -28);
    g.lineTo(0, -52);
    g.lineTo(28, -28);
    g.lineTo(22, -33);
    g.lineTo(0, -46);
    g.lineTo(-22, -33);
    g.closePath();
    g.fill();
  }
  // chimney
  g.fillStyle = rgb(lit('#9a5a44'));
  g.fillRect(11, -50, 8, 14);
  // door
  g.fillStyle = rgb(lit('#8a5a3c'));
  roundRect(g, -16, -18, 10, 18, 3);
  g.fill();
  // window: glows after dark
  const glow = smoothstep(0.25, 0.7, dark);
  if (glow > 0) {
    const gl = g.createRadialGradient(9, -15, 2, 9, -15, 40);
    gl.addColorStop(0, `rgba(255,200,90,${0.5 * glow})`);
    gl.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = gl;
    g.fillRect(-31, -55, 80, 80);
  }
  g.fillStyle = glow > 0 ? `rgb(${255},${(200 * glow + 120 * (1 - glow)) | 0},${(90 * glow + 150 * (1 - glow)) | 0})` : rgb(lit('#9ccbe8'));
  roundRect(g, 2, -22, 14, 12, 2);
  g.fill();
  g.restore();
}
