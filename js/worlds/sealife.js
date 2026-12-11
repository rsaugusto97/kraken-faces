/**
 * The water world's residents. They live their own lives on their own clocks,
 * and they notice Drip: the crab hides when he bounds over, the puffer puffs up
 * if he gets too close, the turtle waves on its way past, the seahorse is shy.
 *
 * createSeaLife({ demo }) -> { step(dt, t, L, drip, o), drawMid(g, t, L, o), drawFloor(g, t, L, o), events, lookAt }
 */
import { TAU, clamp } from '../util.js';

const R = Math.random;
const between = (a, b) => a + R() * (b - a);

function eye(g, x, y, r, look = [0, 0], blink = 0) {
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(x, y, r, r * (1 - blink * 0.9), 0, 0, TAU);
  g.fill();
  if (blink > 0.6) return;
  g.fillStyle = '#132038';
  g.beginPath();
  g.arc(x + look[0] * r * 0.3, y + look[1] * r * 0.3, r * 0.62, 0, TAU);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(x + look[0] * r * 0.3 - r * 0.22, y + look[1] * r * 0.3 - r * 0.25, r * 0.22, 0, TAU);
  g.fill();
}

function blush(g, x, y, r) {
  g.fillStyle = 'rgba(255,120,150,0.45)';
  g.beginPath();
  g.ellipse(x, y, r, r * 0.6, 0, 0, TAU);
  g.fill();
}

// ---------- drawings ----------

/** A chubby crab. hide 0..1 sinks it into its burrow; snap 0..1 opens a claw; wave lifts one claw. */
export function crab(g, x, y, s, t, o) {
  const { walking = false, snap = 0, hide = 0, wave = 0, look = [0, 0], blink = 0 } = o;
  g.save();
  g.translate(x, y);
  // only what's above the sand shows
  g.beginPath();
  g.rect(-90 * s, -120 * s, 180 * s, 120 * s);
  g.clip();
  g.translate(0, hide * 60 * s);
  g.scale(s, s);
  const step = walking ? Math.sin(t * 18) : 0;
  // legs
  g.strokeStyle = '#d24a3a';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const k = (i % 2 ? step : -step) * 5;
      g.beginPath();
      g.moveTo(side * 18, -10 + i * 4);
      g.lineTo(side * (34 + i * 3), -22 + i * 5 + k);
      g.lineTo(side * (42 + i * 5), 0);
      g.stroke();
    }
  }
  // claws
  for (const side of [-1, 1]) {
    const lift = side === 1 ? wave : 0;
    g.save();
    g.translate(side * 30, -30 - lift * 26);
    g.rotate(side * (0.2 + lift * 0.8 + Math.sin(t * 9) * lift * 0.25));
    g.strokeStyle = '#d24a3a';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-side * 8, 14 + lift * 20);
    g.lineTo(0, 4);
    g.stroke();
    const cg = g.createRadialGradient(-3, -4, 1, 0, 0, 15);
    cg.addColorStop(0, '#ff9a80');
    cg.addColorStop(1, '#d9483a');
    g.fillStyle = cg;
    g.beginPath();
    g.ellipse(0, -6, 12, 10, 0, 0, TAU);
    g.fill();
    // pincer
    const open = (side === 1 ? Math.max(snap, wave * 0.6) : snap) * 0.5;
    g.fillStyle = '#ff8468';
    g.beginPath();
    g.moveTo(side * 2, -12);
    g.quadraticCurveTo(side * 12, -26 - open * 14, side * 4, -22 - open * 10);
    g.quadraticCurveTo(side * 1, -18, side * 2, -12);
    g.fill();
    g.restore();
  }
  // shell
  const sg = g.createRadialGradient(-8, -26, 3, 0, -14, 34);
  sg.addColorStop(0, '#ffb39a');
  sg.addColorStop(0.55, '#f0644b');
  sg.addColorStop(1, '#c23a30');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(-30, -6);
  g.bezierCurveTo(-34, -30, -14, -38, 0, -38);
  g.bezierCurveTo(14, -38, 34, -30, 30, -6);
  g.quadraticCurveTo(0, 2, -30, -6);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.ellipse(-10, -28, 9, 4, -0.3, 0, TAU);
  g.fill();
  // eyes on stalks
  g.strokeStyle = '#d24a3a';
  g.lineWidth = 4;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 7, -34);
    g.lineTo(side * 10, -48);
    g.stroke();
    eye(g, side * 10, -52, 7, look, blink);
  }
  blush(g, -16, -16, 5);
  blush(g, 16, -16, 5);
  g.strokeStyle = '#7a1e1e';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, -18, 5, 0.2, Math.PI - 0.2);
  g.stroke();
  g.restore();
}

/** A sea turtle gliding: rounded shell with soft plates, a friendly face. */
export function turtle(g, x, y, s, dir, t, waveA = 0) {
  g.save();
  g.translate(x, y);
  g.scale(dir * s, s);
  g.rotate(Math.sin(t * 0.6) * 0.04);
  const paddle = Math.sin(t * 1.6);
  const skin = '#8fd1a0';
  const skinD = '#5fae7e';
  const flip = (fx, fy, a, len, w) => {
    g.save();
    g.translate(fx, fy);
    g.rotate(a);
    const fg = g.createLinearGradient(0, 0, len, 0);
    fg.addColorStop(0, skinD);
    fg.addColorStop(1, skin);
    g.fillStyle = fg;
    g.beginPath();
    g.ellipse(len / 2, 0, len / 2, w, 0, 0, TAU);
    g.fill();
    g.restore();
  };
  flip(-40, 20, 2.5 + paddle * 0.25, 30, 9);
  flip(-40, -20, -2.5 - paddle * 0.25, 30, 9);
  flip(26, 26, 0.9 - paddle * 0.5 - waveA * 0.8, 62, 14);
  flip(26, -26, -0.9 + paddle * 0.5, 62, 14);
  // head
  const hg = g.createRadialGradient(70, -8, 3, 66, -2, 26);
  hg.addColorStop(0, '#b6ebbf');
  hg.addColorStop(1, skinD);
  g.fillStyle = hg;
  g.beginPath();
  g.ellipse(66, -2, 26, 20, 0, 0, TAU);
  g.fill();
  eye(g, 76, -8, 6, [1, 0], Math.max(0, Math.sin(t * 0.7) - 0.97) * 30);
  blush(g, 72, 4, 5);
  g.strokeStyle = '#2d5d40';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(82, 0, 5, 0.3, Math.PI * 0.8);
  g.stroke();
  // shell
  const sg = g.createRadialGradient(-10, -18, 6, 0, 0, 62);
  sg.addColorStop(0, '#f2d79a');
  sg.addColorStop(0.5, '#c9a062');
  sg.addColorStop(1, '#8a6a3c');
  g.fillStyle = sg;
  g.beginPath();
  g.ellipse(0, 0, 58, 42, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#7a5a30';
  g.lineWidth = 3;
  g.stroke();
  // soft plates
  g.fillStyle = 'rgba(255,240,200,0.28)';
  for (const [px, py, pr] of [[0, 0, 16], [-28, -14, 11], [28, -14, 11], [-28, 14, 11], [28, 14, 11], [0, -26, 9], [0, 26, 9]]) {
    g.beginPath();
    g.ellipse(px, py, pr * 1.15, pr * 0.9, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.beginPath();
  g.ellipse(-16, -22, 18, 6, -0.25, 0, TAU);
  g.fill();
  g.restore();
}

/** A seahorse: curled tail, snout, fluttering back fin. */
export function seahorse(g, x, y, s, dir, t, blink = 0) {
  g.save();
  g.translate(x, y);
  g.scale(dir * s, s);
  g.rotate(Math.sin(t * 0.9) * 0.06);
  const body = '#ffb648';
  const bodyD = '#e0862a';
  // tail curl
  g.strokeStyle = bodyD;
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(-2, 30);
  g.bezierCurveTo(-8, 56, 12, 70, 18, 58);
  g.bezierCurveTo(22, 48, 10, 46, 10, 54);
  g.stroke();
  // fin
  g.fillStyle = 'rgba(255,230,170,0.8)';
  g.save();
  g.translate(-14, 2);
  g.rotate(Math.sin(t * 12) * 0.2);
  g.beginPath();
  g.ellipse(-8, 0, 10, 14, 0.3, 0, TAU);
  g.fill();
  g.restore();
  // body
  const bg = g.createLinearGradient(-14, -30, 16, 30);
  bg.addColorStop(0, '#ffd88a');
  bg.addColorStop(1, bodyD);
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(-4, -34);
  g.bezierCurveTo(16, -36, 20, -8, 14, 10);
  g.bezierCurveTo(10, 26, 4, 36, -4, 34);
  g.bezierCurveTo(-16, 26, -14, 4, -10, -10);
  g.bezierCurveTo(-16, -20, -14, -32, -4, -34);
  g.fill();
  // belly ridges
  g.strokeStyle = 'rgba(255,240,200,0.7)';
  g.lineWidth = 2;
  for (let k = 0; k < 5; k++) {
    g.beginPath();
    g.moveTo(6 + k * 0.5, -6 + k * 7);
    g.lineTo(14 - k, -5 + k * 7);
    g.stroke();
  }
  // snout and crown
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(8, -30, 22, 9, 4);
  g.fill();
  g.beginPath();
  g.moveTo(-8, -32);
  g.lineTo(-4, -44);
  g.lineTo(2, -34);
  g.fill();
  eye(g, 2, -26, 6, [1, 0], blink);
  blush(g, 0, -16, 4);
  g.restore();
}

/** A puffer: small and round, or puffed into a spiky ball. */
export function puffer(g, x, y, s, dir, t, puff, asleep = false) {
  g.save();
  g.translate(x, y);
  g.scale(dir * s, s);
  const r = 20 + puff * 16;
  // tail and fins
  g.fillStyle = '#e6b44a';
  g.save();
  g.translate(-r, 0);
  g.rotate(Math.sin(t * 10) * 0.3);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-14, -9);
  g.lineTo(-14, 9);
  g.closePath();
  g.fill();
  g.restore();
  if (puff > 0.05) {
    g.strokeStyle = '#d8a040';
    g.lineWidth = 2.5;
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      g.lineTo(Math.cos(a) * (r + 8 * puff), Math.sin(a) * (r + 8 * puff));
      g.stroke();
    }
  }
  const pg = g.createRadialGradient(-r * 0.3, -r * 0.4, 2, 0, 0, r);
  pg.addColorStop(0, '#fff6c8');
  pg.addColorStop(0.6, '#ffd768');
  pg.addColorStop(1, '#e2a83c');
  g.fillStyle = pg;
  g.beginPath();
  g.ellipse(0, 0, r, r * (0.85 + puff * 0.15), 0, 0, TAU);
  g.fill();
  // belly and spots
  g.fillStyle = 'rgba(255,255,240,0.8)';
  g.beginPath();
  g.ellipse(2, r * 0.45, r * 0.7, r * 0.35, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = 'rgba(160,110,40,0.45)';
  for (const [sx, sy] of [[-8, -10], [-14, 2], [-2, -16], [-18, -6]]) {
    g.beginPath();
    g.arc(sx * (r / 20), sy * (r / 20), 2.2, 0, TAU);
    g.fill();
  }
  eye(g, r * 0.45, -r * 0.2, 6 + puff * 2, [1, 0], asleep ? 1 : 0);
  if (asleep) {
    g.strokeStyle = '#7a5020';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(r * 0.45, -r * 0.22, 5, 0.2, Math.PI - 0.2);
    g.stroke();
  }
  g.fillStyle = '#c06030';
  g.beginPath();
  if (puff > 0.3) g.ellipse(r * 0.85, r * 0.12, 3, 4, 0, 0, TAU);
  else g.arc(r * 0.82, r * 0.12, 2.5, 0, TAU);
  g.fill();
  blush(g, r * 0.3, r * 0.15, 4);
  g.restore();
}

/** A soft jellyfish that glows more at night. */
export function jelly(g, x, y, s, t, ph, glowA, a = 1) {
  const pulse = 1 + Math.sin(t * 2 + ph) * 0.1;
  g.save();
  g.translate(x, y);
  g.globalAlpha = a;
  const gl = g.createRadialGradient(0, 0, 0, 0, 0, s * 70);
  gl.addColorStop(0, `rgba(210,150,255,${0.35 * glowA})`);
  gl.addColorStop(1, 'rgba(210,150,255,0)');
  g.fillStyle = gl;
  g.fillRect(-s * 70, -s * 70, s * 140, s * 140);
  g.strokeStyle = 'rgba(240,210,255,0.6)';
  g.lineWidth = 2 * s;
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const bx = (k - 2) * 8 * s;
    g.beginPath();
    g.moveTo(bx, 6 * s);
    for (let i = 1; i <= 8; i++) g.lineTo(bx + Math.sin(t * 2 + i * 0.8 + k) * 4 * s, 6 * s + i * 8 * s);
    g.stroke();
  }
  const bg = g.createRadialGradient(-6 * s, -10 * s, 2 * s, 0, 0, 28 * s);
  bg.addColorStop(0, 'rgba(255,235,255,0.95)');
  bg.addColorStop(1, 'rgba(200,140,250,0.7)');
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(0, 0, 26 * s * pulse, 20 * s / pulse, 0, Math.PI, TAU);
  g.quadraticCurveTo(0, 10 * s, -26 * s * pulse, 0);
  g.fill();
  eye(g, -7 * s, -6 * s, 3.2 * s);
  eye(g, 7 * s, -6 * s, 3.2 * s);
  blush(g, -12 * s, 0, 3 * s);
  blush(g, 12 * s, 0, 3 * s);
  g.restore();
}

// ---------- the residents' lives ----------

export function createSeaLife({ demo = false } = {}) {
  const life = { events: [], lookAt: null };
  const D = demo ? 0.12 : 1; // demo compresses waiting times
  const cr = { state: 'hidden', timer: between(20, 50) * D, x: 0, tx: 0, hide: 1, snap: 0, wave: 0, walking: false, dir: 1, trips: 0, waved: false, look: [0, 0] };
  let tu = null;
  let turtleAt = between(60, 150) * D;
  const pf = { x: 0, y: 0, vx: 1, puff: 0, cool: 0, init: false };
  const sh = { dir: -1, rise: 0 };
  const jellies = [];
  const grains = []; // sand kicked up by the crab's digging
  let jellyAt = between(10, 40) * D;

  life.step = (dt, t, L, drip, o) => {
    const { W, H, u } = L;
    life.events = life.pending || [];
    life.pending = [];
    life.lookAt = null;
    const gy = L.groundAt;
    const home = L.X(0.225);
    const dx = drip && drip.visible ? drip.x : -1e5;
    const near = (x, r) => Math.abs(x - dx) < r * u;
    const dripMoving = drip && drip.moving;

    // --- crab: a burrow by the left boulders
    cr.timer -= dt;
    cr.walking = false;
    cr.snap = Math.max(0, cr.snap - dt * 2);
    if (cr.state === 'hidden') {
      cr.x = home;
      cr.hide = Math.min(1, cr.hide + dt * 3);
      if (o.dark > 0.6) cr.timer = Math.max(cr.timer, 5);
      if (cr.timer <= 0 && !near(home, 220)) {
        cr.state = 'peek';
        cr.timer = 1.8;
      }
    } else if (cr.state === 'peek') {
      cr.hide += (0.55 - cr.hide) * Math.min(1, dt * 4);
      cr.look = [Math.sin(t * 2), 0];
      if (near(home, 200) && dripMoving) cr.state = 'hidden', cr.timer = between(8, 20) * D;
      else if (cr.timer <= 0) {
        cr.state = 'walk';
        cr.tx = L.X(between(0.27, 0.44));
        if (L.spots && L.spots.bed && Math.abs(cr.tx - L.spots.bed.x) < 150 * u) cr.tx = L.spots.bed.x + 170 * u;
        cr.trips = 1 + Math.floor(R() * 2);
      }
    } else if (cr.state === 'walk' || cr.state === 'home') {
      cr.hide = Math.max(0, cr.hide - dt * 3);
      if (o.dark > 0.6) cr.state = 'home';
      const target = cr.state === 'home' ? home : cr.tx;
      const v = (cr.state === 'home' && cr.scared ? 260 : 70) * u;
      const d = target - cr.x;
      cr.walking = true;
      cr.x += Math.sign(d) * Math.min(Math.abs(d), v * dt);
      if (Math.abs(d) < 2) {
        if (cr.state === 'home') {
          cr.state = 'hidden';
          cr.scared = false;
          cr.timer = between(25, 70) * D;
        } else {
          cr.state = 'forage';
          cr.timer = between(3, 6);
        }
      }
    } else if (cr.state === 'forage') {
      cr.hide = 0;
      if (Math.sin(t * 5) > 0.7) cr.snap = 1;
      cr.look = [0, 1];
      // say hello if Drip is standing nearby
      if (near(cr.x, 260) && !dripMoving && !cr.waved) {
        cr.state = 'wave';
        cr.timer = 2.2;
        cr.waved = true;
        life.events.push('wave');
      } else if (cr.timer <= 0 || o.dark > 0.6) {
        cr.trips -= 1;
        if (o.dark > 0.6) cr.trips = 0;
        if (cr.trips > 0) {
          cr.state = 'walk';
          cr.tx = clamp(cr.x + between(-160, 160) * u, L.X(0.26), L.X(0.45));
          if (L.spots && L.spots.bed && Math.abs(cr.tx - L.spots.bed.x) < 150 * u) cr.tx = L.spots.bed.x + Math.sign(cr.tx - L.spots.bed.x || 1) * 170 * u;
        } else cr.state = 'home';
      }
    } else if (cr.state === 'wave') {
      cr.wave = Math.min(1, cr.wave + dt * 4);
      cr.look = [Math.sign(dx - cr.x), -0.3];
      if (cr.timer <= 0) {
        cr.state = 'forage';
        cr.timer = 2;
      }
    }
    if (cr.state !== 'wave') cr.wave = Math.max(0, cr.wave - dt * 3);
    // scared by a bounding Drip
    if ((cr.state === 'walk' || cr.state === 'forage') && dripMoving && near(cr.x, 150)) {
      cr.state = 'home';
      cr.scared = true;
    }
    // the clam is in the crab's way: it digs in, scuttles under the sand (a little
    // travelling mound), and pops out the other side
    const bed = L.spots && L.spots.bed;
    const out = cr.state === 'walk' || cr.state === 'home' || cr.state === 'forage' || cr.state === 'wave';
    // the clam is 300 wide: under it the crab is fully down, and it digs in over 60 before
    const edge = bed ? Math.abs(cr.x - bed.x) - 175 * u : 1e9;
    const digWant = out ? clamp(1 - edge / (60 * u)) : 0;
    if (cr.state === 'forage' && Math.sin(t * 0.7 + cr.trips) > 0.93) cr.nibble = 1; // digs for a snack now and then
    cr.nibble = Math.max(0, (cr.nibble || 0) - dt * 0.5);
    const dig = Math.max(digWant, cr.nibble * 0.55);
    if (dig > (cr.dig || 0) + 0.05 && R() < dt * 30) grains.push({ x: cr.x + (R() - 0.5) * 30 * u, y: gy(cr.x) + 10 * u, vx: (R() - 0.5) * 90 * u, vy: -between(40, 110) * u, a: 0.8 });
    if (digWant > 0.6 && cr.walking && R() < dt * 14) grains.push({ x: cr.x + (R() - 0.5) * 24 * u, y: gy(cr.x) + 8 * u, vx: (R() - 0.5) * 60 * u, vy: -between(20, 60) * u, a: 0.6 });
    // sand thrown up whenever it goes in or out of the sand (its burrow, or digging under)
    const sunk = Math.max(cr.hide, dig);
    const dS = sunk - (cr.prevSunk ?? sunk);
    cr.prevSunk = sunk;
    if (Math.abs(dS) > 0.004 && cr.state !== 'hidden') {
      const gx = cr.state === 'peek' || cr.hide > 0.3 ? home : cr.x;
      const n = Math.min(6, Math.ceil(Math.abs(dS) * 90));
      for (let k = 0; k < n; k++) grains.push({ x: gx + (R() - 0.5) * 44 * u, y: gy(gx) + 12 * u, vx: (R() - 0.5) * 140 * u, vy: -between(50, 150) * u, a: 0.85 });
    }
    cr.dig = dig;
    for (let i = grains.length - 1; i >= 0; i--) {
      const q = grains[i];
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += 200 * u * dt;
      q.a -= dt * 1.2;
      if (q.a <= 0) grains.splice(i, 1);
    }
    if (cr.state !== 'hidden' && cr.hide < 0.9) {
      cr.y = gy(cr.x) + 14 * u;
      if (near(cr.x, 500)) life.lookAt = { x: cr.x, y: cr.y - 30 * u, pri: 2 };
    }
    if (cr.state === 'hidden') cr.waved = cr.waved && R() > dt * 0.01;

    // --- turtle: drifts across now and then, and waves at Drip on the way
    turtleAt -= dt;
    if (!tu && turtleAt <= 0 && o.dark < 0.6) {
      const dir = R() < 0.5 ? 1 : -1;
      tu = { dir, x: dir > 0 ? -200 * u : W + 200 * u, y: H * between(0.22, 0.36), waved: false, wave: 0 };
    }
    if (tu) {
      tu.x += tu.dir * 55 * u * dt;
      tu.yy = tu.y + Math.sin(t * 0.5) * 14 * u;
      if (!tu.waved && Math.abs(tu.x - dx) < 200 * u) {
        tu.waved = true;
        tu.wave = 1;
        life.events.push('wave');
      }
      tu.wave = Math.max(0, tu.wave - dt * 0.6);
      if (Math.abs(tu.x - dx) < 700 * u) life.lookAt = { x: tu.x, y: tu.yy, pri: 3 };
      if ((tu.dir > 0 && tu.x > W + 220 * u) || (tu.dir < 0 && tu.x < -220 * u)) {
        tu = null;
        turtleAt = between(120, 300) * D;
      }
    }

    // --- puffer: pootles about low in the water, puffs up if Drip comes bounding at it
    if (!pf.init) {
      Object.assign(pf, { x: L.X(0.58), y: H * 0.6, vx: 1, init: true });
    }
    const asleep = o.dark > 0.6;
    pf.sleep = (pf.sleep || 0) + ((asleep ? 1 : 0) - (pf.sleep || 0)) * Math.min(1, dt * 0.5);
    pf.x += pf.vx * 22 * u * dt * (1 - pf.puff) * (1 - pf.sleep);
    if (pf.x > L.X(0.68)) pf.vx = -1;
    if (pf.x < L.X(0.34)) pf.vx = 1;
    // turns round smoothly (narrowing through side-on) instead of snapping
    pf.face = (pf.face ?? pf.vx) + (pf.vx - (pf.face ?? pf.vx)) * Math.min(1, dt * 3);
    pf.yy = pf.y + (gy(pf.x) - 30 * u - pf.y) * pf.sleep + Math.sin(t * 0.8) * 16 * u * (1 - pf.sleep * 0.8);
    pf.cool -= dt;
    if (dripMoving && Math.hypot(pf.x - dx, pf.yy - (drip.headY || 0)) < 230 * u && pf.cool <= 0) {
      pf.puffT = 3.2;
      pf.cool = 9;
      life.events.push('surprise');
    }
    pf.puffT = Math.max(0, (pf.puffT || 0) - dt);
    const want = pf.puffT > 0 ? 1 : 0;
    pf.puff += (want - pf.puff) * Math.min(1, dt * (want ? 9 : 1.5));
    if (pf.puff > 0.3) life.lookAt = life.lookAt && life.lookAt.pri > 1 ? life.lookAt : { x: pf.x, y: pf.yy, pri: 1 };

    // --- seahorse: drifts from kelp stalk to kelp stalk, upright, fins whirring; turns
    // shyly away when Drip comes near; poked, it curls up pink and then darts to another stalk
    if (sh.x == null) Object.assign(sh, { x: L.X(0.705), tx: L.X(0.705), y: H * 0.5, ty: H * 0.5, timer: between(6, 14), curl: 0, blush: 0 });
    sh.timer -= dt;
    if (sh.timer <= 0) {
      sh.tx = L.X([0.66, 0.69, 0.705, 0.725, 0.75][Math.floor(R() * 5)]);
      sh.ty = H * between(0.36, 0.56);
      sh.timer = between(8, 18);
    }
    sh.curl = Math.max(0, sh.curl - dt * 0.45);
    sh.blush = Math.max(0, sh.blush - dt * 0.3);
    const v = sh.curl > 0.4 ? 0 : sh.curl > 0.05 ? 3 : 1;
    sh.x += (sh.tx - sh.x) * Math.min(1, dt * 0.35 * v);
    sh.y += (sh.ty - sh.y) * Math.min(1, dt * 0.3 * v);
    const shy = near(sh.x, 260);
    const moveDir = Math.abs(sh.tx - sh.x) > 8 * u ? Math.sign(sh.tx - sh.x) : 0;
    const wantDir = moveDir || (shy ? Math.sign(sh.x - dx) || 1 : Math.sign(dx - sh.x) || -1);
    sh.dir += (wantDir - sh.dir) * Math.min(1, dt * 3);
    sh.rise += ((shy ? 1 : 0) - sh.rise) * Math.min(1, dt * 0.8);

    // --- jellies: more come out as it gets dark, rising slowly and fading at the top
    jellyAt -= dt;
    const maxJ = o.dark > 0.5 ? 4 : 1;
    if (jellyAt <= 0 && jellies.length < maxJ) {
      jellies.push({ x: W * between(0.08, 0.92), y: H * 0.8, s: between(0.8, 1.2) * u, ph: R() * TAU, a: 0 });
      jellyAt = between(25, 60) * D * (o.dark > 0.5 ? 0.4 : 1);
    }
    for (let i = jellies.length - 1; i >= 0; i--) {
      const j = jellies[i];
      j.y -= (10 + Math.max(0, Math.sin(t * 2 + j.ph)) * 18) * u * dt;
      j.x += Math.sin(t * 0.3 + j.ph) * 6 * u * dt;
      j.a = Math.min(1, j.a + dt * 0.4) * clamp((j.y - H * 0.05) / (H * 0.15));
      if (j.y < H * 0.05) jellies.splice(i, 1);
    }
  };

  /** Testing: bring one out now. */
  life.spawn = (what) => {
    if (what === 'turtle') {
      turtleAt = 0;
      return true;
    }
    if (what === 'crab') {
      cr.state = 'peek';
      cr.timer = 1;
      return true;
    }
    if (what === 'jelly') {
      jellyAt = 0;
      return true;
    }
    return false;
  };

  /** A click at (x, y): the crab, puffer, turtle or seahorse reacts. True if it hit one. */
  life.touch = (x, y, L) => {
    const { W, H, u } = L;
    if (cr.state !== 'hidden' && cr.hide < 0.8 && Math.hypot(x - cr.x, y - (cr.y - 20 * u)) < 70 * u) {
      // poked: a snap of the claws, then off home in a hurry
      cr.snap = 1;
      cr.state = 'home';
      cr.scared = true;
      (life.pending ||= []).push('surprise');
      return true;
    }
    if (cr.state === 'hidden' && Math.hypot(x - L.X(0.225), y - (L.groundAt(L.X(0.225)) + 10 * u)) < 60 * u) {
      // a knock on the burrow: it peeks out to see who's there
      cr.state = 'peek';
      cr.timer = 2.5;
      return true;
    }
    if (pf.init && Math.hypot(x - pf.x, y - pf.yy) < 70 * u) {
      pf.puffT = 3.2;
      pf.cool = 2;
      (life.pending ||= []).push('surprise');
      return true;
    }
    if (tu && Math.hypot(x - tu.x, y - tu.yy) < 110 * u) {
      tu.wave = 1;
      (life.pending ||= []).push('wave');
      return true;
    }
    const shx = (sh.x ?? L.X(0.705)) + 26 * u;
    const shy0 = (sh.y ?? H * 0.5) - sh.rise * 40 * u;
    if (Math.abs(x - shx) < 55 * u && Math.abs(y - shy0) < 110 * u) {
      // shy: blushes, backs off and up away from you, then later drifts to another stalk
      const away = Math.sign(shx - x) || 1;
      sh.tx = sh.x + away * 110 * u;
      sh.ty = sh.y - 50 * u;
      sh.curl = 0.3; // (a quick move, see v below)
      sh.blush = 1;
      sh.timer = 6;
      sh.dir = away;
      return true;
    }
    return false;
  };

  life.drawMid = (g, t, L, o) => {
    const { W, H, u } = L;
    for (const j of jellies) jelly(g, j.x, j.y, j.s, t, j.ph, 0.3 + o.dark, j.a * 0.9);
    if (tu) turtle(g, tu.x, tu.yy, 1.15 * u, tu.dir, t, tu.wave);
    {
      const sx = (sh.x ?? L.X(0.705)) + 26 * u;
      const sy = (sh.y ?? H * 0.5) - sh.rise * 40 * u + Math.sin(t * 0.7) * 6 * u;
      // drawn into its own little sprite, so the blush tints only the seahorse
      const c = sh.curl || 0;
      const sp = (sh.sprite ||= document.createElement('canvas'));
      const half = Math.ceil(110 * u);
      if (sp.width !== half * 2) {
        sp.width = half * 2;
        sp.height = half * 2;
      }
      const b = sp.getContext('2d');
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.clearRect(0, 0, sp.width, sp.height);
      b.translate(half, half);
      // a little startled bob while it's shy
      b.rotate(Math.sin(t * 3) * 0.05 * sh.blush);
      // it turns by narrowing through side-on, never by snapping to a mirror image
      const face = clamp(sh.dir, -1, 1);
      b.scale(Math.abs(face) < 0.25 ? 0.25 * Math.sign(face || 1) : face, 1);
      seahorse(b, 0, 0, 1.4 * u, 1, t, o.dark > 0.6 ? 1 : Math.max(0, Math.sin(t * 0.5) - 0.97) * 30);
      if (sh.blush > 0.02) {
        b.setTransform(1, 0, 0, 1, 0, 0);
        b.globalCompositeOperation = 'source-atop';
        b.fillStyle = `rgba(255,130,170,${0.3 * sh.blush})`;
        b.fillRect(0, 0, sp.width, sp.height);
        b.globalCompositeOperation = 'source-over';
      }
      g.drawImage(sp, sx - half, sy - half);
    }
    puffer(g, pf.x, pf.yy, 1.5 * u, Math.abs(pf.face ?? pf.vx) < 0.2 ? 0.2 * Math.sign(pf.face || 1) : pf.face ?? pf.vx, t, pf.puff, pf.sleep > 0.5);
  };

  life.drawFloor = (g, t, L) => {
    const { u } = L;
    const gy = L.groundAt;
    const hx = L.X(0.225);
    // the burrow
    const by = gy(hx) + 16 * u;
    g.fillStyle = 'rgba(90,60,35,0.55)';
    g.beginPath();
    g.ellipse(hx, by, 30 * u, 8 * u, 0, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255,245,220,0.6)';
    g.lineWidth = 2.5 * u;
    g.beginPath();
    g.ellipse(hx, by + 1.5 * u, 32 * u, 9 * u, 0, 0.15, Math.PI - 0.15);
    g.stroke();
    const dig = cr.dig || 0;
    const hide = Math.max(cr.hide, dig);
    if (hide < 0.98) {
      const y = cr.state === 'hidden' || cr.state === 'peek' ? by + 2 * u : cr.y;
      crab(g, cr.x, y, 1.3 * u, t, { walking: cr.walking, snap: cr.snap, hide, wave: cr.wave, look: cr.look, blink: Math.max(0, Math.sin(t * 0.8 + 1) - 0.97) * 30 });
    }
    // a lip of sand in front of it while it's half in, so it comes up out of the sand
    // instead of out of a hard line
    if (hide > 0.04 && hide < 0.97) {
      const lx = cr.state === 'hidden' || cr.state === 'peek' ? hx : cr.x;
      const ly = cr.state === 'hidden' || cr.state === 'peek' ? by + 2 * u : cr.y;
      const lw = 58 * u;
      const lh = (10 + 8 * Math.sin(hide * Math.PI)) * u;
      const lg = g.createRadialGradient(lx, ly, 0, lx, ly, lw);
      lg.addColorStop(0, 'rgba(250,228,186,0.98)');
      lg.addColorStop(0.75, 'rgba(232,204,156,0.9)');
      lg.addColorStop(1, 'rgba(232,204,156,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.ellipse(lx, ly + 2 * u, lw, lh, 0, Math.PI, TAU);
      g.ellipse(lx, ly + 2 * u, lw * 0.9, lh * 0.35, 0, 0, Math.PI);
      g.fill();
      g.fillStyle = 'rgba(150,115,70,0.25)';
      g.beginPath();
      g.ellipse(lx, ly - lh * 0.55, lw * 0.5, lh * 0.18, 0, 0, TAU);
      g.fill();
    }
    if (dig > 0.3 && cr.state !== 'hidden') {
      // the mound it pushes along under the sand
      const my = gy(cr.x) + 14 * u;
      const mw = 46 * u * dig;
      const mg = g.createRadialGradient(cr.x, my, 0, cr.x, my, mw);
      mg.addColorStop(0, `rgba(255,236,196,${0.9 * dig})`);
      mg.addColorStop(0.7, `rgba(226,196,146,${0.7 * dig})`);
      mg.addColorStop(1, 'rgba(226,196,146,0)');
      g.fillStyle = mg;
      g.beginPath();
      g.ellipse(cr.x, my, mw, mw * 0.36, 0, Math.PI, TAU);
      g.fill();
      g.fillStyle = `rgba(120,90,55,${0.25 * dig})`;
      g.beginPath();
      g.ellipse(cr.x, my + 1 * u, mw * 0.9, mw * 0.1, 0, 0, TAU);
      g.fill();
    }
    for (const q of grains) {
      g.fillStyle = `rgba(236,210,165,${q.a})`;
      g.beginPath();
      g.arc(q.x, q.y, 2.6 * u, 0, TAU);
      g.fill();
    }
  };

  return life;
}
