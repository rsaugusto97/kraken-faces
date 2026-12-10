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
