// Drip's weather kit, in his own units (head tip at 0,-248, base at 0,0, eyes at y -106):
// a big leaf for an umbrella, a pink shell to hold over his head in hail, a straw sun hat
// and a paper fan for the heat, a little face mask for smoke, a knitted scarf for the cold,
// a coat of frost when it's bitter, and worried brows.

import { TAU } from '../util.js';

/** A broad green leaf held overhead by its stem; `low` lowers it and tilts it into the rain. */
export function leafUmbrella(g, hx, hy, t, o = {}) {
  const low = o.low || 0;
  const cx = hx - 70 - low * 10;
  const cy = -300 + low * 52;
  const tilt = -0.12 - low * 0.18 + Math.sin(t * 1.7) * 0.03 * (1 + low * 2);
  // the stem, curving down into his hand
  g.strokeStyle = '#3f8f3a';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(hx, hy + 12);
  g.quadraticCurveTo(hx + 6, cy + 40, cx + 30, cy + 6);
  g.stroke();
  g.save();
  g.translate(cx, cy);
  g.rotate(tilt);
  const L = 150;
  const Wd = 62;
  // the leaf blade: a long almond, curled slightly at the edges
  const lg = g.createLinearGradient(0, -Wd, 0, Wd * 0.6);
  lg.addColorStop(0, '#7fd35f');
  lg.addColorStop(0.55, '#49a83f');
  lg.addColorStop(1, '#2f7d33');
  g.fillStyle = lg;
  g.beginPath();
  g.moveTo(-L, 6);
  g.bezierCurveTo(-L * 0.6, -Wd * 1.15, L * 0.55, -Wd * 1.1, L, -2);
  g.bezierCurveTo(L * 0.55, Wd * 0.45, -L * 0.6, Wd * 0.5, -L, 6);
  g.closePath();
  g.fill();
  g.strokeStyle = '#2b6e2e';
  g.lineWidth = 3;
  g.stroke();
  // underside shadow along the bottom edge
  g.save();
  g.clip();
  g.fillStyle = 'rgba(20,70,30,0.35)';
  g.beginPath();
  g.ellipse(0, Wd * 0.42, L, Wd * 0.3, 0, 0, TAU);
  g.fill();
  g.restore();
  // the midrib and veins
  g.strokeStyle = 'rgba(210,250,170,0.85)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-L * 0.95, 4);
  g.quadraticCurveTo(0, -14, L * 0.95, -2);
  g.stroke();
  g.lineWidth = 2.2;
  for (let i = -3; i <= 3; i++) {
    if (!i) continue;
    const x = i * L * 0.24;
    const y = -8 + Math.abs(i) * 1.5;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 16, y - 26, x + 36 * Math.sign(i) * 0.4 + 20, y - Wd * 0.7);
    g.stroke();
  }
  // a gloss on top and water beading on it
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.ellipse(-L * 0.25, -Wd * 0.55, L * 0.32, 8, -0.1, 0, TAU);
  g.fill();
  for (const [bx, by, r] of [[-60, -32, 7], [22, -40, 9], [70, -22, 6], [-10, -18, 5]]) {
    g.fillStyle = 'rgba(200,240,255,0.75)';
    g.beginPath();
    g.ellipse(bx, by, r * 1.3, r, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.arc(bx - r * 0.4, by - r * 0.35, r * 0.35, 0, TAU);
    g.fill();
  }
  g.restore();
  return { x: cx, y: cy, tips: [[cx - L * Math.cos(tilt), cy + 6 - L * Math.sin(tilt)], [cx + L * Math.cos(tilt), cy + L * Math.sin(tilt)]] };
}

/** A big scallop shell held over his head with both hands. */
export function shellShield(g, t, o = {}) {
  const wob = o.hit ? Math.sin(t * 40) * 6 * o.hit : 0;
  const cy = -228 + (o.duck || 0) * 26 + wob;
  g.save();
  g.translate(0, cy);
  g.rotate(Math.sin(t * 1.3) * 0.03 + (o.hit ? Math.sin(t * 33) * 0.05 * o.hit : 0));
  const R = 140;
  // the fan of the shell, ribbed
  const sg = g.createLinearGradient(0, -R * 0.75, 0, 26);
  sg.addColorStop(0, '#ffd2dc');
  sg.addColorStop(0.6, '#f9a6b8');
  sg.addColorStop(1, '#e88aa0');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(-R, 20);
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R * 0.62;
    if (i === 0) g.lineTo(x, y);
    else {
      const pa = Math.PI + ((i - 0.5) / n) * Math.PI;
      g.quadraticCurveTo(Math.cos(pa) * R * 1.07, Math.sin(pa) * R * 0.68, x, y);
    }
  }
  g.quadraticCurveTo(R * 0.6, 34, 0, 30);
  g.quadraticCurveTo(-R * 0.6, 34, -R, 20);
  g.closePath();
  g.fill();
  g.strokeStyle = '#d0708a';
  g.lineWidth = 3.5;
  g.stroke();
  // ribs
  g.strokeStyle = 'rgba(200,90,120,0.45)';
  g.lineWidth = 3;
  for (let i = 1; i < n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    g.beginPath();
    g.moveTo(0, 26);
    g.lineTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.6);
    g.stroke();
  }
  // the hinge and a gloss
  g.fillStyle = '#f3a0b4';
  g.beginPath();
  g.ellipse(0, 28, 30, 12, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.ellipse(-R * 0.35, -R * 0.38, R * 0.28, 12, -0.35, 0, TAU);
  g.fill();
  g.restore();
  return { y: cy - 92, w: 300 };
}

/** A straw sun hat with a ribbon. */
export function strawHat(g, t) {
  g.save();
  g.translate(0, -186);
  g.rotate(-0.08 + Math.sin(t * 1.2) * 0.02);
  // brim
  const bg = g.createRadialGradient(-20, -10, 10, 0, 0, 160);
  bg.addColorStop(0, '#f6d27a');
  bg.addColorStop(1, '#d9a441');
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(0, 0, 150, 34, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#b98431';
  g.lineWidth = 3;
  g.stroke();
  // crown
  g.fillStyle = '#efc364';
  g.beginPath();
  g.moveTo(-70, -4);
  g.bezierCurveTo(-76, -92, 76, -92, 70, -4);
  g.closePath();
  g.fill();
  g.stroke();
  // ribbon
  g.fillStyle = '#e8615a';
  g.beginPath();
  g.moveTo(-71, -10);
  g.bezierCurveTo(-30, -2, 30, -2, 71, -10);
  g.lineTo(70, -30);
  g.bezierCurveTo(30, -22, -30, -22, -72, -30);
  g.closePath();
  g.fill();
  // weave
  g.strokeStyle = 'rgba(160,110,40,0.35)';
  g.lineWidth = 2;
  for (let i = -5; i <= 5; i++) {
    g.beginPath();
    g.moveTo(i * 26, -18 + Math.abs(i) * 1.5);
    g.lineTo(i * 28, 26 - Math.abs(i) * 2);
    g.stroke();
  }
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.ellipse(0, 0, 150 - i * 26, 34 - i * 6, 0, 0.05 * Math.PI, 0.95 * Math.PI);
    g.stroke();
  }
  g.restore();
}

/** A round paper fan on a stick, waved in his hand. */
export function handFan(g, hx, hy, t) {
  g.save();
  g.translate(hx, hy);
  g.rotate(-0.5 + Math.sin(t * 9) * 0.35);
  g.strokeStyle = '#a8763a';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, 8);
  g.lineTo(0, -46);
  g.stroke();
  g.fillStyle = '#fff3d6';
  g.beginPath();
  g.arc(0, -86, 44, 0, TAU);
  g.fill();
  g.strokeStyle = '#e0b46a';
  g.lineWidth = 3;
  g.stroke();
  g.strokeStyle = 'rgba(200,150,80,0.45)';
  g.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    g.beginPath();
    g.moveTo(0, -86);
    g.lineTo(Math.cos(a) * 42, -86 + Math.sin(a) * 42);
    g.stroke();
  }
  g.fillStyle = '#7ec8f0';
  g.beginPath();
  g.arc(10, -96, 10, 0, TAU);
  g.fill();
  g.restore();
}

/** A little white face mask over his mouth, with ear loops. */
export function faceMask(g, t) {
  g.save();
  g.fillStyle = '#f7f9fc';
  g.strokeStyle = '#c9d3e0';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-48, -88);
  g.quadraticCurveTo(0, -98, 48, -88);
  g.quadraticCurveTo(54, -62, 40, -46);
  g.quadraticCurveTo(0, -34 + Math.sin(t * 1.6) * 1.5, -40, -46);
  g.quadraticCurveTo(-54, -62, -48, -88);
  g.closePath();
  g.fill();
  g.stroke();
  // pleats
  g.strokeStyle = 'rgba(160,175,200,0.6)';
  g.lineWidth = 2.5;
  for (const y of [-78, -66, -55]) {
    g.beginPath();
    g.moveTo(-40, y);
    g.quadraticCurveTo(0, y + 4, 40, y);
    g.stroke();
  }
  // loops toward his "ears"
  g.strokeStyle = '#e6ecf4';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-48, -86);
  g.quadraticCurveTo(-82, -96, -88, -78);
  g.moveTo(48, -86);
  g.quadraticCurveTo(82, -96, 88, -78);
  g.stroke();
  g.restore();
}

/** A red knit scarf wrapped round his middle, one end hanging and swaying. */
export function scarf(g, t, k = 1) {
  if (k < 0.02) return;
  g.save();
  g.globalAlpha = Math.min(1, k * 1.5);
  const y = -42;
  // the wrap
  const sg = g.createLinearGradient(0, y - 20, 0, y + 20);
  sg.addColorStop(0, '#f2525e');
  sg.addColorStop(1, '#c62a3a');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(-92, y - 14);
  g.quadraticCurveTo(0, y + 4, 92, y - 14);
  g.lineTo(90, y + 12);
  g.quadraticCurveTo(0, y + 32, -90, y + 12);
  g.closePath();
  g.fill();
  // knit stripes
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-90, y);
  g.quadraticCurveTo(0, y + 18, 90, y);
  g.stroke();
  // the hanging end
  const sw = Math.sin(t * 1.8) * 6;
  g.fillStyle = '#d8364a';
  g.beginPath();
  g.moveTo(34, y + 12);
  g.lineTo(62, y + 10);
  g.lineTo(66 + sw, y + 74);
  g.lineTo(40 + sw, y + 78);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(37 + sw * 0.4, y + 40);
  g.lineTo(64 + sw * 0.6, y + 38);
  g.stroke();
  // fringe
  g.strokeStyle = '#c62a3a';
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const fx = 42 + sw + i * 7;
    g.beginPath();
    g.moveTo(fx, y + 77);
    g.lineTo(fx + 1, y + 90);
    g.stroke();
  }
  g.restore();
}

/**
 * A coat of frost over his body (call with his droplet path set up as the clip): white
 * crystals and a pale rim, thicker toward his top and edges.
 */
export function frostCoat(g, k, t, seedPts) {
  if (k < 0.02) return;
  g.save();
  const rim = g.createRadialGradient(0, -110, 60, 0, -110, 170);
  rim.addColorStop(0, 'rgba(235,248,255,0)');
  rim.addColorStop(1, `rgba(235,248,255,${0.75 * k})`);
  g.fillStyle = rim;
  g.fillRect(-140, -280, 280, 300);
  const top = g.createLinearGradient(0, -260, 0, -150);
  top.addColorStop(0, `rgba(255,255,255,${0.6 * k})`);
  top.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = top;
  g.fillRect(-140, -280, 280, 140);
  g.strokeStyle = `rgba(255,255,255,${0.75 * k})`;
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (const [x, y, r, a] of seedPts) {
    const tw = 0.6 + 0.4 * Math.sin(t * 2 + x);
    g.globalAlpha = tw;
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const aa = a + (i * Math.PI) / 3;
      g.moveTo(x - Math.cos(aa) * r, y - Math.sin(aa) * r);
      g.lineTo(x + Math.cos(aa) * r, y + Math.sin(aa) * r);
    }
    g.stroke();
  }
  g.restore();
}

/** Brows: 'worried' (inner ends up), 'cross' (inner ends down), 'peer' (one up, one down). */
export function brows(g, kind, ex, ey, look) {
  g.save();
  g.strokeStyle = '#1b2233';
  g.lineWidth = 5;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const cx = s * ex + look[0] * 0.6;
    const cy = ey - 34 + look[1] * 0.5;
    let inner = 0;
    let outer = 0;
    if (kind === 'worried') {
      inner = -8;
      outer = 4;
    } else if (kind === 'cross') {
      inner = 7;
      outer = -4;
    } else if (kind === 'peer') {
      inner = s < 0 ? 6 : -6;
      outer = s < 0 ? -3 : 3;
    }
    g.beginPath();
    g.moveTo(cx + s * 14, cy + outer);
    g.quadraticCurveTo(cx, cy - 4 + (inner + outer) / 2, cx - s * 14, cy + inner);
    g.stroke();
  }
  g.restore();
}
