// The weather peek: a glassy card that slides out beside the notice board. It's a real
// weather app at a glance: now (with what it feels like), Drip's read on what matters,
// the next 12 hours (temperature curve and chance of rain or snow), and the week.
// `open` (0..1) animates it in: it unfolds from the board's weather line.

import { TAU, clamp, roundRect, text, textWidth, tempStr, toUnits } from '../util.js';
import { describe } from '../weather.js';
import { drawIcon } from '../faces/porthole.js';
import { feelWord } from '../weatherwise.js';

const LEVEL = ['#4fe0a6', '#5ab4ff', '#ffb02e', '#ff5d5d'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const ease = (p) => 1 - (1 - p) ** 3;
const kindOf = (code) => describe(code).kind;

function fit(g, s, size, weight, maxW) {
  if (!s || textWidth(g, s, size, weight) <= maxW) return s;
  let t = s;
  while (t.length > 1 && textWidth(g, `${t}…`, size, weight) > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Wrap to lines no wider than maxW. */
function wrap(g, s, size, weight, maxW) {
  const words = s.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (textWidth(g, t, size, weight) > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Draw the peek at (x, y), `w` wide. `env` carries settings and now; `w8` is weather.data;
 * `tells` from weatherTells. Returns its rect.
 */
export function weatherPanel(g, x, y, w, env, w8, tells, open = 1, backdrop = null) {
  if (open < 0.01 || !w8) return null;
  const { settings, now } = env;
  const units = settings.units;
  const u = w / 560;
  const pad = 26 * u;
  const p = ease(clamp(open));
  const top = tells && tells[0];
  const tellLines = top ? wrap(g, top.line, 20 * u, 800, w - pad * 2 - 40 * u).slice(0, 3) : [];
  const tellH = top ? 30 * u + tellLines.length * 26 * u : 0;
  const h = 664 * u + (top ? tellH + 8 * u : 0);

  g.save();
  // unfold: grows from its top-left corner, fades and lifts in
  g.globalAlpha = p;
  g.translate(x, y + (1 - p) * 16 * u);
  g.scale(0.92 + 0.08 * p, 0.92 + 0.08 * p);
  g.translate(-x, -y);

  // ---- the glass card ----
  g.shadowColor = 'rgba(0,10,30,0.35)';
  g.shadowBlur = 30 * u;
  g.shadowOffsetY = 10 * u;
  roundRect(g, x, y, w, h, 26 * u);
  g.fillStyle = 'rgba(6,24,52,0.5)';
  g.fill();
  g.shadowColor = 'transparent';
  // frosted glass: the reef behind, blurred
  if (backdrop) {
    const k = backdrop.scale;
    g.save();
    roundRect(g, x, y, w, h, 26 * u);
    g.clip();
    g.filter = `blur(${Math.round(16 * u)}px)`;
    const m = 30 * u;
    g.drawImage(backdrop.img, (x - m) * k, (y - m) * k, (w + 2 * m) * k, (h + 2 * m) * k, x - m, y - m, w + 2 * m, h + 2 * m);
    g.filter = 'none';
    g.restore();
  }
  roundRect(g, x, y, w, h, 26 * u);
  const card = g.createLinearGradient(0, y, 0, y + h);
  card.addColorStop(0, 'rgba(14,52,92,0.72)');
  card.addColorStop(1, 'rgba(6,24,52,0.84)');
  g.fillStyle = card;
  g.fill();
  g.strokeStyle = 'rgba(210,240,255,0.28)';
  g.lineWidth = 1.5 * u;
  g.stroke();
  // a little sheen across the top
  const sh = g.createLinearGradient(0, y, 0, y + 90 * u);
  sh.addColorStop(0, 'rgba(255,255,255,0.12)');
  sh.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sh;
  roundRect(g, x + 2 * u, y + 2 * u, w - 4 * u, 90 * u, 24 * u);
  g.fill();

  // ---- now ----
  let cy = y + pad;
  const kind = kindOf(w8.code);
  drawIcon(g, kind, w8.isDay, x + pad + 40 * u, cy + 50 * u, 2.6 * u);
  const tx = x + pad + 100 * u;
  text(g, tempStr(w8.temp, units), tx, cy + 78 * u, { size: 76 * u, weight: 900, color: '#f4fbff', align: 'left' });
  const tw = textWidth(g, tempStr(w8.temp, units), 76 * u, 900);
  const rx = tx + tw + 18 * u;
  const rw = x + w - pad - rx;
  text(g, fit(g, describe(w8.code).text, 24 * u, 900, rw), rx, cy + 30 * u, { size: 24 * u, weight: 900, color: '#f4fbff', align: 'left' });
  const feels = w8.feels ?? w8.temp;
  text(g, fit(g, `${feelWord(feels)} · feels ${tempStr(feels, units)}`, 18 * u, 800, rw), rx, cy + 58 * u, { size: 18 * u, weight: 800, color: '#bfe0f2', align: 'left' });
  const dir = COMPASS[Math.round(((w8.windDir || 0) % 360) / 45) % 8];
  const spd = (v) => (units === 'F' ? `${Math.round(v * 0.621)}` : `${Math.round(v)}`);
  const wind = `${dir} ${spd(w8.wind || 0)}${w8.gust > w8.wind + 5 ? `, gusts ${spd(w8.gust)}` : ''} ${units === 'F' ? 'mph' : 'km/h'}`;
  text(g, fit(g, `High ${tempStr(w8.hi, units)}  ·  Low ${tempStr(w8.lo, units)}`, 18 * u, 700, rw), rx, cy + 84 * u, { size: 18 * u, weight: 700, color: '#bfe0f2', align: 'left' });
  text(g, fit(g, `Wind ${wind}`, 18 * u, 700, rw), rx, cy + 108 * u, { size: 18 * u, weight: 700, color: '#bfe0f2', align: 'left' });
  cy += 136 * u;

  // ---- Drip's read: what matters today ----
  if (top) {
    roundRect(g, x + pad, cy, w - pad * 2, tellH - 6 * u, 14 * u);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fill();
    roundRect(g, x + pad, cy, 6 * u, tellH - 6 * u, 3 * u);
    g.fillStyle = LEVEL[top.level] || LEVEL[1];
    g.fill();
    // a tiny Drip face, so it reads as his words
    const fx = x + pad + 26 * u;
    const fy = cy + 22 * u;
    g.fillStyle = '#3cc4fa';
    g.beginPath();
    g.arc(fx, fy + 2 * u, 11 * u, 0, TAU);
    g.moveTo(fx - 9 * u, fy - 4 * u);
    g.quadraticCurveTo(fx, fy - 22 * u, fx + 9 * u, fy - 4 * u);
    g.fill();
    g.fillStyle = '#0b1630';
    for (const ex of [-4, 4]) {
      g.beginPath();
      g.arc(fx + ex * u, fy + 1 * u, 1.8 * u, 0, TAU);
      g.fill();
    }
    tellLines.forEach((l, i) => text(g, l, x + pad + 46 * u, cy + 28 * u + i * 26 * u, { size: 20 * u, weight: 800, color: '#f4fbff', align: 'left' }));
    cy += tellH + 8 * u;
  }

  // ---- the next 12 hours ----
  text(g, 'Next 12 hours', x + pad, cy + 14 * u, { size: 16 * u, weight: 900, color: '#8fc4e2', align: 'left', spacing: 1 });
  cy += 28 * u;
  const hrs = (w8.hours || []).filter((hh) => hh.t + 3600e3 > now.getTime()).slice(0, 13);
  if (hrs.length > 1) {
    const gx = x + pad + 6 * u;
    const gw = w - pad * 2 - 12 * u;
    const gy = cy + 40 * u;
    const gh = 54 * u;
    const temps = hrs.map((hh) => toUnits(hh.temp, units));
    const lo = Math.min(...temps);
    const hi = Math.max(...temps);
    const span = Math.max(4, hi - lo);
    const X = (i) => gx + (i / (hrs.length - 1)) * gw;
    const Y = (v) => gy + gh - ((v - lo) / span) * gh;
    // chance of rain or snow: soft bars along the bottom
    const by = gy + gh + 84 * u;
    hrs.forEach((hh, i) => {
      const pop = clamp((hh.pop || 0) / 100);
      if (pop < 0.05) return;
      const k = kindOf(hh.code);
      const bh = pop * 30 * u;
      roundRect(g, X(i) - 7 * u, by - bh, 14 * u, bh, 4 * u);
      g.fillStyle = k === 'snow' ? 'rgba(235,245,255,0.75)' : k === 'storm' ? 'rgba(255,200,61,0.75)' : 'rgba(90,180,255,0.8)';
      g.fill();
    });
    // the temperature curve, filled softly beneath
    g.beginPath();
    temps.forEach((v, i) => {
      const px = X(i);
      const py = Y(v);
      if (!i) g.moveTo(px, py);
      else {
        const qx = (X(i - 1) + px) / 2;
        g.bezierCurveTo(qx, Y(temps[i - 1]), qx, py, px, py);
      }
    });
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 3 * u;
    g.lineCap = 'round';
    g.stroke();
    g.lineTo(X(hrs.length - 1), gy + gh + 10 * u);
    g.lineTo(X(0), gy + gh + 10 * u);
    g.closePath();
    const fg = g.createLinearGradient(0, gy, 0, gy + gh + 10 * u);
    fg.addColorStop(0, 'rgba(255,210,63,0.28)');
    fg.addColorStop(1, 'rgba(255,210,63,0)');
    g.fillStyle = fg;
    g.fill();
    // every third hour: the time, an icon and the temperature
    for (let i = 0; i < hrs.length; i += 3) {
      const hh = hrs[i];
      const px = X(i);
      g.fillStyle = '#ffd23f';
      g.beginPath();
      g.arc(px, Y(temps[i]), 4 * u, 0, TAU);
      g.fill();
      text(g, tempStr(hh.temp, units), px, Y(temps[i]) - 12 * u, { size: 17 * u, weight: 900, color: '#f4fbff' });
      drawIcon(g, kindOf(hh.code), hh.isDay ?? 1, px, gy + gh + 26 * u, 0.85 * u);
      const d = new Date(hh.t);
      const label = i === 0 ? 'Now' : settings.clock24 ? `${String(d.getHours()).padStart(2, '0')}` : `${d.getHours() % 12 || 12}${d.getHours() < 12 ? 'a' : 'p'}`;
      text(g, label, px, by + 22 * u, { size: 15 * u, weight: 800, color: '#bfe0f2' });
    }
    cy = by + 40 * u;
  }

  // ---- the week ----
  const days = (w8.days || []).filter((d) => d.t + 86400e3 > now.getTime()).slice(0, 6);
  if (days.length) {
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 1.5 * u;
    g.beginPath();
    g.moveTo(x + pad, cy);
    g.lineTo(x + w - pad, cy);
    g.stroke();
    cy += 12 * u;
    const lo = Math.min(...days.map((d) => d.lo));
    const hi = Math.max(...days.map((d) => d.hi));
    const span = Math.max(1, hi - lo);
    const barX = x + pad + 250 * u;
    const barW = w - pad * 2 - 250 * u - 64 * u;
    const rowH = 36 * u;
    days.forEach((d, i) => {
      const ry = cy + i * rowH + rowH * 0.62;
      const name = i === 0 ? 'Today' : DAYS[new Date(d.t).getDay()];
      text(g, name, x + pad, ry, { size: 18 * u, weight: 900, color: '#f4fbff', align: 'left' });
      drawIcon(g, kindOf(d.code), 1, x + pad + 92 * u, ry - 6 * u, 0.8 * u);
      if (d.pop >= 30) text(g, `${Math.round(d.pop / 10) * 10}%`, x + pad + 142 * u, ry, { size: 15 * u, weight: 800, color: kindOf(d.code) === 'snow' ? '#e8f4ff' : '#5ab4ff' });
      text(g, tempStr(d.lo, units), barX - 12 * u, ry, { size: 17 * u, weight: 800, color: '#8fc4e2', align: 'right' });
      // the day's range on the week's scale, cold blue to warm gold
      roundRect(g, barX, ry - 9 * u, barW, 8 * u, 4 * u);
      g.fillStyle = 'rgba(255,255,255,0.1)';
      g.fill();
      const a = barX + ((d.lo - lo) / span) * barW;
      const b = barX + ((d.hi - lo) / span) * barW;
      const bg = g.createLinearGradient(barX, 0, barX + barW, 0);
      bg.addColorStop(0, '#5ab4ff');
      bg.addColorStop(0.5, '#7fe3c9');
      bg.addColorStop(1, '#ffc83d');
      roundRect(g, a, ry - 9 * u, Math.max(8 * u, b - a), 8 * u, 4 * u);
      g.fillStyle = bg;
      g.fill();
      text(g, tempStr(d.hi, units), barX + barW + 12 * u, ry, { size: 17 * u, weight: 900, color: '#f4fbff', align: 'left' });
    });
    cy += days.length * rowH + 8 * u;
  }
  const place = settings.weather.place ? settings.weather.place.split(',')[0] : '';
  if (place) text(g, place, x + w - pad, y + pad + 4 * u, { size: 15 * u, weight: 800, color: '#8fc4e2', align: 'right' });
  g.restore();
  return { x, y, w, h: cy - y + 10 * u };
}
