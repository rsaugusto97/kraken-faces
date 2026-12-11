// A school of little silver fish that behaves like one: each fish steers by its neighbours
// (stay close, line up, don't bump), the whole school follows a slowly wandering lead, and
// it bursts apart from Drip or a poke and flows back together. Their sides flash as they
// turn, and the school sometimes balls up and swirls.

import { TAU, clamp } from '../util.js';

const R = Math.random;

export function createSchool(n = 56) {
  const fish = [];
  let lead = null;
  let swirl = 0;
  let swirlAt = 20 + R() * 30;
  let fright = null; // { x, y, k }

  const school = {
    fish,
    /** Bring them over to (x, y) for a while (Drip calling them). */
    call(x, y, secs = 20) {
      if (!lead) return;
      lead.tx = x;
      lead.ty = y;
      lead.t = secs;
      lead.called = secs;
    },
    /** Scare them from (x, y): a poke, a splash, Drip barging through. */
    scare(x, y, k = 1) {
      fright = { x, y, k };
    },
    step(dt, L, { drip, cursor, current = () => 0, dark = 0, hide = 0 } = {}) {
      const { W, H, u } = L;
      dt = Math.min(dt, 1 / 20);
      if (!fish.length) {
        const cx = W * (0.3 + R() * 0.4);
        const cy = H * 0.32;
        lead = { x: cx, y: cy, tx: cx, ty: cy, t: 0 };
        for (let i = 0; i < n; i++) {
          const a = R() * TAU;
          fish.push({ x: cx + Math.cos(a) * 80 * u * R(), y: cy + Math.sin(a) * 40 * u * R(), vx: 60 * u, vy: 0, z: 0.65 + R() * 0.35, ph: R() * TAU, flash: 0, head: 0 });
        }
      }
      // the lead wanders between open water spots, low at night, hiding under rough weather
      lead.t -= dt;
      if (lead.t <= 0) {
        lead.tx = W * (0.12 + R() * 0.76);
        lead.ty = H * (0.18 + R() * 0.32 + dark * 0.15 + hide * 0.2);
        lead.t = 8 + R() * 14;
      }
      const pull = lead.called > 0 ? 0.6 : 0.18;
      lead.called = Math.max(0, (lead.called || 0) - dt);
      lead.x += (lead.tx - lead.x) * Math.min(1, dt * pull);
      lead.y += (lead.ty - lead.y) * Math.min(1, dt * pull);
      // now and then they ball up and swirl around their centre
      swirlAt -= dt;
      if (swirlAt <= 0) {
        swirl = swirl > 0 ? 0 : 1;
        swirlAt = swirl ? 8 + R() * 8 : 25 + R() * 40;
      }
      const near = 52 * u;
      const view = 150 * u;
      const maxV = 190 * u;
      for (const f of fish) {
        let cx = 0;
        let cy = 0;
        let ax = 0;
        let ay = 0;
        let sx = 0;
        let sy = 0;
        let cnt = 0;
        for (const o of fish) {
          if (o === f) continue;
          const dx = o.x - f.x;
          const dy = o.y - f.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > view * view) continue;
          cnt++;
          cx += o.x;
          cy += o.y;
          ax += o.vx;
          ay += o.vy;
          if (d2 < near * near) {
            const d = Math.sqrt(d2) || 1;
            sx -= (dx / d) * (near - d);
            sy -= (dy / d) * (near - d);
          }
        }
        let fx = 0;
        let fy = 0;
        if (cnt) {
          fx += (cx / cnt - f.x) * 1.6 + (ax / cnt - f.vx) * 1.1 + sx * 5;
          fy += (cy / cnt - f.y) * 1.6 + (ay / cnt - f.vy) * 1.1 + sy * 5;
        }
        // each has a mind of its own: a little wander, so the school never sets into a grid
        {
          f.wa = (f.wa ?? R() * TAU) + (R() - 0.5) * dt * 6;
          fx += Math.cos(f.wa) * 22 * u;
          fy += Math.sin(f.wa) * 16 * u;
        }
        // toward the lead (or around it, when swirling)
        const lx = lead.x - f.x;
        const ly = lead.y - f.y;
        const ld = Math.hypot(lx, ly) || 1;
        fx += (lx / ld) * 60 * u * (swirl ? 0.6 : 1) * Math.min(1, ld / (200 * u));
        fy += (ly / ld) * 60 * u * (swirl ? 0.6 : 1) * Math.min(1, ld / (200 * u));
        if (swirl) {
          fx += (-ly / ld) * 160 * u;
          fy += (lx / ld) * 160 * u;
        }
        // away from Drip, a poke, the mouse when it's swept through them
        const flee = (x, y, r, k) => {
          const dx = f.x - x;
          const dy = f.y - y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < r) {
            const p = (1 - d / r) * k;
            fx += (dx / d) * 2600 * u * p;
            fy += (dy / d) * 2600 * u * p;
            f.flash = Math.min(1, Math.max(f.flash, p));
          }
        };
        if (drip && drip.visible) flee(drip.x, drip.y - 150 * u, (lead.called > 0 ? 120 : 230) * u, drip.moving ? 1.2 : lead.called > 0 ? 0.15 : 0.4);
        if (cursor && cursor.speed > 400 * u) flee(cursor.x, cursor.y, 170 * u, 1);
        if (fright) flee(fright.x, fright.y, 320 * u * fright.k, 1.6);
        // stay in the water: off the sand, under the surface, on screen
        const floor = L.groundAt(f.x) - 90 * u;
        if (f.y > floor) fy -= (f.y - floor) * 8;
        if (f.y < L.surfaceY + 80 * u) fy += (L.surfaceY + 80 * u - f.y) * 8;
        if (f.x < 40 * u) fx += (40 * u - f.x) * 4;
        if (f.x > W - 40 * u) fx -= (f.x - (W - 40 * u)) * 4;
        f.vx += fx * dt + current(f.x) * 30 * u * dt;
        f.vy += fy * dt;
        const v = Math.hypot(f.vx, f.vy);
        const top = maxV * (1 + clamp(f.flash) * 1.2);
        if (v > top) {
          f.vx *= top / v;
          f.vy *= top / v;
        }
        if (v < 30 * u) {
          f.vx *= (30 * u) / (v || 1);
          f.vy *= (30 * u) / (v || 1);
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        // the side flashes silver as the fish turns
        const head = Math.atan2(f.vy, f.vx);
        let dh = head - f.head;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        f.head += dh * Math.min(1, dt * 8);
        // (bounded and per second: it used to add up every frame, and at a high refresh rate the
        // fish ended up racing about)
        f.flash = clamp(Math.max(0, f.flash - dt * 1.4) + Math.min(0.6, Math.abs(dh) * 0.8) * dt * 6);
        f.ph += dt * (6 + v / (20 * u));
      }
      fright = null;
    },
    draw(g, t, L, o) {
      const { u } = L;
      const day = 1 - o.dark;
      g.save();
      for (const f of fish) {
        const s = f.z * u * 1.7;
        g.save();
        g.translate(f.x, f.y);
        g.rotate(f.head);
        // facing left or right, never upside down
        if (Math.cos(f.head) < 0) g.scale(1, -1);
        const wag = Math.sin(f.ph) * 0.35;
        const fl = clamp(f.flash);
        const body = `rgb(${Math.round(110 + 120 * fl)},${Math.round(160 + 90 * fl)},${Math.round(200 + 50 * fl)})`;
        g.globalAlpha = (0.55 + 0.45 * f.z) * (0.45 + 0.55 * day);
        g.fillStyle = body;
        g.beginPath();
        g.moveTo(15 * s, 0);
        g.quadraticCurveTo(6 * s, -5.2 * s, -8 * s, -1.6 * s);
        g.lineTo(-11 * s, 0);
        g.lineTo(-8 * s, 1.6 * s);
        g.quadraticCurveTo(6 * s, 5.2 * s, 15 * s, 0);
        g.fill();
        // tail
        g.beginPath();
        g.moveTo(-10 * s, 0);
        g.lineTo(-17 * s, -5 * s + wag * 6 * s);
        g.lineTo(-15.5 * s, wag * 4 * s);
        g.lineTo(-17 * s, 5 * s + wag * 6 * s);
        g.closePath();
        g.fill();
        // a blue back and a bright stripe
        g.fillStyle = 'rgba(40,90,150,0.55)';
        g.beginPath();
        g.moveTo(14 * s, -0.5 * s);
        g.quadraticCurveTo(5 * s, -5 * s, -9 * s, -1.4 * s);
        g.quadraticCurveTo(3 * s, -2.2 * s, 14 * s, -0.5 * s);
        g.fill();
        g.strokeStyle = `rgba(255,255,255,${0.35 + 0.5 * fl})`;
        g.lineWidth = 1.1 * s;
        g.beginPath();
        g.moveTo(11 * s, 0.6 * s);
        g.lineTo(-8 * s, 0.4 * s);
        g.stroke();
        // eye
        g.fillStyle = '#10233a';
        g.beginPath();
        g.arc(10 * s, -0.8 * s, 1.3 * s, 0, TAU);
        g.fill();
        g.restore();
        // a glint when the light catches a turning fish
        if (fl > 0.45 && day > 0.2) {
          g.globalAlpha = (fl - 0.45) * 1.6 * day;
          g.fillStyle = 'rgba(255,255,255,0.9)';
          g.beginPath();
          g.arc(f.x, f.y, 2.2 * s, 0, TAU);
          g.fill();
        }
      }
      g.restore();
    },
  };
  return school;
}
