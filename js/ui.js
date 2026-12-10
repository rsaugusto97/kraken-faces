// Shared drawing pieces for readable stats: temperature colours, pills and stat chips.

import { FONT, hex, ramp, roundRect, tempStr, pctStr } from './util.js';

const HEAT = [
  [30, hex('#67e8f9')],
  [48, hex('#5eead4')],
  [60, hex('#a3e635')],
  [70, hex('#facc15')],
  [80, hex('#fb923c')],
  [92, hex('#f87171')],
].map(([t, c]) => [t, c]);

/** Colour for a temperature in °C: cyan when cool, through green and yellow, to red when hot. */
export function heatColor(c) {
  if (c == null) return [160, 170, 190];
  return ramp(HEAT, c);
}
export const heatCss = (c) => {
  const [r, g, b] = heatColor(c);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
};

/** Rounded pill. */
export function pill(g, x, y, w, h, { fill = 'rgba(8,12,24,0.5)', stroke = 'rgba(255,255,255,0.14)' } = {}) {
  roundRect(g, x, y, w, h, h / 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.lineWidth = 1.5;
    g.strokeStyle = stroke;
    g.stroke();
  }
}

/**
 * A row of stat chips centred on (cx, cy): [{ label: 'CPU', value: '52°', color }].
 * Each chip: coloured dot, small caps label, big bold value.
 */
export function chips(g, items, cx, cy, o = {}) {
  const { size = 24, labelSize = 14, h = 46, gap = 10, fill, stroke } = o;
  if (!items.length) return;
  g.save();
  const widths = items.map((it) => {
    g.font = `800 ${labelSize}px ${FONT}`;
    if ('letterSpacing' in g) g.letterSpacing = '1.5px';
    const lw = g.measureText(it.label).width;
    g.font = `800 ${size}px ${FONT}`;
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    const vw = g.measureText(it.value).width;
    return { lw, vw, w: 18 + 12 + 8 + lw + 8 + vw + 18 };
  });
  const total = widths.reduce((a, b) => a + b.w, 0) + gap * (items.length - 1);
  let x = cx - total / 2;
  const y = cy - h / 2;
  items.forEach((it, i) => {
    const { lw, w } = widths[i];
    pill(g, x, y, w, h, { fill, stroke });
    // dot
    g.fillStyle = it.color || '#fff';
    g.beginPath();
    g.arc(x + 18 + 6, cy, 6, 0, Math.PI * 2);
    g.fill();
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `800 ${labelSize}px ${FONT}`;
    if ('letterSpacing' in g) g.letterSpacing = '1.5px';
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText(it.label, x + 18 + 12 + 8, cy + 1);
    g.font = `800 ${size}px ${FONT}`;
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.fillStyle = '#fff';
    g.fillText(it.value, x + 18 + 12 + 8 + lw + 8, cy + 1);
    x += w + gap;
  });
  g.restore();
}

/** Stat chips for the sensors not already shown big. `skip` = sensor keys to leave out. */
export function sensorChips(sys, units, skip = []) {
  const out = [];
  if (!skip.includes('cpu') && sys.cpuTemp != null) out.push({ label: 'CPU', value: tempStr(sys.cpuTemp, units), color: heatCss(sys.cpuTemp) });
  if (!skip.includes('gpu') && sys.gpuTemp != null) out.push({ label: 'GPU', value: tempStr(sys.gpuTemp, units), color: heatCss(sys.gpuTemp) });
  if (!skip.includes('liquid') && sys.liquidTemp != null) {
    out.push({ label: 'LIQUID', value: tempStr(sys.liquidTemp, units), color: heatCss(sys.liquidTemp + 20) });
  }
  if (!skip.includes('ram') && sys.ramPct != null) out.push({ label: 'RAM', value: pctStr(sys.ramPct), color: '#c4b5fd' });
  return out;
}

/** Tiny Drip head, for reminders shown on the other faces. */
export function miniDrip(g, x, y, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const body = g.createRadialGradient(-5, -8, 2, 0, -2, 22);
  body.addColorStop(0, '#a5f5ff');
  body.addColorStop(0.5, '#3cc4fa');
  body.addColorStop(1, '#1b66d6');
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(0, -24);
  g.bezierCurveTo(4, -18, 14, -12, 14, -2);
  g.arc(0, -2, 14, 0, Math.PI, false);
  g.bezierCurveTo(-14, -12, -4, -18, 0, -24);
  g.fill();
  g.fillStyle = '#0b1630';
  for (const sx of [-5, 5]) {
    g.beginPath();
    g.ellipse(sx, -4, 2.2, 3, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#0b1630';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(0, 0, 3, 0.2 * Math.PI, 0.8 * Math.PI);
  g.stroke();
  g.restore();
}

/** Reminder pill near the top of any face: Drip's head plus a short line (two if it's long). */
export function reminder(g, msg, t, cy = 122) {
  g.save();
  const MAXW = 470;
  let size = 24;
  let lines = [msg];
  const widest = () => Math.max(...lines.map((l) => g.measureText(l).width));
  g.font = `900 ${size}px ${FONT}`;
  while (widest() + 92 > MAXW && size > 19) {
    size -= 1;
    g.font = `900 ${size}px ${FONT}`;
  }
  if (widest() + 92 > MAXW) {
    // Split at the space nearest the middle.
    const words = msg.split(' ');
    let best = 1;
    let bestD = Infinity;
    for (let i = 1; i < words.length; i++) {
      const d = Math.abs(words.slice(0, i).join(' ').length - msg.length / 2);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const w = Math.min(MAXW + 40, widest() + 92);
  const h = lines.length > 1 ? 50 + size * 1.25 : 56;
  const x = 320 - w / 2;
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  g.shadowColor = 'rgba(60,196,250,0.55)';
  g.shadowBlur = 16 + pulse * 14;
  roundRect(g, x, cy - h / 2, w, h, Math.min(h / 2, 28));
  g.fillStyle = 'rgba(8,22,48,0.92)';
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = 2;
  g.strokeStyle = `rgba(120,210,255,${0.5 + pulse * 0.4})`;
  g.stroke();
  miniDrip(g, x + 36, cy + 10 + Math.sin(t * 5) * 2, 1);
  g.fillStyle = '#fff';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const lh = size * 1.25;
  lines.forEach((l, i) => g.fillText(l, x + 64, cy + 1 + (i - (lines.length - 1) / 2) * lh));
  g.restore();
}
