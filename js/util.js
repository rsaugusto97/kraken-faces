// Small shared helpers: math, colour, text and time formatting.

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (a === b ? 0 : clamp((v - a) / (b - a)));
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent easing factor for exponential smoothing. */
export const ease = (dt, rate) => 1 - Math.exp(-dt * rate);

export function hex(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/** Sample a colour ramp: stops = [[pos, [r,g,b]], ...] sorted by pos. */
export function ramp(stops, t) {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [p0, c0] = stops[i - 1];
      const [p1, c1] = stops[i];
      return mix(c0, c1, (t - p0) / (p1 - p0));
    }
  }
  return stops[stops.length - 1][1];
}

/** Deterministic PRNG so scenery looks the same on every load. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Nunito (bundled in /fonts, loaded in main.js): rounded, friendly and very legible on the LCD.
export const FONT = '"Nunito","Segoe UI","Inter",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif';

/** Draw one line of text. Options: size, weight, color, align, base, shadow, alpha, spacing. */
export function text(g, str, x, y, o = {}) {
  const {
    size = 24, weight = 400, color = '#fff', align = 'center', base = 'alphabetic',
    shadow = 0, alpha = 1, spacing = 0,
  } = o;
  g.save();
  g.globalAlpha *= alpha;
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = base;
  if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
  if (shadow) {
    g.shadowColor = o.shadowColor || 'rgba(0,0,0,.45)';
    g.shadowBlur = shadow;
    g.shadowOffsetY = shadow / 4;
  }
  if (o.outline) {
    // soft "sticker" outline so white text reads over bright clouds and snow
    g.lineJoin = 'round';
    g.lineWidth = o.outlineWidth || Math.max(4, size * 0.09);
    g.strokeStyle = o.outline;
    g.strokeText(str, x, y);
    g.shadowColor = 'transparent';
  }
  g.fillStyle = color;
  g.fillText(str, x, y);
  g.restore();
}

export function textWidth(g, str, size, weight = 400) {
  g.save();
  g.font = `${weight} ${size}px ${FONT}`;
  const w = g.measureText(str).width;
  g.restore();
  return w;
}

/** Rounded rectangle path. Pass begin=false to add it to the current path. */
export function roundRect(g, x, y, w, h, r, begin = true) {
  r = Math.min(r, w / 2, h / 2);
  if (begin) g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---- temperature & time formatting ----

export const toUnits = (c, units) => (units === 'F' ? (c * 9) / 5 + 32 : c);
export const tempStr = (c, units) => (c == null || Number.isNaN(c) ? '--' : `${Math.round(toUnits(c, units))}°`);
export const pctStr = (v) => (v == null ? '--' : `${Math.round(v * 100)}%`);

/** Minutes since midnight -> "14:30" or "2:30 PM". */
export function fmtMins(mins, h24) {
  mins = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, '0');
  if (h24) return `${String(h).padStart(2, '0')}:${m}`;
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}
export const minsOf = (d) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
export const fmtClock = (d, h24) => fmtMins(d.getHours() * 60 + d.getMinutes(), h24);

/** Short hour label for forecasts: "15" or "3p". */
export function fmtHour(d, h24) {
  const h = d.getHours();
  if (h24) return String(h).padStart(2, '0');
  return `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
}

/** Remaining minutes -> "47 min", "1h 12m", "<1 min". */
export function fmtDuration(mins) {
  if (mins < 1) return '<1 min';
  const total = Math.ceil(mins);
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
