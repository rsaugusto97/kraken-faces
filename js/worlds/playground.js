// Things to do on the wide desktop reef: a sunken shipwreck in the distance that Drip
// swims into (and peeks out of), a treasure chest he rummages in, a bubble vent he rides
// up, and a sandcastle he builds a bit more of each visit. All drawn in code, in the
// reef's soft toon style, and all of them react when you click them.

import { TAU, clamp } from '../util.js';

const R = Math.random;
const between = (a, b) => a + R() * (b - a);
const CASTLE_KEY = 'drip.castle';

function loadCastle() {
  try {
    const c = JSON.parse(localStorage.getItem(CASTLE_KEY) || 'null');
    if (!c) return 0.15;
    // the current wears it down overnight
    const days = Math.max(0, Math.round((Date.now() - c.at) / 864e5));
    return clamp(c.level * 0.6 ** days, 0.15, 1);
  } catch {
    return 0.15;
  }
}

function saveCastle(level) {
  try {
    localStorage.setItem(CASTLE_KEY, JSON.stringify({ level, at: Date.now() }));
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------------------
// the shipwreck: an old wooden sloop lying on its side, half sunk in the far sand

function plankFill(g, x0, y0, x1, y1, dark) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, `rgb(${Math.round(150 * dark)},${Math.round(108 * dark)},${Math.round(72 * dark)})`);
  gr.addColorStop(0.55, `rgb(${Math.round(112 * dark)},${Math.round(78 * dark)},${Math.round(52 * dark)})`);
  gr.addColorStop(1, `rgb(${Math.round(70 * dark)},${Math.round(48 * dark)},${Math.round(36 * dark)})`);
  return gr;
}

/** The hull, cabin and mast, drawn once at (0,0) = the middle of the keel; s = scale. */
function wreckBody(g, s, t, sail) {
  g.save();
  g.rotate(-0.1);
  // hull outline: a long rounded boat shape, bow to the right, broken open in the middle
  const hull = () => {
    g.beginPath();
    g.moveTo(-300 * s, -150 * s);
    g.quadraticCurveTo(-320 * s, -40 * s, -250 * s, 10 * s);
    g.quadraticCurveTo(0, 40 * s, 230 * s, 0);
    g.quadraticCurveTo(320 * s, -50 * s, 340 * s, -175 * s);
    g.lineTo(300 * s, -165 * s);
    g.quadraticCurveTo(0, -130 * s, -300 * s, -150 * s);
    g.closePath();
  };
  // a soft shadow pooled under it
  g.fillStyle = 'rgba(20,50,70,0.25)';
  g.beginPath();
  g.ellipse(10 * s, 18 * s, 360 * s, 34 * s, 0.1, 0, TAU);
  g.fill();
  hull();
  g.fillStyle = plankFill(g, 0, -170 * s, 0, 30 * s, 1);
  g.fill();
  g.save();
  hull();
  g.clip();
  // planks
  g.strokeStyle = 'rgba(50,30,18,0.45)';
  g.lineWidth = 3 * s;
  for (let i = 1; i < 8; i++) {
    const y = -150 * s + i * 22 * s;
    g.beginPath();
    g.moveTo(-340 * s, y + 4 * s);
    g.quadraticCurveTo(0, y + 30 * s * (i / 8), 360 * s, y - 20 * s);
    g.stroke();
  }
  // plank ends
  g.strokeStyle = 'rgba(50,30,18,0.3)';
  g.lineWidth = 2 * s;
  for (let i = 0; i < 22; i++) {
    const x = -300 * s + ((i * 97) % 640) * s;
    const y = -140 * s + ((i * 53) % 150) * s;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 2 * s, y + 18 * s);
    g.stroke();
  }
  // light along the top, shade below
  const lit = g.createLinearGradient(0, -170 * s, 0, 30 * s);
  lit.addColorStop(0, 'rgba(255,240,200,0.28)');
  lit.addColorStop(0.3, 'rgba(255,240,200,0)');
  lit.addColorStop(1, 'rgba(10,30,50,0.35)');
  g.fillStyle = lit;
  g.fillRect(-360 * s, -200 * s, 720 * s, 260 * s);
  // moss and weed growing over it
  for (let i = 0; i < 26; i++) {
    const x = -290 * s + ((i * 131) % 600) * s;
    const y = -150 * s + ((i * 71) % 40) * s + (i % 3) * 30 * s;
    g.fillStyle = i % 2 ? 'rgba(80,150,90,0.55)' : 'rgba(110,175,95,0.45)';
    g.beginPath();
    g.ellipse(x, y, (10 + (i % 4) * 6) * s, (5 + (i % 3) * 3) * s, 0.2, 0, TAU);
    g.fill();
  }
  // barnacles
  g.fillStyle = 'rgba(235,230,215,0.7)';
  for (let i = 0; i < 30; i++) {
    const x = -260 * s + ((i * 89) % 560) * s;
    const y = -40 * s + ((i * 37) % 50) * s;
    g.beginPath();
    g.arc(x, y, (2 + (i % 3)) * s, 0, TAU);
    g.fill();
  }
  g.restore();
  // the hole in its side: splintered planks around the dark inside
  g.save();
  g.translate(-10 * s, -70 * s);
  g.beginPath();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const r = (i % 2 ? 46 : 62) * s;
    g.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.85);
  }
  g.closePath();
  const ins = g.createRadialGradient(10 * s, 10 * s, 0, 0, 0, 70 * s);
  ins.addColorStop(0, '#0a1820');
  ins.addColorStop(1, '#1d3340');
  g.fillStyle = ins;
  g.fill();
  g.strokeStyle = 'rgba(190,140,95,0.9)';
  g.lineWidth = 3 * s;
  g.stroke();
  g.restore();
  // the stern cabin with two portholes
  g.save();
  g.translate(-215 * s, -150 * s);
  g.fillStyle = plankFill(g, 0, -90 * s, 0, 0, 0.92);
  g.beginPath();
  g.moveTo(-70 * s, 0);
  g.lineTo(-62 * s, -80 * s);
  g.quadraticCurveTo(0, -96 * s, 64 * s, -82 * s);
  g.lineTo(70 * s, 0);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(50,30,18,0.5)';
  g.lineWidth = 3 * s;
  g.stroke();
  g.restore();
  // mast, snapped and leaning, with a scrap of sail that waves in the current
  g.save();
  g.translate(60 * s, -150 * s);
  g.rotate(0.55);
  g.fillStyle = '#7a5436';
  g.fillRect(-7 * s, -260 * s, 14 * s, 260 * s);
  g.fillStyle = 'rgba(255,230,190,0.25)';
  g.fillRect(-7 * s, -260 * s, 4 * s, 260 * s);
  // the jagged top
  g.fillStyle = '#7a5436';
  g.beginPath();
  g.moveTo(-7 * s, -260 * s);
  g.lineTo(-2 * s, -282 * s);
  g.lineTo(3 * s, -266 * s);
  g.lineTo(7 * s, -276 * s);
  g.lineTo(7 * s, -260 * s);
  g.fill();
  // crossbeam and sail
  g.fillRect(-60 * s, -210 * s, 120 * s, 9 * s);
  const w = Math.sin(t * 0.9) * 14 * s * sail;
  g.fillStyle = 'rgba(235,222,190,0.85)';
  g.beginPath();
  g.moveTo(-56 * s, -202 * s);
  g.quadraticCurveTo(-20 * s + w, -150 * s, -46 * s + w * 1.4, -96 * s);
  g.lineTo(-10 * s + w, -110 * s);
  g.lineTo(6 * s + w * 1.2, -92 * s);
  g.quadraticCurveTo(30 * s + w, -150 * s, 56 * s, -202 * s);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(150,120,80,0.5)';
  g.lineWidth = 2 * s;
  g.stroke();
  g.restore();
  g.restore();
}

/** Porthole centres in the wreck's own frame (before its tilt). */
const PORTS = [
  [-245, -195],
  [-188, -198],
];
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

function porthole(g, x, y, s, glow, peek, t) {
  g.save();
  g.translate(x, y);
  // the glass: dark, glowing a little at night, with Drip's face in it when he's inside
  const r = 17 * s;
  g.fillStyle = '#10232c';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  if (glow > 0.01) {
    const gl = g.createRadialGradient(0, 0, 0, 0, 0, r * 2.4);
    gl.addColorStop(0, `rgba(255,210,120,${0.55 * glow})`);
    gl.addColorStop(1, 'rgba(255,210,120,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.arc(0, 0, r * 2.4, 0, TAU);
    g.fill();
  }
  if (peek > 0.01) {
    g.save();
    g.beginPath();
    g.arc(0, 0, r * 0.92, 0, TAU);
    g.clip();
    const py = (1 - peek) * r * 1.6 + Math.sin(t * 3) * r * 0.05;
    const body = g.createRadialGradient(-r * 0.3, py - r * 0.3, 0, 0, py, r * 1.2);
    body.addColorStop(0, '#9fe6ff');
    body.addColorStop(1, '#2d9fe0');
    g.fillStyle = body;
    g.beginPath();
    g.arc(0, py + r * 0.25, r * 0.95, 0, TAU);
    g.fill();
    // eyes, looking out
    g.fillStyle = '#1b2a4a';
    for (const ex of [-0.32, 0.32]) {
      g.beginPath();
      g.ellipse(ex * r, py, r * 0.13, r * 0.18, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#fff';
    for (const ex of [-0.28, 0.36]) {
      g.beginPath();
      g.arc(ex * r, py - r * 0.06, r * 0.05, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  // a glint on the glass and the brass ring
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.ellipse(-r * 0.35, -r * 0.4, r * 0.35, r * 0.18, -0.6, 0, TAU);
  g.fill();
  g.strokeStyle = '#c99a45';
  g.lineWidth = 5 * s;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.stroke();
  g.strokeStyle = 'rgba(255,235,170,0.5)';
  g.lineWidth = 1.6 * s;
  g.beginPath();
  g.arc(0, 0, r + 1.5 * s, Math.PI * 1.1, Math.PI * 1.7);
  g.stroke();
  g.restore();
}

// ---------------------------------------------------------------------------------------
// the treasure chest

function chest(g, x, y, s, open, t, glint) {
  g.save();
  g.translate(x, y);
  // shadow
  g.fillStyle = 'rgba(80,55,30,0.35)';
  g.beginPath();
  g.ellipse(0, 4 * s, 62 * s, 10 * s, 0, 0, TAU);
  g.fill();
  // body, part buried in the sand
  const body = g.createLinearGradient(0, -60 * s, 0, 0);
  body.addColorStop(0, '#9a6236');
  body.addColorStop(1, '#5e3a1f');
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-52 * s, -58 * s, 104 * s, 60 * s, 6 * s);
  g.fill();
  // what's inside, glowing when the lid is up
  if (open > 0.02) {
    const gl = g.createRadialGradient(0, -60 * s, 0, 0, -60 * s, 120 * s);
    gl.addColorStop(0, `rgba(255,220,110,${0.55 * open})`);
    gl.addColorStop(1, 'rgba(255,220,110,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.arc(0, -60 * s, 120 * s, 0, TAU);
    g.fill();
    g.fillStyle = '#f6c645';
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse((-36 + i * 12) * s, (-58 - Math.sin(i * 1.7) * 5) * s, 8 * s, 4 * s, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#fff6f0';
    g.beginPath();
    g.arc(18 * s, -64 * s, 6 * s, 0, TAU); // a pearl
    g.fill();
  }
  // bands and lock
  g.fillStyle = '#c99a45';
  g.fillRect(-40 * s, -58 * s, 9 * s, 60 * s);
  g.fillRect(31 * s, -58 * s, 9 * s, 60 * s);
  g.fillRect(-7 * s, -40 * s, 14 * s, 16 * s);
  // lid: hinged at the back, swinging up
  g.save();
  g.translate(0, -58 * s);
  g.scale(1, 1 - open * 1.6);
  const lid = g.createLinearGradient(0, -34 * s, 0, 0);
  lid.addColorStop(0, '#b07444');
  lid.addColorStop(1, '#7a4a26');
  g.fillStyle = lid;
  g.beginPath();
  g.moveTo(-54 * s, 0);
  g.quadraticCurveTo(-54 * s, -36 * s, 0, -38 * s);
  g.quadraticCurveTo(54 * s, -36 * s, 54 * s, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#c99a45';
  g.fillRect(-40 * s, -36 * s, 9 * s, 36 * s);
  g.fillRect(31 * s, -36 * s, 9 * s, 36 * s);
  g.restore();
  // moss on top, sand drifted against it
  g.fillStyle = 'rgba(110,175,95,0.6)';
  g.beginPath();
  g.ellipse(-30 * s, -58 * s - (1 - open) * 30 * s, 16 * s, 6 * s, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#e7cf9b';
  g.beginPath();
  g.ellipse(-30 * s, 2 * s, 42 * s, 9 * s, 0, Math.PI, TAU);
  g.ellipse(36 * s, 2 * s, 30 * s, 7 * s, 0, Math.PI, TAU);
  g.fill();
  // a twinkle now and then
  if (glint > 0) {
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(255,245,200,${glint})`;
    const gx = 26 * s;
    const gy = -44 * s;
    g.beginPath();
    g.moveTo(gx, gy - 10 * s);
    g.lineTo(gx + 2.5 * s, gy);
    g.lineTo(gx, gy + 10 * s);
    g.lineTo(gx - 2.5 * s, gy);
    g.closePath();
    g.moveTo(gx - 10 * s, gy);
    g.lineTo(gx, gy + 2.5 * s);
    g.lineTo(gx + 10 * s, gy);
    g.lineTo(gx, gy - 2.5 * s);
    g.closePath();
    g.fill();
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------
// the bubble vent: a crack between two stones where warm bubbles stream up

function vent(g, x, y, s, t, k) {
  g.save();
  g.translate(x, y);
  const stone = (cx, cy, rx, ry, c0, c1) => {
    const gr = g.createLinearGradient(0, cy - ry, 0, cy + ry);
    gr.addColorStop(0, c0);
    gr.addColorStop(1, c1);
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    g.fill();
  };
  g.fillStyle = 'rgba(60,50,40,0.3)';
  g.beginPath();
  g.ellipse(0, 4 * s, 70 * s, 11 * s, 0, 0, TAU);
  g.fill();
  stone(-34 * s, -10 * s, 34 * s, 22 * s, '#8c9aa6', '#4f5d6b');
  stone(32 * s, -8 * s, 30 * s, 19 * s, '#97a4ae', '#56636f');
  // the warm glow in the crack
  const gl = g.createRadialGradient(0, -6 * s, 0, 0, -6 * s, 26 * s);
  gl.addColorStop(0, `rgba(180,240,255,${0.5 + 0.3 * k})`);
  gl.addColorStop(1, 'rgba(180,240,255,0)');
  g.fillStyle = gl;
  g.beginPath();
  g.arc(0, -6 * s, 26 * s, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(110,175,95,0.55)';
  g.beginPath();
  g.ellipse(-44 * s, -26 * s, 12 * s, 5 * s, -0.3, 0, TAU);
  g.ellipse(40 * s, -22 * s, 10 * s, 4 * s, 0.3, 0, TAU);
  g.fill();
  g.restore();
}

// ---------------------------------------------------------------------------------------
// the sandcastle: grows a turret at a time

function castle(g, x, y, s, level, t) {
  g.save();
  g.translate(x, y);
  const sand = (x0, y0, w, h, top = 'flat') => {
    const gr = g.createLinearGradient(0, y0, 0, y0 + h);
    gr.addColorStop(0, '#f3dca8');
    gr.addColorStop(1, '#cfae72');
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(x0, y0, w, h, 3 * s);
    g.fill();
    if (top === 'crenel') {
      for (let i = 0; i < 3; i++) g.fillRect(x0 + (i * w) / 3 + w * 0.04, y0 - 7 * s, w / 3 - w * 0.08, 8 * s);
    }
    g.fillStyle = 'rgba(120,90,50,0.18)';
    g.fillRect(x0, y0 + h * 0.6, w, h * 0.4);
  };
  g.fillStyle = 'rgba(80,55,30,0.3)';
  g.beginPath();
  g.ellipse(0, 4 * s, 70 * s, 10 * s, 0, 0, TAU);
  g.fill();
  // a mound first, then walls, then towers, then a little flag
  const L1 = clamp(level / 0.3);
  const L2 = clamp((level - 0.3) / 0.3);
  const L3 = clamp((level - 0.6) / 0.25);
  const L4 = clamp((level - 0.85) / 0.15);
  g.fillStyle = '#e2c68e';
  g.beginPath();
  g.ellipse(0, 0, 64 * s, 22 * s * L1, 0, Math.PI, TAU);
  g.fill();
  if (L2 > 0) sand(-44 * s, -18 * s - 26 * s * L2, 88 * s, 26 * s * L2 + 4 * s, L2 > 0.9 ? 'crenel' : 'flat');
  if (L3 > 0) {
    sand(-56 * s, -20 * s - 52 * s * L3, 26 * s, 52 * s * L3, L3 > 0.9 ? 'crenel' : 'flat');
    sand(30 * s, -20 * s - 52 * s * L3, 26 * s, 52 * s * L3, L3 > 0.9 ? 'crenel' : 'flat');
    // a door
    g.fillStyle = '#9b7a48';
    g.beginPath();
    g.arc(0, -20 * s, 9 * s * L3, Math.PI, TAU);
    g.fill();
  }
  if (L4 > 0) {
    sand(-14 * s, -60 * s - 30 * s * L4, 28 * s, 30 * s * L4 + 18 * s, L4 > 0.9 ? 'crenel' : 'flat');
    g.strokeStyle = '#6b5035';
    g.lineWidth = 2 * s;
    g.beginPath();
    g.moveTo(0, -92 * s * L4 - 6 * s);
    g.lineTo(0, -122 * s * L4);
    g.stroke();
    const w = Math.sin(t * 2.2) * 3 * s;
    g.fillStyle = '#ff6a6a';
    g.beginPath();
    g.moveTo(0, -122 * s * L4);
    g.quadraticCurveTo(10 * s, -118 * s * L4 + w, 20 * s, -116 * s * L4 + w);
    g.lineTo(0, -108 * s * L4);
    g.fill();
  }
  // shells pressed into it
  if (level > 0.45) {
    g.fillStyle = '#ffd2d6';
    g.beginPath();
    g.arc(-20 * s, -12 * s, 4 * s, 0, TAU);
    g.arc(22 * s, -14 * s, 3.5 * s, 0, TAU);
    g.fill();
  }
  g.restore();
}


// ---------------------------------------------------------------------------------------
// things floating at the surface, seen from just below: a flip-flop, a swim ring, a rubber
// duck, a beach ball, a leaf, and a toy sailboat that drags ripples behind it

function floaterShape(g, f, s, t) {
  g.lineJoin = 'round';
  if (f.type === 'sandal') {
    g.fillStyle = '#ff7aa8';
    g.beginPath();
    g.roundRect(-36 * s, -4 * s, 72 * s, 10 * s, 5 * s);
    g.fill();
    g.fillStyle = '#d9547f';
    g.fillRect(-36 * s, 3 * s, 72 * s, 3 * s);
    g.strokeStyle = '#3cc0d8';
    g.lineWidth = 4 * s;
    g.beginPath();
    g.moveTo(-14 * s, -4 * s);
    g.quadraticCurveTo(2 * s, -22 * s, 16 * s, -4 * s);
    g.stroke();
  } else if (f.type === 'ring') {
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#ff5a5a';
      g.beginPath();
      g.ellipse(-38 * s + (i + 0.5) * (76 / segs) * s, 0, (76 / segs / 2 + 0.6) * s, 14 * s, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.ellipse(-8 * s, -6 * s, 24 * s, 3 * s, 0, 0, TAU);
    g.fill();
  } else if (f.type === 'duck') {
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.ellipse(0, 0, 24 * s, 15 * s, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(-24 * s, -8 * s, 8 * s, 6 * s, -0.5, 0, TAU); // tail
    g.fill();
    g.beginPath();
    g.arc(14 * s, -18 * s, 11 * s, 0, TAU);
    g.fill();
    g.fillStyle = '#ff8a1c';
    g.beginPath();
    g.ellipse(26 * s, -16 * s, 7 * s, 3.5 * s, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#1b2a4a';
    g.beginPath();
    g.arc(17 * s, -21 * s, 2.2 * s, 0, TAU);
    g.fill();
  } else if (f.type === 'ball') {
    const cols = ['#ff5a5a', '#ffffff', '#3c9cff', '#ffd23f', '#ffffff', '#4fd18b'];
    g.save();
    g.rotate(f.spin);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = cols[i];
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 24 * s, (i / 6) * TAU, ((i + 1) / 6) * TAU);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.beginPath();
    g.ellipse(-8 * s, -10 * s, 8 * s, 4 * s, -0.5, 0, TAU);
    g.fill();
  } else if (f.type === 'leaf') {
    g.fillStyle = '#e08a2a';
    g.beginPath();
    g.moveTo(-22 * s, 0);
    g.quadraticCurveTo(0, -14 * s, 22 * s, 0);
    g.quadraticCurveTo(0, 12 * s, -22 * s, 0);
    g.fill();
    g.strokeStyle = '#a85a14';
    g.lineWidth = 1.5 * s;
    g.beginPath();
    g.moveTo(-22 * s, 0);
    g.lineTo(24 * s, 0);
    g.stroke();
  } else if (f.type === 'boat') {
    // a little wooden toy boat: red hull below, white sail above the water
    g.fillStyle = '#e8473a';
    g.beginPath();
    g.moveTo(-50 * s, -6 * s);
    g.lineTo(50 * s, -6 * s);
    g.quadraticCurveTo(44 * s, 14 * s, 26 * s, 16 * s);
    g.lineTo(-30 * s, 16 * s);
    g.quadraticCurveTo(-46 * s, 12 * s, -50 * s, -6 * s);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(-50 * s, -2 * s, 100 * s, 4 * s);
    g.fillStyle = '#6b4a32';
    g.fillRect(-12 * s, 14 * s, 18 * s, 10 * s); // keel
    g.fillRect(-2 * s, -60 * s, 4 * s, 54 * s); // mast
    g.fillStyle = 'rgba(255,250,240,0.95)';
    g.beginPath();
    g.moveTo(2 * s, -58 * s);
    g.quadraticCurveTo(30 * s + Math.sin(t * 2) * 3 * s, -30 * s, 34 * s, -10 * s);
    g.lineTo(2 * s, -10 * s);
    g.closePath();
    g.fill();
  }
}

const FLOATERS = ['sandal', 'ring', 'duck', 'ball', 'boat', 'boat'];

// ---------------------------------------------------------------------------------------
// a coral arch and a little cave, out in the middle distance

function coralArch(g, s, t) {
  // two knobbly pillars leaning together into an arch, crusted with coral and polyps
  const pillar = (x0, lean) => {
    g.beginPath();
    g.moveTo(x0 - 46 * s, 0);
    g.bezierCurveTo(x0 - 50 * s, -120 * s, x0 + lean * 40 * s - 40 * s, -220 * s, x0 + lean * 120 * s, -260 * s);
    g.lineTo(x0 + lean * 120 * s + lean * 10 * s, -200 * s);
    g.bezierCurveTo(x0 + lean * 30 * s + 26 * s, -170 * s, x0 + 34 * s, -100 * s, x0 + 40 * s, 0);
    g.closePath();
  };
  const fill = g.createLinearGradient(0, -280 * s, 0, 0);
  fill.addColorStop(0, '#f39a8a');
  fill.addColorStop(1, '#b8566a');
  g.fillStyle = fill;
  pillar(-130 * s, 1);
  g.fill();
  pillar(130 * s, -1);
  g.fill();
  // the keystone where they meet
  g.beginPath();
  g.ellipse(0, -262 * s, 70 * s, 34 * s, 0, 0, Math.PI * 2);
  g.fill();
  // texture: pores and polyps
  g.fillStyle = 'rgba(120,40,60,0.25)';
  for (let i = 0; i < 46; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const side = i % 2 ? 1 : -1;
    const k = ((i * 37) % 100) / 100;
    const x = side * (130 - k * 110) * s + Math.cos(a) * 14 * s;
    const y = -k * 250 * s + Math.sin(a) * 10 * s;
    g.beginPath();
    g.arc(x, y, (2 + (i % 3)) * s, 0, Math.PI * 2);
    g.fill();
  }
  // soft coral tufts on top, swaying
  const tuft = (x, y, c) => {
    g.strokeStyle = c;
    g.lineWidth = 5 * s;
    g.lineCap = 'round';
    for (let k = -2; k <= 2; k++) {
      const sw = Math.sin(t * 1.4 + x * 0.01 + k) * 6 * s;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + k * 6 * s + sw * 0.5, y - 18 * s, x + k * 10 * s + sw, y - 32 * s);
      g.stroke();
    }
  };
  tuft(-40 * s, -290 * s, '#ffd36a');
  tuft(30 * s, -292 * s, '#b48cff');
  tuft(-150 * s, -120 * s, '#7fe0c0');
  tuft(150 * s, -140 * s, '#ffd36a');
  // a sea fan at its foot
  g.strokeStyle = '#8a6ad8';
  g.lineWidth = 3 * s;
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    g.moveTo(190 * s, 0);
    g.lineTo(190 * s + (k - 3) * 16 * s, -70 * s - Math.abs(k - 3) * -6 * s);
    g.stroke();
  }
}

function caveRock(g, s, t, peek, dark, mouthOnly) {
  if (!mouthOnly) {
  // a big rounded rock with mossy shoulders and a dark arched mouth at its foot
  const rock = g.createLinearGradient(0, -230 * s, 0, 0);
  rock.addColorStop(0, '#93a3b0');
  rock.addColorStop(1, '#4b5a68');
  g.fillStyle = rock;
  g.beginPath();
  g.moveTo(-200 * s, 0);
  g.bezierCurveTo(-220 * s, -150 * s, -90 * s, -250 * s, 20 * s, -236 * s);
  g.bezierCurveTo(150 * s, -226 * s, 230 * s, -120 * s, 200 * s, 0);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(110,175,95,0.6)';
  g.beginPath();
  g.ellipse(-70 * s, -214 * s, 90 * s, 26 * s, -0.2, 0, Math.PI * 2);
  g.ellipse(80 * s, -200 * s, 70 * s, 20 * s, 0.25, 0, Math.PI * 2);
  g.fill();
  }
  // the mouth (a rim of lighter stone, then the dark)
  g.fillStyle = 'rgba(150,170,180,0.55)';
  g.beginPath();
  g.moveTo(-74 * s, 0);
  g.bezierCurveTo(-78 * s, -82 * s, -36 * s, -114 * s, 0, -114 * s);
  g.bezierCurveTo(36 * s, -114 * s, 78 * s, -82 * s, 74 * s, 0);
  g.closePath();
  g.fill();
  const m = g.createRadialGradient(0, -40 * s, 0, 0, -40 * s, 90 * s);
  m.addColorStop(0, '#050d14');
  m.addColorStop(1, '#1a2a36');
  g.fillStyle = m;
  g.beginPath();
  g.moveTo(-62 * s, 0);
  g.bezierCurveTo(-66 * s, -70 * s, -30 * s, -100 * s, 0, -100 * s);
  g.bezierCurveTo(30 * s, -100 * s, 66 * s, -70 * s, 62 * s, 0);
  g.closePath();
  g.fill();
  // his eyes in the dark when he's inside (they blink)
  if (peek > 0.02) {
    const blink = Math.sin(t * 1.3) > 0.97 ? 0.15 : 1;
    g.fillStyle = `rgba(255,255,255,${0.95 * peek})`;
    for (const ex of [-14, 14]) {
      g.beginPath();
      g.ellipse(ex * s, -48 * s, 6 * s, 8 * s * blink, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // something glowing deep inside at night
  if (dark > 0.3) {
    const gl = g.createRadialGradient(10 * s, -30 * s, 0, 10 * s, -30 * s, 50 * s);
    gl.addColorStop(0, `rgba(120,255,220,${0.35 * dark})`);
    gl.addColorStop(1, 'rgba(120,255,220,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.arc(10 * s, -30 * s, 50 * s, 0, Math.PI * 2);
    g.fill();
  }
}

/** Draw something in the middle distance through the water's veil. */
function hazed(g, pg, key, w, h, x, y, u, o, draw, t = 0) {
  // drawn, tinted and blurred into a cache a few times a second; each frame is one blit
  let c = pg[key];
  if (!c || c.out.width !== w || c.out.height !== h) {
    c = pg[key] = { buf: document.createElement('canvas'), out: document.createElement('canvas'), at: -1 };
    c.buf.width = c.out.width = w;
    c.buf.height = c.out.height = h;
  }
  if (c.at < 0 || Math.abs(t - c.at) > 0.12 || c.dark !== Math.round(o.dark * 20)) {
    c.at = t;
    c.dark = Math.round(o.dark * 20);
    const b = c.buf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, w, h);
    b.translate(w / 2, h * 0.9);
    draw(b);
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-atop';
    const day = 1 - o.dark;
    b.fillStyle = `rgba(${Math.round(70 + 40 * day)},${Math.round(130 + 60 * day)},${Math.round(170 + 40 * day)},${0.3 + o.dark * 0.25})`;
    b.fillRect(0, 0, w, h);
    b.globalCompositeOperation = 'source-over';
    const q = c.out.getContext('2d');
    q.clearRect(0, 0, w, h);
    q.filter = `blur(${(1.2 * u).toFixed(1)}px)`;
    q.drawImage(c.buf, 0, 0);
    q.filter = 'none';
  }
  g.drawImage(c.out, x - w / 2, y - h * 0.9);
}


// ---------------------------------------------------------------------------------------

export function createPlayground() {
  const pg = {
    wreck: { peek: 0, peekT: 0, creak: 0 },
    chest: { open: 0, want: 0, until: 0, glint: 0 },
    vent: { k: 0, burst: 0 },
    castle: { level: loadCastle(), poke: 0 },
    bubbles: [],
    sparkles: [],
    floaters: [],
    ripples: [],
    floatAt: between(20, 60),
    events: [],
  };

  /** Where everything sits on this screen (null on the cooler, which has no room). */
  pg.layout = (L) => {
    if (L.compact) return null;
    const { W, u, groundAt } = L;
    const at = (f) => ({ x: L.X(f), y: groundAt(L.X(f)) + 10 * u });
    const wreckX = L.X(0.635);
    return {
      wreck: L.pano ? { x: W * 0.695, y: groundAt(W * 0.695) + 12 * u, s: 1.7 * u } : { x: wreckX, y: L.floorY + 30 * u, s: 1.1 * u },
      chest: at(0.418),
      vent: at(0.565),
      castle: at(0.672),
      arch: L.pano ? { x: W * 0.335, y: groundAt(W * 0.335) - 10 * u, s: 1.1 * u } : { x: L.X(0.47), y: L.floorY + 24 * u, s: 0.85 * u },
      // on the panorama the cave is part of the painted hill: only his eyes are drawn here
      cave: L.pano ? { x: W * 0.175, y: groundAt(W * 0.175) + 14 * u, s: 1.25 * u, painted: true } : { x: L.X(0.135), y: L.floorY + 4 * u, s: 0.9 * u },
    };
  };

  /** Where Drip stands to play at each one. */
  pg.spots = (L) => {
    const P = pg.layout(L);
    if (!P) return {};
    const { u } = L;
    return {
      chest: { x: P.chest.x + 92 * u, y: P.chest.y },
      vent: { x: P.vent.x, y: P.vent.y },
      castle: { x: P.castle.x - 96 * u, y: P.castle.y },
      wreck: { x: P.wreck.x - 120 * u, y: L.groundAt(P.wreck.x - 120 * u) + 10 * u },
      arch: { x: P.arch.x + 60 * u, y: L.groundAt(P.arch.x + 60 * u) + 10 * u },
      cave: { x: P.cave.x + 110 * u, y: L.groundAt(P.cave.x + 110 * u) + 10 * u },
    };
  };

  /** The way in to the wreck (the hole in its side), for his swim into the distance. */
  pg.wreckDoor = (L) => {
    const P = pg.layout(L);
    if (!P) return null;
    const { x, y, s } = P.wreck;
    const [dx, dy] = rot(-10 * s, -70 * s, -0.1);
    return { x: x + dx, y: y + dy + 30 * s, depth: 0.42 };
  };

  /** The way into the cave, and through the arch (he swims into the distance for both). */
  pg.caveDoor = (L) => {
    const P = pg.layout(L);
    return P ? { x: P.cave.x, y: P.cave.y - 10 * L.u, depth: 0.5 } : null;
  };
  pg.archDoor = (L) => {
    const P = pg.layout(L);
    return P ? { x: P.arch.x, y: P.arch.y - 120 * P.arch.s, depth: 0.6, fade: false } : null;
  };

  /** He's playing at one: open the chest, build the castle, peek from the wreck. */
  pg.play = (what, L) => {
    if (what === 'chest') {
      pg.chest.want = 1;
      pg.chest.until = performance.now() / 1000 + 4.5;
      const finds = ['Ooh, a gold coin!', 'A pearl! Pretty…', 'Treasure!', 'Just more coins. Again!', 'A tiny key… for what?'];
      return finds[Math.floor(R() * finds.length)];
    }
    if (what === 'castle') {
      pg.castle.level = clamp(pg.castle.level + 0.12, 0, 1);
      saveCastle(pg.castle.level);
      return pg.castle.level >= 1 ? 'Finished! My castle!' : ['One more tower…', 'Building!', 'Pat pat pat'][Math.floor(R() * 3)];
    }
    if (what === 'wreck') {
      pg.wreck.peekT = 0;
      return null;
    }
    return null;
  };

  /** He's inside the wreck: his face pops up at a porthole. */
  pg.inWreck = (on, where = 'wreck') => {
    pg.wreck.inside = on && where === 'wreck';
    pg.caveIn = on && where === 'cave';
  };

  pg.step = (dt, t, L, drip) => {
    const P = pg.layout(L);
    if (!P) return;
    const { u } = L;
    const now = performance.now() / 1000;
    pg.events = [];
    // the chest: lid eases open and shut; a twinkle now and then
    if (now > pg.chest.until) pg.chest.want = 0;
    pg.chest.open += (pg.chest.want - pg.chest.open) * Math.min(1, dt * (pg.chest.want ? 4 : 2));
    pg.chest.glint = Math.max(0, Math.sin(t * 0.9) - 0.96) * 25;
    // the peek: up at a porthole a second after he gets in, down before he leaves
    pg.wreck.peekT += dt;
    const want = pg.wreck.inside && pg.wreck.peekT > 1.2 ? 1 : 0;
    pg.wreck.peek += (want - pg.wreck.peek) * Math.min(1, dt * 5);
    pg.wreck.creak = Math.max(0, pg.wreck.creak - dt);
    // the vent: a steady stream, a gush when he rides it or you click it
    pg.vent.burst = Math.max(0, pg.vent.burst - dt * 0.5);
    const riding = drip && drip.riding;
    pg.vent.k = Math.max(pg.vent.burst, riding ? 1 : 0.25);
    if (R() < dt * (6 + 40 * pg.vent.k)) pg.bubbles.push({ x: P.vent.x + (R() - 0.5) * 16 * u, y: P.vent.y - 12 * u, r: between(2, 6 + 6 * pg.vent.k) * u, v: between(70, 150 + 140 * pg.vent.k) * u, ph: R() * TAU, a: 0.9 });
    for (let i = pg.bubbles.length - 1; i >= 0; i--) {
      const b = pg.bubbles[i];
      b.y -= b.v * dt;
      b.ph += dt * 4;
      b.x += Math.sin(b.ph) * 18 * u * dt;
      if (b.y < L.surfaceY + 20 * u) pg.bubbles.splice(i, 1);
    }
    // something drifts across the surface now and then (more in summer, none under ice)
    pg.floatAt -= dt;
    if (pg.floatAt <= 0 && pg.floaters.length < 2 && !L.iced) {
      pg.spawn(FLOATERS[Math.floor(R() * FLOATERS.length)], L);
      pg.floatAt = between(50, 140);
    }
    for (let i = pg.floaters.length - 1; i >= 0; i--) {
      const f = pg.floaters[i];
      f.x += f.vx * dt;
      f.bobV += (-f.bob * 30 - f.bobV * 3) * dt;
      f.bob += f.bobV * dt;
      f.spin += f.vx * dt * 0.01 + f.spinV * dt;
      f.spinV *= Math.exp(-dt * 1.5);
      f.rip -= dt;
      if (f.rip <= 0) {
        f.rip = f.type === 'boat' ? 0.35 : 1.4;
        pg.ripples.push({ x: f.x - Math.sign(f.vx) * (f.type === 'boat' ? 40 : 10) * u, r: (f.type === 'boat' ? 30 : 20) * u, a: f.type === 'boat' ? 0.55 : 0.35, v: f.type === 'boat' ? 70 : 40 });
      }
      if ((f.vx > 0 && f.x > L.W + 160 * u) || (f.vx < 0 && f.x < -160 * u)) pg.floaters.splice(i, 1);
    }
    for (let i = pg.ripples.length - 1; i >= 0; i--) {
      const r = pg.ripples[i];
      r.r += r.v * u * dt;
      r.a -= dt * 0.35;
      if (r.a <= 0) pg.ripples.splice(i, 1);
    }
    for (let i = pg.sparkles.length - 1; i >= 0; i--) {
      const p = pg.sparkles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * u * dt;
      p.a -= dt * 0.8;
      if (p.a <= 0) pg.sparkles.splice(i, 1);
    }
  };

  /** Testing (and the timer): send one drifting across. */
  pg.spawn = (what, L) => {
    const type = what === 'floater' ? FLOATERS[Math.floor(R() * FLOATERS.length)] : what;
    if (!['sandal', 'ring', 'duck', 'ball', 'boat', 'leaf'].includes(type)) return false;
    const { W, u } = L;
    const dir = R() < 0.5 ? 1 : -1;
    pg.floaters.push({ type, x: dir > 0 ? -140 * u : W + 140 * u, vx: dir * between(type === 'boat' ? 40 : 16, type === 'boat' ? 60 : 32) * u, bob: 0, bobV: 0, spin: 0, spinV: 0, ph: R() * TAU, rip: 0 });
    return true;
  };

  /** The surface: what's floating, its ripples, and its shadow down on the sand. */
  pg.drawSurface = (g, t, L, o) => {
    if (!pg.floaters.length && !pg.ripples.length) return;
    const { u } = L;
    const sy = L.surfaceY + 30 * u;
    g.save();
    // ripples spreading on the underside of the surface
    for (const r of pg.ripples) {
      g.strokeStyle = `rgba(230,250,255,${r.a})`;
      g.lineWidth = 2 * u;
      g.beginPath();
      g.ellipse(r.x, sy + 2 * u, r.r, r.r * 0.16, 0, 0, TAU);
      g.stroke();
    }
    for (const f of pg.floaters) {
      const y = sy + Math.sin(t * 1.6 + f.ph) * 3 * u + f.bob * u;
      const s = (f.type === 'boat' ? 1.7 : 1.5) * u;
      // its shadow, far below on the sand
      const gy = L.groundAt(f.x) + 6 * u;
      const sh = g.createRadialGradient(f.x, gy, 0, f.x, gy, 70 * s);
      sh.addColorStop(0, `rgba(40,60,80,${0.22 * (1 - o.dark)})`);
      sh.addColorStop(1, 'rgba(40,60,80,0)');
      g.fillStyle = sh;
      g.save();
      g.translate(f.x, gy);
      g.scale(1, 0.22);
      g.translate(-f.x, -gy);
      g.beginPath();
      g.arc(f.x, gy, 70 * s, 0, TAU);
      g.fill();
      g.restore();
      // the object: what's under the water clearly, what's above it hazy
      g.save();
      g.translate(f.x, y);
      g.scale(Math.sign(f.vx) || 1, 1);
      g.rotate(Math.sin(t * 1.2 + f.ph) * 0.06);
      g.save();
      g.beginPath();
      g.rect(-120 * s, 0, 240 * s, 120 * s);
      g.clip();
      floaterShape(g, f, s, t);
      g.restore();
      g.save();
      g.globalAlpha = 0.45;
      g.beginPath();
      g.rect(-120 * s, -120 * s, 240 * s, 120 * s);
      g.clip();
      floaterShape(g, f, s, t);
      g.restore();
      g.restore();
      // the bright meniscus where it meets the surface
      g.strokeStyle = 'rgba(240,255,255,0.7)';
      g.lineWidth = 2 * u;
      g.beginPath();
      g.ellipse(f.x, y + 1 * u, (f.type === 'boat' ? 56 : 34) * s, 4 * u, 0, 0, TAU);
      g.stroke();
    }
    g.restore();
  };

  /** The wreck, out in the distance: drawn behind the near sand, softened by the water. */
  pg.drawBack = (g, t, L, o) => {
    const P = pg.layout(L);
    if (!P) return;
    {
      const { u } = L;
      const A = P.arch;
      if (!L.pano) hazed(g, pg, 'archBuf', Math.ceil(520 * A.s), Math.ceil(400 * A.s), A.x, A.y, u, o, (b) => coralArch(b, A.s, t), t);
      pg._o = o;
    }
    const { x, y, s } = P.wreck;
    const { u } = L;
    let buf = pg.buf;
    const bw = Math.ceil(820 * s);
    const bh = Math.ceil(560 * s);
    if (!buf || buf.width !== bw || buf.height !== bh) {
      buf = pg.buf = document.createElement('canvas');
      buf.width = bw;
      buf.height = bh;
    }
    const b = buf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, bw, bh);
    b.translate(bw / 2, bh * 0.72);
    wreckBody(b, s, t, 1);
    // portholes (the lit one glows at night)
    PORTS.forEach(([px, py], i) => {
      const [rx, ry] = rot(px * s, py * s, -0.1);
      porthole(b, rx, ry, s, i === 0 ? o.dark * 0.9 : o.dark * 0.4, i === 0 ? pg.wreck.peek : 0, t);
    });
    // the water between us and it: a blue-green veil, thicker at its foot
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-atop';
    const day = 1 - o.dark;
    const haze = b.createLinearGradient(0, 0, 0, bh);
    // on the panorama the wreck sits in the middle ground, much clearer
    const hk = L.pano ? 0.35 : 1;
    haze.addColorStop(0, `rgba(${Math.round(70 + 40 * day)},${Math.round(130 + 60 * day)},${Math.round(170 + 40 * day)},${(0.34 + o.dark * 0.25) * hk + o.dark * 0.3 * (1 - hk)})`);
    haze.addColorStop(1, `rgba(${Math.round(60 + 30 * day)},${Math.round(120 + 50 * day)},${Math.round(150 + 40 * day)},${(0.5 + o.dark * 0.2) * hk + o.dark * 0.3 * (1 - hk)})`);
    b.fillStyle = haze;
    b.fillRect(0, 0, bw, bh);
    b.globalCompositeOperation = 'source-over';
    g.save();
    if (!L.pano) g.filter = `blur(${(1.2 * u).toFixed(1)}px)`;
    g.drawImage(buf, x - bw / 2, y - bh * 0.72);
    g.filter = 'none';
    // a lantern glow through the porthole at night, and his face crisp in it when he peeks
    if (pg.wreck.peek > 0.05) {
      const [px, py] = PORTS[0];
      const [rx, ry] = rot(px * s, py * s, -0.1);
      porthole(g, x + rx, y + ry, s, o.dark * 0.9, pg.wreck.peek, t);
    }
    g.restore();
  };

  /** The chest, vent and castle on the near sand, and their bubbles and sparkles. */
  pg.drawFloor = (g, t, L) => {
    {
      const P = pg.layout(L);
      if (P) {
      const { u } = L;
      const C = P.cave;
      pg.cavePeek = (pg.cavePeek || 0) + ((pg.caveIn ? 1 : 0) - (pg.cavePeek || 0)) * 0.08;
      if (!C.painted) hazed(g, pg, 'caveBuf', Math.ceil(480 * C.s), Math.ceil(300 * C.s), C.x, C.y, u, pg._o || { dark: 0 }, (b) => caveRock(b, C.s, t, 0, (pg._o ? pg._o.dark : 0), true), t);
      // his eyes in the cave mouth, crisp (they're bright)
      if (pg.cavePeek > 0.02) {
        g.save();
        g.translate(C.x, C.y);
        const blink = Math.sin(t * 1.3) > 0.97 ? 0.15 : 1;
        g.fillStyle = `rgba(255,255,255,${0.95 * pg.cavePeek})`;
        for (const ex of [-14, 14]) {
          g.beginPath();
          g.ellipse(ex * C.s, -48 * C.s, 6 * C.s, 8 * C.s * blink, 0, 0, TAU);
          g.fill();
        }
        g.restore();
      }
      }
    }
    const P = pg.layout(L);
    if (!P) return;
    const { u } = L;
    chest(g, P.chest.x, P.chest.y - 6 * u, 0.85 * u, pg.chest.open, t, pg.chest.glint);
    vent(g, P.vent.x, P.vent.y - 4 * u, 0.85 * u, t, pg.vent.k);
    castle(g, P.castle.x, P.castle.y - 4 * u, 0.85 * u * (1 - pg.castle.poke * 0.04), pg.castle.level, t);
    pg.castle.poke = Math.max(0, pg.castle.poke - 0.05);
  };

  pg.drawMid = (g, t, L) => {
    const { u } = L;
    g.save();
    g.lineWidth = 1.6 * u;
    for (const b of pg.bubbles) {
      g.strokeStyle = 'rgba(220,250,255,0.75)';
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, TAU);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath();
      g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'lighter';
    for (const p of pg.sparkles) {
      g.fillStyle = `rgba(255,230,140,${p.a})`;
      g.beginPath();
      g.arc(p.x, p.y, 3 * u, 0, TAU);
      g.fill();
    }
    g.restore();
  };

  /** A click: true if it touched one of them. */
  pg.touch = (x, y, L) => {
    const P = pg.layout(L);
    if (!P) return null;
    const { u } = L;
    for (const f of pg.floaters) {
      if (Math.abs(x - f.x) < 60 * u && Math.abs(y - (L.surfaceY + 30 * u)) < 70 * u) {
        f.bobV = 60;
        f.spinV = 4;
        f.vx *= 1.6;
        pg.ripples.push({ x: f.x, r: 20 * u, a: 0.7, v: 90 });
        return 'floater';
      }
    }
    const near = (p, rx, ry, oy = 0) => Math.abs(x - p.x) < rx * u && Math.abs(y - (p.y + oy * u)) < ry * u;
    if (near(P.chest, 60, 50, -36)) {
      pg.chest.want = 1;
      pg.chest.until = performance.now() / 1000 + 2.5;
      for (let k = 0; k < 18; k++) pg.sparkles.push({ x: P.chest.x + (R() - 0.5) * 60 * u, y: P.chest.y - 60 * u, vx: (R() - 0.5) * 120 * u, vy: -between(60, 160) * u, a: 1 });
      return 'chest';
    }
    if (near(P.vent, 70, 34, -12)) {
      pg.vent.burst = 1;
      return 'vent';
    }
    if (near(P.castle, 70, 70, -40)) {
      pg.castle.poke = 1;
      return 'castle';
    }
    if (Math.abs(x - P.cave.x) < 190 * P.cave.s && y > P.cave.y - 230 * P.cave.s && y < P.cave.y) {
      for (let k = 0; k < 8; k++) pg.bubbles.push({ x: P.cave.x + (R() - 0.5) * 60 * u, y: P.cave.y - 60 * u, r: between(2, 5) * u, v: between(50, 120) * u, ph: R() * TAU, a: 0.9 });
      return 'cave';
    }
    if (Math.abs(x - P.arch.x) < 200 * P.arch.s && y > P.arch.y - 300 * P.arch.s && y < P.arch.y) {
      for (let k = 0; k < 8; k++) pg.sparkles.push({ x: P.arch.x + (R() - 0.5) * 200 * u, y: P.arch.y - 260 * u, vx: (R() - 0.5) * 60 * u, vy: between(-40, 10) * u, a: 1 });
      return 'arch';
    }
    const { x: wx, y: wy, s } = P.wreck;
    if (Math.abs(x - wx) < 340 * s && y > wy - 300 * s && y < wy + 20 * s) {
      pg.wreck.creak = 1.5;
      for (let k = 0; k < 10; k++) pg.bubbles.push({ x: wx + (R() - 0.5) * 300 * s, y: wy - 120 * s, r: between(2, 5) * u, v: between(50, 120) * u, ph: R() * TAU, a: 0.9 });
      return 'wreck';
    }
    return null;
  };

  return pg;
}
