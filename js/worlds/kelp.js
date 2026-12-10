/**
 * Giant kelp for the water world: a tapering stalk that bends in a travelling current,
 * long wavy blades that stream with the current, and little gas bulbs at their base.
 */
import { TAU } from '../util.js';

/**
 * g: context. x, base: foot of the stalk. h: height. u: unit.
 * o: { t, phase, lean (-1..1, pushes the stalk sideways, e.g. away from Drip), stalk, leaf, leafHi, bulb, blades, width }
 */
export function giantKelp(g, x, base, h, u, o) {
  const n = 16;
  const pts = [];
  const cur = (f) => Math.sin(o.t * 0.55 + o.phase - f * 2.3);
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const px = x + h * (0.1 * f * (cur(f) * 0.8 + 0.5) + Math.sin(f * 3.1 + o.phase) * 0.03 + (o.lean || 0) * 0.2 * f * f);
    pts.push([px, base - f * h * (1 - 0.04 * Math.abs(o.lean || 0))]);
  }
  const wd = (o.width || 9) * u;
  // blades first, behind the stalk on the far side
  const blades = [];
  for (let i = 2; i <= n; i += 1) {
    const f = i / n;
    const side = i % 2 ? 1 : -1;
    const len = h * (0.3 - f * 0.12) * (o.blades || 1);
    const flutter = Math.sin(o.t * 1.6 + i * 1.3 + o.phase) * 0.18;
    // blades rise and stream toward the current (to the right), a little to either side
    const ang = -Math.PI / 2 + 0.95 + side * 0.22 + cur(f) * 0.3 + flutter + (o.lean || 0) * 0.4;
    blades.push({ i, f, side, len, ang });
  }
  const drawBlade = (b) => {
    const [px, py] = pts[b.i];
    g.save();
    g.translate(px, py);
    g.rotate(b.ang);
    const L = b.len;
    const W = L * 0.075;
    const lg = g.createLinearGradient(0, 0, L, 0);
    lg.addColorStop(0, o.leaf);
    lg.addColorStop(1, o.leafHi);
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(0, 0);
    const seg = 8;
    for (let k = 1; k <= seg; k++) {
      const f = k / seg;
      const w = W * Math.sin(Math.PI * Math.min(1, f * 1.15)) * (1 - f * 0.35);
      g.lineTo(L * f, -w + Math.sin(k * 2.1 + o.t * 2 + b.i) * W * 0.3 + f * f * L * 0.18 * b.side);
    }
    for (let k = seg; k >= 0; k--) {
      const f = k / seg;
      const w = W * Math.sin(Math.PI * Math.min(1, f * 1.15)) * (1 - f * 0.35);
      g.lineTo(L * f, w + Math.sin(k * 1.7 + o.t * 2.3 + b.i) * W * 0.3 + f * f * L * 0.18 * b.side);
    }
    g.closePath();
    g.fill();
    // the blade's ruffled edge catching the light, and its midrib
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(255,255,220,0.22)';
    g.lineWidth = W * 0.35;
    g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(30,60,20,0.25)';
    g.lineWidth = Math.max(0.6, W * 0.14);
    g.beginPath();
    g.moveTo(W * 0.5, 0);
    for (let k = 1; k <= seg; k++) {
      const f = k / seg;
      g.lineTo(L * f * 0.92, Math.sin(k * 1.9 + o.t * 2.15 + b.i) * W * 0.2 + f * f * L * 0.18 * b.side * 0.92);
    }
    g.stroke();
    // the gas bulb
    if (o.bulb) {
      g.fillStyle = o.bulb;
      g.beginPath();
      g.ellipse(W * 0.4, 0, W * 0.45, W * 0.35, 0, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,230,0.55)';
      g.beginPath();
      g.arc(W * 0.35, -W * 0.15, W * 0.16, 0, TAU);
      g.fill();
    }
    g.restore();
  };
  blades.filter((b) => b.side < 0).forEach(drawBlade);
  // the stalk, thick at the foot
  g.strokeStyle = o.stalk;
  g.lineCap = 'round';
  for (let i = 1; i <= n; i++) {
    g.lineWidth = wd * (1 - (i / n) * 0.6);
    g.beginPath();
    g.moveTo(pts[i - 1][0], pts[i - 1][1]);
    g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  }
  blades.filter((b) => b.side > 0).forEach(drawBlade);
  // a frond tuft at the top
  const [tx, ty] = pts[n];
  for (let k = 0; k < 3; k++) drawBlade({ i: n, side: 1, len: h * 0.1, ang: -Math.PI / 2 + 0.3 + (k - 1) * 0.35 + cur(1) * 0.3 });
  return { top: [tx, ty] };
}
