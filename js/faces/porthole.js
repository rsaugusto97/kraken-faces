// Weather porthole: the round screen becomes a ship's window onto the real sky.
// Sun and moon sit where they actually are, the sky colour follows the sun's height,
// and clouds, rain, snow, fog and lightning come from the live forecast.

import { TAU, clamp, ease, fmtClock, fmtHour, hex, mix, rgb, rng, smoothstep, tempStr, text } from '../util.js';
import { guessLocation, moonPhase, moonPosition, sunPosition } from '../astro.js';
import { describe, weather } from '../weather.js';

const H = hex;
// [sun altitude, sky top, sky at horizon] for a clear sky.
const SKY = [
  [-18, H('#02040b'), H('#090f2a')],
  [-12, H('#050a22'), H('#1a1f4c')],
  [-6, H('#131a46'), H('#6e4676')],
  [-2, H('#232e66'), H('#c86c78')],
  [1, H('#37508e'), H('#ff965a')],
  [6, H('#4777bd'), H('#ffc488')],
  [15, H('#3a82d4'), H('#a8d4ff')],
  [45, H('#2774d6'), H('#9ccfff')],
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

const HORIZON = 432;

/** Horizontal screen position for an azimuth, looking toward the equator. */
function azToX(az, lat) {
  const rel = lat >= 0 ? az - 180 : az > 180 ? az - 360 : az;
  return 320 + (rel / 100) * 250;
}
const altToY = (alt) => Math.max(92, HORIZON - (alt / 62) * 330);

function makeHills(R) {
  const layer = (base, amp, seedShift) => {
    const ph = [R() * TAU, R() * TAU, R() * TAU];
    const pts = [];
    for (let x = -10; x <= 650; x += 10) {
      const y =
        base +
        Math.sin(x / 140 + ph[0] + seedShift) * amp +
        Math.sin(x / 61 + ph[1]) * amp * 0.35 +
        Math.sin(x / 23 + ph[2]) * amp * 0.08;
      pts.push([x, y]);
    }
    return pts;
  };
  const far = layer(HORIZON + 6, 16, 0);
  const near = layer(HORIZON + 40, 22, 2);
  // A few pine trees on the near ridge.
  const trees = [];
  for (let i = 0; i < 9; i++) {
    const x = 60 + R() * 520;
    const idx = Math.round((x + 10) / 10);
    trees.push({ x, y: near[idx][1] + 4, h: 18 + R() * 22 });
  }
  return { far, near, trees };
}

function makeCloud(R) {
  const puffs = [];
  const n = 5 + Math.floor(R() * 4);
  const w = 120 + R() * 120;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    puffs.push({ dx: (t - 0.5) * w, dy: -Math.sin(t * Math.PI) * (18 + R() * 22) + R() * 8, r: 30 + R() * 30 });
  }
  return { x: R() * 900 - 130, y: 100 + R() * 250, puffs, speed: 0.6 + R() * 0.8, depth: R() };
}

function fillPath(g, pts, color) {
  g.beginPath();
  g.moveTo(pts[0][0], 700);
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(pts[pts.length - 1][0], 700);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function drawMoon(g, x, y, r, phase, mirror, alpha) {
  g.save();
  g.translate(x, y);
  if (mirror) g.scale(-1, 1);
  g.globalAlpha = alpha;
  const glow = g.createRadialGradient(0, 0, r, 0, 0, r * 3.2);
  glow.addColorStop(0, 'rgba(220,230,255,0.25)');
  glow.addColorStop(1, 'rgba(220,230,255,0)');
  g.fillStyle = glow;
  g.beginPath();
  g.arc(0, 0, r * 3.2, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(30,36,60,0.55)';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  // Lit part: waxing is lit on the right (northern hemisphere view).
  const waxing = phase < 0.5;
  if (!waxing) g.scale(-1, 1);
  const k = Math.cos(phase * TAU); // 1 new, -1 full
  g.fillStyle = '#f4f1e4';
  g.beginPath();
  g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  g.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
  g.fill();
  g.restore();
}

/** Small forecast icon centred on (x, y). */
export function drawIcon(g, kind, isDay, x, y, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const cloud = (cx, cy, c = 'rgba(240,244,250,0.95)') => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(cx - 7, cy + 2, 7, 0, TAU);
    g.arc(cx + 1, cy - 3, 9, 0, TAU);
    g.arc(cx + 9, cy + 2, 7, 0, TAU);
    g.rect(cx - 7, cy + 2, 16, 7);
    g.fill();
  };
  const sun = (cx, cy, r) => {
    g.fillStyle = '#ffd25a';
    g.strokeStyle = '#ffd25a';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3));
      g.lineTo(cx + Math.cos(a) * (r + 6), cy + Math.sin(a) * (r + 6));
      g.stroke();
    }
  };
  const moon = (cx, cy, r) => {
    g.fillStyle = '#e9e6ff';
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(cx + r * 0.55, cy - r * 0.35, r * 0.85, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  };
  if (kind === 'clear') isDay ? sun(0, 0, 7) : moon(0, 0, 9);
  else if (kind === 'partly') {
    isDay ? sun(-5, -5, 6) : moon(-5, -6, 7);
    cloud(3, 3);
  } else if (kind === 'fog') {
    g.strokeStyle = 'rgba(230,236,245,0.9)';
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-11 + (i % 2) * 3, -6 + i * 6);
      g.lineTo(11 - ((i + 1) % 2) * 3, -6 + i * 6);
      g.stroke();
    }
  } else {
    cloud(0, -3, kind === 'storm' ? 'rgba(170,176,190,0.95)' : undefined);
    if (kind === 'rain') {
      g.strokeStyle = '#7cc4ff';
      g.lineWidth = 2;
      g.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(i * 6, 9);
        g.lineTo(i * 6 - 2, 15);
        g.stroke();
      }
    } else if (kind === 'snow') {
      g.fillStyle = '#fff';
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.arc(i * 6, 12 + (i % 2) * 2, 1.8, 0, TAU);
        g.fill();
      }
    } else if (kind === 'storm') {
      g.fillStyle = '#ffd84a';
      g.beginPath();
      g.moveTo(1, 6);
      g.lineTo(-4, 13);
      g.lineTo(0, 13);
      g.lineTo(-2, 19);
      g.lineTo(5, 11);
      g.lineTo(1, 11);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}

export default function createPorthole() {
  const R = rng(42);
  const stars = Array.from({ length: 120 }, () => ({
    x: R() * 640, y: 40 + R() * (HORIZON - 40), r: 0.5 + R() * 1.3, tw: R() * TAU, sp: 0.6 + R() * 2,
  }));
  const hills = makeHills(R);
  const clouds = Array.from({ length: 12 }, () => makeCloud(R));
  const drops = Array.from({ length: 200 }, () => ({ x: R() * 700 - 30, y: R() * 640, l: 12 + R() * 12, s: 0.8 + R() * 0.5, ph: R() * TAU }));
  let flash = 0;
  let nextFlash = 2 + R() * 6;
  let cloudAmt = null;
  let precipAmt = null;
  let seen = false;

  return {
    render(g, env) {
      const { settings, now, dt, t } = env;
      const units = settings.units;
      const loc =
        settings.weather.lat != null ? { lat: settings.weather.lat, lon: settings.weather.lon } : guessLocation();
      const w = weather.data;
      const desc = w ? describe(w.code) : { text: '', kind: 'partly', intensity: 0 };
      const sun = sunPosition(now, loc.lat, loc.lon);
      const moon = moonPosition(now, loc.lat, loc.lon);
      const { phase } = moonPhase(now);

      const coverT = w ? clamp(w.cover / 100) : 0.3;
      const precipT = w ? desc.intensity : 0;
      // Jump straight to the first reading; ease between later ones.
      if (cloudAmt == null || (w && !seen)) {
        cloudAmt = coverT;
        precipAmt = precipT;
        if (w) seen = true;
      }
      cloudAmt += (coverT - cloudAmt) * ease(dt, 0.5);
      precipAmt += (precipT - precipAmt) * ease(dt, 0.5);
      const dark = smoothstep(4, -10, sun.alt);
      const stormy = desc.kind === 'storm' ? 1 : 0;
      const grey = clamp(cloudAmt * 0.5 + precipAmt * 0.25 + stormy * 0.25 + (desc.kind === 'fog' ? 0.45 : 0), 0, 0.88);

      // --- sky ---
      let [top, bottom] = skyAt(sun.alt);
      const greyTop = mix(H('#6f7a88'), H('#0b0e14'), dark);
      const greyBot = mix(H('#b4bcc7'), H('#171b23'), dark);
      top = mix(top, greyTop, grey);
      bottom = mix(bottom, greyBot, grey * 0.85);
      const sky = g.createLinearGradient(0, 0, 0, HORIZON + 30);
      sky.addColorStop(0, rgb(top));
      sky.addColorStop(1, rgb(bottom));
      g.fillStyle = sky;
      g.fillRect(0, 0, 640, 640);

      // --- stars ---
      const starA = dark * (1 - cloudAmt * 0.85);
      if (starA > 0.02) {
        g.fillStyle = '#fff';
        for (const s of stars) {
          g.globalAlpha = starA * (0.55 + 0.45 * Math.sin(t * s.sp + s.tw));
          g.fillRect(s.x, s.y, s.r, s.r);
        }
        g.globalAlpha = 1;
      }

      // --- moon ---
      if (moon.alt > -4) {
        const mx = azToX(moon.az, loc.lat);
        const my = altToY(moon.alt);
        const a = (0.35 + 0.65 * dark) * (1 - cloudAmt * 0.6);
        if (mx > -40 && mx < 680) drawMoon(g, mx, my, 20, phase, loc.lat < 0, a);
      }

      // --- sun ---
      if (sun.alt > -4) {
        const sx = azToX(sun.az, loc.lat);
        const sy = altToY(sun.alt);
        const low = smoothstep(18, 0, sun.alt);
        const col = mix(H('#fff6d8'), H('#ff9d55'), low);
        const vis = 1 - cloudAmt * 0.75;
        const glow = g.createRadialGradient(sx, sy, 10, sx, sy, 150 + low * 80);
        glow.addColorStop(0, rgb(col, 0.55 * vis));
        glow.addColorStop(1, rgb(col, 0));
        g.fillStyle = glow;
        g.fillRect(0, 0, 640, 640);
        g.fillStyle = rgb(mix(col, [255, 255, 255], 0.4), 0.95 * vis + 0.05);
        g.beginPath();
        g.arc(sx, sy, 24, 0, TAU);
        g.fill();
      }

      // --- clouds ---
      const nClouds = Math.floor(cloudAmt * 10 + 0.4) + (precipAmt > 0.05 ? 2 : 0);
      const sunset = smoothstep(14, 0, sun.alt) * (1 - dark);
      let cloudC = mix(H('#fbfcff'), H('#3a4258'), dark);
      cloudC = mix(cloudC, H('#ffb08a'), sunset * 0.45);
      cloudC = mix(cloudC, mix(H('#8a909c'), H('#1c2029'), dark), clamp(precipAmt * 0.7 + stormy * 0.3));
      const wind = w ? w.wind : 8;
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.x += dt * c.speed * (4 + wind * 0.5);
        if (c.x > 790) c.x -= 940;
        if (i >= nClouds) continue;
        const a = 0.75 + c.depth * 0.2;
        for (const p of c.puffs) {
          const px = c.x + p.dx;
          const py = c.y + p.dy;
          const gr = g.createRadialGradient(px, py, 0, px, py, p.r);
          gr.addColorStop(0, rgb(cloudC, a));
          gr.addColorStop(0.6, rgb(cloudC, a * 0.75));
          gr.addColorStop(1, rgb(cloudC, 0));
          g.fillStyle = gr;
          g.fillRect(px - p.r, py - p.r, p.r * 2, p.r * 2);
        }
      }

      // --- hills ---
      const snowy = desc.kind === 'snow' ? 1 : 0;
      let farC = mix(bottom, H('#0a0e18'), 0.55 + dark * 0.3);
      let nearC = mix(bottom, H('#05080f'), 0.78 + dark * 0.15);
      farC = mix(farC, H('#dfe6f2'), snowy * 0.45 * (1 - dark * 0.7));
      nearC = mix(nearC, H('#c9d2e0'), snowy * 0.35 * (1 - dark * 0.7));
      fillPath(g, hills.far, rgb(farC));
      fillPath(g, hills.near, rgb(nearC));
      g.fillStyle = rgb(mix(nearC, H('#000000'), 0.25));
      for (const tr of hills.trees) {
        g.beginPath();
        g.moveTo(tr.x, tr.y - tr.h);
        g.lineTo(tr.x - tr.h * 0.32, tr.y);
        g.lineTo(tr.x + tr.h * 0.32, tr.y);
        g.closePath();
        g.fill();
      }

      // --- fog ---
      if (desc.kind === 'fog') {
        for (let i = 0; i < 3; i++) {
          const y = 300 + i * 70;
          const fx = Math.sin(t * 0.05 + i) * 60;
          const fg = g.createLinearGradient(0, y - 60, 0, y + 60);
          const fc = mix(H('#d6dbe3'), H('#2a2f3a'), dark);
          fg.addColorStop(0, rgb(fc, 0));
          fg.addColorStop(0.5, rgb(fc, 0.45));
          fg.addColorStop(1, rgb(fc, 0));
          g.fillStyle = fg;
          g.fillRect(-80 + fx, y - 60, 800, 120);
        }
      }

      // --- rain / snow ---
      const nDrops = Math.round(precipAmt * drops.length);
      if (nDrops > 0 && (desc.kind === 'rain' || desc.kind === 'storm')) {
        const slant = clamp(wind / 40, 0, 0.5);
        g.strokeStyle = dark > 0.5 ? 'rgba(170,190,220,0.35)' : 'rgba(225,235,250,0.5)';
        g.lineWidth = 1.5;
        g.beginPath();
        for (let i = 0; i < nDrops; i++) {
          const d = drops[i];
          d.y += dt * 620 * d.s;
          d.x += dt * 620 * d.s * slant;
          if (d.y > 660) {
            d.y -= 700;
            d.x = Math.random() * 700 - 60;
          }
          g.moveTo(d.x, d.y);
          g.lineTo(d.x + d.l * slant, d.y + d.l);
        }
        g.stroke();
      } else if (nDrops > 0 && desc.kind === 'snow') {
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.beginPath();
        for (let i = 0; i < nDrops; i++) {
          const d = drops[i];
          d.y += dt * 45 * d.s;
          d.ph += dt;
          if (d.y > 650) {
            d.y -= 680;
            d.x = Math.random() * 660 - 10;
          }
          const x = d.x + Math.sin(d.ph * 1.3) * 10;
          const r = 1.2 + (d.l - 12) / 9;
          g.moveTo(x + r, d.y);
          g.arc(x, d.y, r, 0, TAU);
        }
        g.fill();
      }

      // --- lightning ---
      if (stormy) {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          flash = 1;
          nextFlash = 4 + Math.random() * 9;
        }
      }
      if (flash > 0.01) {
        const f = flash * (0.6 + 0.4 * Math.sin(flash * 40));
        g.fillStyle = `rgba(235,240,255,${0.55 * f})`;
        g.fillRect(0, 0, 640, 640);
        flash *= Math.exp(-dt * 7);
      }

      // --- text ---
      const h24 = settings.clock24;
      const place = (settings.weather.place || '').split(',')[0].trim();
      if (place) text(g, place.toUpperCase().slice(0, 22), 320, 118, { size: 15, weight: 600, alpha: 0.75, shadow: 8, spacing: 3 });
      if (w) {
        text(g, fmtClock(now, h24), 320, 156, { size: 28, weight: 500, alpha: 0.9, shadow: 10 });
        text(g, tempStr(w.temp, units), 334, 266, { size: 112, weight: 200, shadow: 22, spacing: -3 });
        const stale = Date.now() - weather.fetchedAt > 3 * 3600 * 1000;
        text(g, desc.text + (stale ? ' · offline' : ''), 320, 308, { size: 26, weight: 500, shadow: 12 });
        const hl = [];
        if (w.hi != null) hl.push(`H ${tempStr(w.hi, units)}`);
        if (w.lo != null) hl.push(`L ${tempStr(w.lo, units)}`);
        if (w.feels != null && Math.abs(w.feels - w.temp) >= 2) hl.push(`feels ${tempStr(w.feels, units)}`);
        text(g, hl.join('   '), 320, 340, { size: 20, weight: 500, alpha: 0.85, shadow: 10 });

        // Forecast: every 3 hours from the next full hour.
        const nowMs = now.getTime();
        const upcoming = w.hours.filter((h) => h.t > nowMs);
        const cols = [0, 3, 6, 9, 12].map((i) => upcoming[i]).filter(Boolean);
        const gap = 76;
        const x0 = 320 - ((cols.length - 1) * gap) / 2;
        cols.forEach((h, i) => {
          const x = x0 + i * gap;
          const d = new Date(h.t);
          const isDay = sunPosition(d, loc.lat, loc.lon).alt > -0.8;
          text(g, fmtHour(d, h24), x, 470, { size: 16, weight: 600, alpha: 0.7, shadow: 6 });
          drawIcon(g, describe(h.code).kind, isDay, x, 498, 1.1);
          text(g, tempStr(h.temp, units), x + 3, 538, { size: 21, weight: 600, shadow: 8 });
          if (h.pop >= 20) text(g, `${h.pop}%`, x, 560, { size: 14, weight: 600, color: '#8fd0ff', shadow: 6 });
        });
      } else {
        const msg =
          weather.status === 'nolocation'
            ? 'Pick your city in settings'
            : weather.status === 'error'
              ? 'Weather offline'
              : 'Loading weather…';
        text(g, fmtClock(now, h24), 320, 280, { size: 96, weight: 200, shadow: 20 });
        text(g, msg, 320, 330, { size: 22, weight: 500, alpha: 0.85, shadow: 10 });
      }

      drawFrame(g);
    },
  };
}

function drawFrame(g) {
  // Inner shadow, then a brushed-metal ring with rivets.
  const sh = g.createRadialGradient(320, 320, 262, 320, 320, 300);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = sh;
  g.fillRect(0, 0, 640, 640);

  g.save();
  g.beginPath();
  g.rect(0, 0, 640, 640);
  g.arc(320, 320, 298, 0, TAU, true);
  const metal = g.createLinearGradient(60, 40, 580, 600);
  metal.addColorStop(0, '#d9dde4');
  metal.addColorStop(0.35, '#7d838e');
  metal.addColorStop(0.55, '#c3c8d0');
  metal.addColorStop(1, '#4a505b');
  g.fillStyle = metal;
  g.fill('evenodd');
  g.restore();

  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(320, 320, 298, 0, TAU);
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + TAU / 24;
    const x = 320 + Math.cos(a) * 309;
    const y = 320 + Math.sin(a) * 309;
    const rv = g.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 5);
    rv.addColorStop(0, '#f4f6f9');
    rv.addColorStop(1, '#5a606b');
    g.fillStyle = rv;
    g.beginPath();
    g.arc(x, y, 4.5, 0, TAU);
    g.fill();
  }
}
