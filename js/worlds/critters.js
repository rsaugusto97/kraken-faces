// More residents for the panorama: an octopus living in the crystal cave, a moray eel in
// the coral shelf, starfish creeping over the sand, and a ray that glides low over the
// floor now and then, stirring up the sand. Each one notices Drip and reacts to a click.

import { TAU, clamp } from '../util.js';
import { ZONES } from './panorama.js';

const R = Math.random;
const between = (a, b) => a + R() * (b - a);

export function createCritters() {
  const oc = { out: 0, want: 0, t: 6, hue: 0, ink: [], x: 0, curl: 0, wave: 0 };
  const eel = { out: 0, want: 0, t: 4, bite: 0 };
  const stars = [];
  let ray = null;
  let rayAt = between(40, 90);
  const puffs = [];

  const C = {
    /** Test panel: bring one out now. */
    show(what, L) {
      if (what === 'octopus') (oc.want = 1), (oc.t = 30);
      if (what === 'eel') (eel.want = 1), (eel.t = 20);
      if (what === 'ray') rayAt = 0;
    },
    step(dt, t, L, drip) {
      const { W, u, groundAt: gy } = L;
      const dx = drip && drip.visible ? drip.x : -1e5;
      // --- octopus: peeks out of the cave, sometimes climbs out onto the sand for a bit
      const cave = W * ZONES.cave;
      oc.t -= dt;
      if (oc.t <= 0) {
        oc.want = oc.want > 0 ? 0 : R() < 0.5 ? 0.5 : 1;
        oc.t = oc.want ? between(10, 25) : between(8, 20);
      }
      const shy = Math.abs(dx - cave) < 160 * u && drip.moving;
      const want = shy ? 0 : oc.want;
      oc.out += (want - oc.out) * Math.min(1, dt * (want < oc.out ? 2.5 : 0.6));
      oc.hue = Math.max(0, oc.hue - dt * 0.3);
      oc.wave += dt;
      for (const p of oc.ink) {
        p.r += 30 * u * dt;
        p.a -= dt * 0.25;
        p.y -= 6 * u * dt;
      }
      oc.ink = oc.ink.filter((p) => p.a > 0);
      // --- eel: leans out of its hole in the shelf, gapes, and pulls back
      eel.t -= dt;
      if (eel.t <= 0) {
        eel.want = eel.want > 0 ? 0 : between(0.5, 1);
        eel.t = eel.want ? between(6, 14) : between(5, 12);
      }
      const ex = W * 0.272;
      const eWant = Math.abs(dx - ex) < 140 * u ? 0.15 : eel.want;
      eel.out += (eWant - eel.out) * Math.min(1, dt * 1.2);
      eel.bite = Math.max(0, eel.bite - dt);
      // --- starfish: a few, creeping very slowly
      if (!stars.length) {
        for (const f of [0.43, 0.58, 0.66, 0.79, 0.86]) {
          stars.push({ x: W * f, d: between(0.15, 0.7), a: R() * TAU, vx: between(-1.5, 1.5) * u, col: ['#ff8a5c', '#ff6f91', '#ffb84d', '#c48cff'][Math.floor(R() * 4)], flip: 0, s: between(0.8, 1.2) });
        }
      }
      for (const s of stars) {
        s.x += s.vx * dt;
        s.a += s.vx * 0.002 * dt;
        s.flip = Math.max(0, s.flip - dt * 0.8);
      }
      // --- the ray: glides low across the whole floor, now and then
      rayAt -= dt;
      if (!ray && rayAt <= 0) {
        const dir = R() < 0.5 ? 1 : -1;
        ray = { x: dir > 0 ? -200 * u : W + 200 * u, dir, d: between(0.1, 0.4), ph: 0 };
      }
      if (ray) {
        ray.x += ray.dir * 70 * u * dt;
        ray.ph += dt;
        // it skims the sand: little puffs behind it
        if (R() < dt * 6) puffs.push({ x: ray.x - ray.dir * 60 * u, y: 0, d: ray.d, r: 6 * u, a: 0.5 });
        if ((ray.dir > 0 && ray.x > W + 220 * u) || (ray.dir < 0 && ray.x < -220 * u)) {
          ray = null;
          rayAt = between(90, 200);
        }
      }
      for (const p of puffs) {
        p.r += 20 * u * dt;
        p.a -= dt * 0.4;
      }
      for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].a <= 0) puffs.splice(i, 1);
    },

    /** On the floor (behind Drip): starfish, the ray and its sand puffs. */
    drawFloor(g, t, L, o) {
      const { H, u, groundAt: gy } = L;
      const yOf = (x, d) => gy(x) + 18 * u + d * (H - gy(x) - 40 * u);
      for (const p of puffs) {
        const y = yOf(p.x, p.d);
        g.fillStyle = `rgba(250,235,205,${p.a})`;
        g.beginPath();
        g.ellipse(p.x, y - 4 * u, p.r, p.r * 0.45, 0, 0, TAU);
        g.fill();
      }
      for (const s of stars) {
        const y = yOf(s.x, s.d);
        const k = (1.3 + s.d * 1.6) * s.s * u;
        g.save();
        g.translate(s.x, y);
        g.scale(1, 0.55 + s.flip * 0.3);
        g.rotate(s.a + Math.sin(t * 0.3 + s.x) * 0.05);
        g.fillStyle = 'rgba(120,80,40,0.25)';
        star(g, 2 * k, 3 * k, 15 * k);
        g.fill();
        g.fillStyle = s.col;
        star(g, 0, 0, 15 * k, s.flip ? Math.sin(t * 8) * 0.15 * s.flip : 0);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.45)';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU - Math.PI / 2;
          for (let j = 1; j < 4; j++) {
            g.beginPath();
            g.arc(Math.cos(a) * j * 3.6 * k, Math.sin(a) * j * 3.6 * k, 1.1 * k, 0, TAU);
            g.fill();
          }
        }
        g.restore();
      }
      if (ray) {
        const y = yOf(ray.x, ray.d) - 30 * u;
        const k = (1.6 + ray.d) * u;
        const flap = Math.sin(ray.ph * 2.2);
        // its shadow on the sand
        g.fillStyle = 'rgba(40,60,70,0.22)';
        g.beginPath();
        g.ellipse(ray.x, y + 30 * u, 70 * k, 12 * k, 0, 0, TAU);
        g.fill();
        g.save();
        g.translate(ray.x, y);
        g.scale(ray.dir, 1);
        const rg = g.createLinearGradient(0, -20 * k, 0, 20 * k);
        rg.addColorStop(0, '#a7c4cf');
        rg.addColorStop(1, '#5f8796');
        g.fillStyle = rg;
        g.beginPath();
        g.moveTo(60 * k, 0);
        g.quadraticCurveTo(20 * k, -22 * k - flap * 10 * k, -40 * k, -30 * k - flap * 14 * k);
        g.quadraticCurveTo(-30 * k, 0, -40 * k, 30 * k + flap * 14 * k);
        g.quadraticCurveTo(20 * k, 22 * k + flap * 10 * k, 60 * k, 0);
        g.fill();
        g.strokeStyle = '#5f8796';
        g.lineWidth = 3 * k;
        g.beginPath();
        g.moveTo(-36 * k, 0);
        g.quadraticCurveTo(-80 * k, Math.sin(ray.ph * 3) * 6 * k, -110 * k, Math.sin(ray.ph * 3 + 1) * 10 * k);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.arc(-10 * k + (i % 3) * 14 * k, (i < 3 ? -8 : 8) * k, 2.4 * k, 0, TAU);
          g.fill();
        }
        g.fillStyle = '#16303a';
        g.beginPath();
        g.arc(40 * k, -6 * k, 2.4 * k, 0, TAU);
        g.arc(40 * k, 6 * k, 2.4 * k, 0, TAU);
        g.fill();
        g.restore();
      }
    },

    /** In the middle ground: the octopus in the cave mouth, the eel in the shelf. */
    drawMid(g, t, L, o) {
      const { W, u, groundAt: gy } = L;
      // octopus
      {
        const cx = W * ZONES.cave;
        const base = gy(cx) + 14 * u;
        const k = 2 * u;
        const out = oc.out;
        if (out > 0.02) {
          const x = cx + out * 40 * k;
          const y = base - 20 * k - out * 26 * k;
          const hue = oc.hue;
          const body = hue > 0 ? `rgb(${Math.round(240 - 40 * hue)},${Math.round(120 + 90 * hue)},${Math.round(150 + 80 * hue)})` : '#f07896';
          // tentacles
          g.strokeStyle = body;
          g.lineCap = 'round';
          for (let i = 0; i < 6; i++) {
            const a0 = (i / 5 - 0.5) * 1.8;
            g.lineWidth = (7 - Math.abs(i - 2.5)) * k;
            g.beginPath();
            g.moveTo(x + Math.sin(a0) * 12 * k, y + 10 * k);
            const curl = Math.sin(oc.wave * 1.3 + i) * 10 * k;
            g.bezierCurveTo(x + Math.sin(a0) * 26 * k, y + 26 * k, x + Math.sin(a0) * 34 * k + curl, y + 30 * k, x + Math.sin(a0) * 40 * k + curl * 1.4, y + 22 * k + Math.cos(oc.wave + i) * 6 * k);
            g.stroke();
          }
          // head
          const hg = g.createRadialGradient(x - 8 * k, y - 18 * k, 2 * k, x, y - 8 * k, 26 * k);
          hg.addColorStop(0, '#ffc2d2');
          hg.addColorStop(1, body);
          g.fillStyle = hg;
          g.beginPath();
          g.ellipse(x, y - 8 * k, 20 * k, 24 * k, 0, 0, TAU);
          g.fill();
          // eyes, looking at Drip or you
          for (const ex of [-8, 8]) {
            g.fillStyle = '#fff';
            g.beginPath();
            g.ellipse(x + ex * k, y - 2 * k, 5 * k, 6 * k, 0, 0, TAU);
            g.fill();
            g.fillStyle = '#1b2333';
            g.beginPath();
            g.arc(x + ex * k + 1.5 * k, y - 1 * k, 2.6 * k, 0, TAU);
            g.fill();
          }
        }
        for (const p of oc.ink) {
          g.fillStyle = `rgba(30,20,50,${p.a})`;
          g.beginPath();
          g.arc(p.x, p.y, p.r, 0, TAU);
          g.fill();
        }
      }
      // eel
      {
        const ex = W * 0.272;
        const base = gy(ex) - 40 * u;
        const k = 1.8 * u;
        const out = eel.out;
        if (out > 0.03) {
          // its hole
          g.fillStyle = '#10202a';
          g.beginPath();
          g.ellipse(ex, base, 13 * k, 10 * k, 0, 0, TAU);
          g.fill();
          const len = out * 46 * k;
          const sway = Math.sin(t * 1.4) * 6 * k * out;
          g.strokeStyle = '#6aa04a';
          g.lineWidth = 16 * k;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(ex, base);
          g.quadraticCurveTo(ex + 6 * k + sway * 0.5, base - len * 0.5, ex + 2 * k + sway, base - len);
          g.stroke();
          g.strokeStyle = 'rgba(30,60,20,0.35)';
          g.lineWidth = 2 * k;
          for (let i = 0; i < 4; i++) {
            g.beginPath();
            g.arc(ex + sway * (i / 4) + 3 * k, base - len * (0.2 + i * 0.2), 2 * k, 0, TAU);
            g.stroke();
          }
          // head and gaping mouth
          const hx = ex + 2 * k + sway;
          const hy = base - len;
          const gape = (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.4 + eel.bite;
          g.fillStyle = '#7bb35a';
          g.beginPath();
          g.ellipse(hx + 6 * k, hy - 2 * k, 13 * k, 9 * k, -0.2, 0, TAU);
          g.fill();
          g.fillStyle = '#3a1a22';
          g.beginPath();
          g.moveTo(hx + 8 * k, hy + 1 * k);
          g.lineTo(hx + 20 * k, hy - 1 * k - gape * 6 * k);
          g.lineTo(hx + 20 * k, hy + 3 * k + gape * 4 * k);
          g.fill();
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(hx + 8 * k, hy - 6 * k, 3 * k, 0, TAU);
          g.fill();
          g.fillStyle = '#111';
          g.beginPath();
          g.arc(hx + 9 * k, hy - 6 * k, 1.5 * k, 0, TAU);
          g.fill();
        }
      }
    },

    /** A click: returns a name if a critter took it. */
    touch(x, y, L) {
      const { W, u, H, groundAt: gy } = L;
      const cx = W * ZONES.cave;
      const base = gy(cx) + 14 * u;
      const k = 2 * u;
      if (oc.out > 0.2 && Math.hypot(x - (cx + oc.out * 40 * k), y - (base - 30 * k - oc.out * 26 * k)) < 40 * k) {
        // startled: flushes pale, puffs a little ink and darts back in
        oc.hue = 1;
        for (let i = 0; i < 6; i++) oc.ink.push({ x: x + (R() - 0.5) * 30 * u, y: y + (R() - 0.5) * 20 * u, r: between(8, 16) * u, a: 0.5 });
        oc.want = 0;
        oc.t = between(6, 12);
        return 'octopus';
      }
      const ex = W * 0.272;
      if (eel.out > 0.2 && Math.abs(x - ex) < 30 * u && y < gy(ex) && y > gy(ex) - 120 * u) {
        eel.bite = 0.6;
        eel.want = 0;
        eel.t = between(4, 8);
        return 'eel';
      }
      for (const s of stars) {
        const sy = gy(s.x) + 18 * u + s.d * (H - gy(s.x) - 40 * u);
        if (Math.hypot(x - s.x, y - sy) < 26 * u) {
          s.flip = 1;
          s.vx = -s.vx || 1.5 * u;
          return 'starfish';
        }
      }
      return null;
    },
  };
  return C;
}

function star(g, x, y, r, wig = 0) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2 + (i % 2 ? 0 : wig);
    const rr = i % 2 ? r * 0.42 : r;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath();
}
