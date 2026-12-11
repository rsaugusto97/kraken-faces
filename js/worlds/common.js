// Shared bits for Drip's worlds: the light outside, a window onto the real weather,
// the notice board, speech bubbles and small props.

import { TAU, FONT, clamp, roundRect, smoothstep, text, textWidth } from '../util.js';
import { guessLocation, sunPosition } from '../astro.js';
import { describe, weather } from '../weather.js';
import createPorthole from '../faces/porthole.js';

/** How dark it is outside (0 day … 1 night) and what the sky is doing. */
export function outside(env) {
  const { settings, now } = env;
  const loc = settings.weather.lat != null ? { lat: settings.weather.lat, lon: settings.weather.lon } : guessLocation();
  const sun = sunPosition(now, loc.lat, loc.lon);
  const w = weather.data;
  const d = w ? describe(w.code) : { kind: 'partly', intensity: 0, text: '' };
  if (settings._demo === 'snow') Object.assign(d, { kind: 'snow', intensity: 0.7, text: 'Snow' });
  const dark = smoothstep(4, -10, sun.alt);
  const dusk = smoothstep(14, 0, sun.alt) * (1 - smoothstep(-2, -8, sun.alt));
  return { sun, loc, w, kind: d.kind, intensity: d.intensity || 0, text: d.text, dark, dusk, cover: w ? clamp(w.cover / 100) : 0.3 };
}

/** The real sky (the Weather face without its numbers), drawn into any rectangle. */
export function createView() {
  const face = createPorthole();
  const c = document.createElement('canvas');
  c.width = c.height = 640;
  const vg = c.getContext('2d', { alpha: false });
  let lastT = -1;
  return {
    /** Render into the rect, cropping the 640² scene to fit. `focus` = scene y to centre on. */
    draw(g, env, x, y, w, h, focus = 330) {
      if (env.t !== lastT) {
        lastT = env.t;
        vg.setTransform(1, 0, 0, 1, 0, 0);
        face.render(vg, { ...env, view: true });
      }
      const aspect = w / h;
      let sw = 640;
      let sh = 640 / aspect;
      if (sh > 640) {
        sh = 640;
        sw = 640 * aspect;
      }
      const sx = (640 - sw) / 2;
      const sy = clamp(focus - sh / 2, 0, 640 - sh);
      g.drawImage(c, sx, sy, sw, sh, x, y, w, h);
    },
  };
}

// ---- small drawings ----

export function waterDrop(g, x, y, s, fill) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.beginPath();
  g.moveTo(0, -12);
  g.bezierCurveTo(5, -5, 9, -1, 9, 4);
  g.arc(0, 4, 9, 0, Math.PI, false);
  g.bezierCurveTo(-9, -1, -5, -5, 0, -12);
  g.fillStyle = fill;
  g.fill();
  g.restore();
}

export function heartShape(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.6, y - s * 1.2, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  g.fill();
}

export function flameShape(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y - s * 1.5);
  g.bezierCurveTo(x + s * 1.1, y - s * 0.4, x + s, y + s, x, y + s);
  g.bezierCurveTo(x - s, y + s, x - s * 1.1, y - s * 0.4, x, y - s * 1.5);
  g.fill();
}

export function wateringCan(g, x, y, s, tilt, t) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(tilt);
  g.fillStyle = '#5fb3a1';
  roundRect(g, -26, -22, 52, 40, 10);
  g.fill();
  g.strokeStyle = '#3f8a7a';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(0, -22, 16, Math.PI, 0);
  g.stroke();
  g.beginPath();
  g.moveTo(24, 6);
  g.lineTo(58, -20);
  g.stroke();
  g.fillStyle = '#3f8a7a';
  g.beginPath();
  g.ellipse(60, -22, 8, 5, -0.6, 0, TAU);
  g.fill();
  if (tilt > 0.3) {
    g.fillStyle = 'rgba(140,210,255,0.9)';
    for (let i = 0; i < 5; i++) {
      const p = (t * 1.6 + i / 5) % 1;
      g.beginPath();
      g.arc(64 + p * 12 + i * 2, -16 + p * 70, 3.5, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

export function book(g, x, y, s, t) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(Math.sin(t * 0.8) * 0.04);
  g.fillStyle = '#c0504d';
  roundRect(g, -46, -30, 92, 58, 6);
  g.fill();
  g.fillStyle = '#fff8ea';
  roundRect(g, -42, -34, 40, 58, 4);
  g.fill();
  roundRect(g, 2, -34, 40, 58, 4);
  g.fill();
  g.strokeStyle = 'rgba(60,60,80,0.35)';
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(-36, -22 + i * 11);
    g.lineTo(-8, -22 + i * 11);
    g.moveTo(8, -22 + i * 11);
    g.lineTo(36, -22 + i * 11);
    g.stroke();
  }
  g.restore();
}

// ---- speech ----

function wrap(g, str, maxW, size) {
  g.font = `800 ${size}px ${FONT}`;
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const tryLine = cur ? `${cur} ${w}` : w;
    if (g.measureText(tryLine).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = tryLine;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** A speech bubble sized for the desktop, above (x, headY). */
export function speechBubble(g, msg, x, headY, alpha, u, W) {
  if (!msg || alpha < 0.02) return;
  const size = Math.round(26 * u);
  const lines = wrap(g, msg, 420 * u, size);
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 48 * u;
  const h = lines.length * size * 1.25 + 30 * u;
  const cx = clamp(x, w / 2 + 20 * u, W - w / 2 - 20 * u);
  const bottom = headY - 18 * u;
  const y = bottom - h;
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = 'rgba(255,255,255,0.97)';
  g.shadowColor = 'rgba(0,10,30,0.3)';
  g.shadowBlur = 20 * u;
  roundRect(g, cx - w / 2, y, w, h, 24 * u);
  g.fill();
  const tail = clamp(x, cx - w / 2 + 30 * u, cx + w / 2 - 30 * u);
  g.beginPath();
  g.moveTo(tail - 12 * u, bottom - 1);
  g.lineTo(tail, bottom + 18 * u);
  g.lineTo(tail + 12 * u, bottom - 1);
  g.fill();
  g.shadowBlur = 0;
  lines.forEach((l, i) => text(g, l, cx, y + 15 * u + size * (i + 0.95) * 1.25 - size * 0.25, { size, weight: 800, color: '#0b1630' }));
  g.restore();
}

// ---- the notice board ----

/** Shorten with an ellipsis to fit maxW. */
function fit(g, str, size, weight, maxW) {
  if (!str || textWidth(g, str, size, weight) <= maxW) return str;
  let s = str;
  while (s.length > 1 && textWidth(g, `${s}…`, size, weight) > maxW) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/**
 * Water glasses, streak, wellbeing, the weather now and next, and what's coming up.
 * `style`: { bg, frame, ink, sub } so each world can dress it.
 */
export function noticeBoard(g, x, y, w, env, info, style) {
  const u = w / 360;
  const { care } = env;
  const pad = 22 * u;
  const h = 300 * u + (info.next ? 34 * u : 0);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.3)';
  g.shadowBlur = 18 * u;
  g.shadowOffsetY = 6 * u;
  roundRect(g, x, y, w, h, 18 * u);
  g.fillStyle = style.frame;
  g.fill();
  g.shadowColor = 'transparent';
  roundRect(g, x + 10 * u, y + 10 * u, w - 20 * u, h - 20 * u, 12 * u);
  g.fillStyle = style.bg;
  g.fill();
  // pins
  g.fillStyle = '#e25b5b';
  for (const px of [x + 30 * u, x + w - 30 * u]) {
    g.beginPath();
    g.arc(px, y + 24 * u, 6 * u, 0, TAU);
    g.fill();
  }
  let cy = y + 62 * u;
  // water glasses
  const goal = care.goal || 8;
  const had = Math.min(goal, care.glasses || 0);
  text(g, 'Water', x + pad, cy, { size: 20 * u, weight: 900, color: style.ink, align: 'left' });
  const gx0 = x + pad + 86 * u;
  const gap = (w - pad * 2 - 86 * u) / goal;
  for (let i = 0; i < goal; i++) waterDrop(g, gx0 + gap * (i + 0.5), cy - 7 * u, 1.05 * u, i < had ? '#3cc4fa' : style.empty);
  cy += 48 * u;
  // streak + wellbeing
  g.fillStyle = care.streak > 0 ? '#ff8a3c' : style.empty;
  flameShape(g, x + pad + 10 * u, cy - 8 * u, 11 * u);
  text(g, `${care.streak || 0} day${care.streak === 1 ? '' : 's'}`, x + pad + 30 * u, cy, { size: 20 * u, weight: 900, color: style.ink, align: 'left' });
  const hx = x + w / 2 + 14 * u;
  g.fillStyle = info.heart;
  heartShape(g, hx, cy - 8 * u, 11 * u);
  const bw = x + w - pad - (hx + 22 * u);
  roundRect(g, hx + 22 * u, cy - 15 * u, bw, 14 * u, 7 * u);
  g.fillStyle = style.empty;
  g.fill();
  roundRect(g, hx + 22 * u, cy - 15 * u, Math.max(14 * u, bw * (care.mood ?? 1)), 14 * u, 7 * u);
  g.fillStyle = info.heart;
  g.fill();
  cy += 44 * u;
  g.strokeStyle = style.rule;
  g.lineWidth = 2 * u;
  g.beginPath();
  g.moveTo(x + pad, cy - 22 * u);
  g.lineTo(x + w - pad, cy - 22 * u);
  g.stroke();
  // weather
  const maxW = w - pad * 2;
  text(g, fit(g, info.weatherNow || 'Weather: pick your city', 22 * u, 900, maxW), x + pad, cy + 4 * u, { size: 22 * u, weight: 900, color: style.ink, align: 'left' });
  if (info.weatherNext) text(g, fit(g, info.weatherNext, 19 * u, 700, maxW), x + pad, cy + 36 * u, { size: 19 * u, weight: 700, color: style.sub, align: 'left' });
  cy += 78 * u;
  if (info.today) text(g, fit(g, info.today, 19 * u, 800, maxW), x + pad, cy, { size: 19 * u, weight: 800, color: style.ink, align: 'left' });
  if (info.next) text(g, fit(g, info.next, 18 * u, 700, maxW), x + pad, cy + 32 * u, { size: 18 * u, weight: 700, color: style.sub, align: 'left' });
  g.restore();
  return { x, y, w, h };
}
