// How Drip gets around a desktop world: down the pipe and out of its mouth, hopping
// between spots, and back up the pipe when he heads for the cooler. Used by the desktop
// (desk.js) and the mockups, so both move him the same way.
//
// Phases: off (not here) -> tube (sliding down the pipe) -> pop (out of the mouth, falling
// to the sand) -> walk (hopping to a spot) -> here (at the spot) ... -> walk to the hatch
// -> dive (into the pipe's mouth) -> up (back up the pipe) -> off.

import { clamp } from '../util.js';
import { createHopper, createJelly } from '../motion.js';
import { createLiquid } from './liquid.js';

const TUBE = 1.25;
const POP = 0.9;
const HOP = 0.42;
const easeIn = (p) => p * p;
const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

/**
 * His shadow on the sand: a soft pool of shade plus a darker contact shadow right under
 * him. It stays on the ground when he hops (shrinking and softening as he rises), widens
 * when he squashes, and leans away from the sun, longer when the sun is low. At night it's
 * a faint blue moon shadow.
 */
export function shadow(g, D, L, sx = 1) {
  const u = L.u;
  const floorY = L.groundAt ? L.groundAt(D.x) + 10 * u : L.ground;
  const lift = Math.max(0, floorY - D.y);
  const k = clamp(1 - lift / (220 * u)); // 1 on the ground, 0 high up
  const light = L.light || { sunX: 0.5, dawnK: 0, eveK: 0 };
  const dark = L.o ? L.o.dark : 0;
  const day = 1 - dark;
  const low = clamp((light.dawnK || 0) + (light.eveK || 0)); // low sun: long shadows
  const away = clamp((D.x / L.W - (light.sunX ?? 0.5)) * 2, -1, 1) * day;
  const dx = away * (14 + 40 * low) * u;
  const len = 1 + low * 0.5 * Math.abs(away) * day;
  const col = dark > 0.5 ? '40,55,110' : '95,70,45';
  g.save();
  g.globalCompositeOperation = 'multiply';
  // the soft pool
  const w = (112 + lift * 0.25 / u) * u * sx * len;
  g.save();
  g.translate(D.x + dx * (0.6 + 0.4 * k), floorY + 7 * u);
  g.scale(w, w * 0.17 / len);
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  const a = (0.5 * (0.35 + 0.65 * day) + 0.12 * dark) * (0.3 + 0.7 * k);
  pool.addColorStop(0, `rgba(${col},${a})`);
  pool.addColorStop(0.55, `rgba(${col},${a * 0.6})`);
  pool.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = pool;
  g.beginPath();
  g.arc(0, 0, 1, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // the contact shadow: tight and dark where he touches the sand, gone as soon as he lifts
  const c = k * k * k;
  if (c > 0.02) {
    g.save();
    g.translate(D.x + dx * 0.15, floorY + 5 * u);
    const cw = 84 * u * sx;
    g.scale(cw, cw * 0.14);
    const core = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    core.addColorStop(0, `rgba(${col},${0.75 * c * (0.5 + 0.5 * day)})`);
    core.addColorStop(0.6, `rgba(${col},${0.4 * c * (0.5 + 0.5 * day)})`);
    core.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = core;
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.restore();
}

export function createWalker() {
  const jelly = createJelly();
  const liquid = createLiquid();
  let hopper = null;
  const D = { phase: 'off', x: 0, y: 0, facing: 1, target: 'middle', flyP: 0, tubeT: 0, hop: null, vx: 0, rest: 1, landed: false, impact: 0, arrivedAt: 0 };

  const walker = {
    D,
    jelly,
    liquid,
    get here() {
      return D.phase === 'here' || D.phase === 'walk' || D.phase === 'held' || D.phase === 'fly' || D.phase === 'swim' || D.phase === 'inside' || D.phase === 'ride';
    },
    get visible() {
      return (walker.here && D.phase !== 'inside') || D.phase === 'pop' || D.phase === 'dive';
    },
    /** Off into the distance (the wreck) or riding the vent: not touchable, no props. */
    get busy() {
      return D.phase === 'swim' || D.phase === 'inside' || D.phase === 'ride';
    },
    get inside() {
      return D.phase === 'inside';
    },
    /**
     * Swim off into the distance to `to` = { x, y, depth } (smaller with distance), stay
     * out of sight for `stay` seconds, then swim back to where he was.
     */
    visit(to, stay = 6) {
      if (D.phase !== 'here') return false;
      D.phase = 'swim';
      D.swim = { from: { x: D.x, y: D.y, depth: 1 }, to, p: 0, dur: 2.4, stay, back: false };
      jelly.impulse(1.6);
      return true;
    },
    /** Hop onto the vent and let the bubbles carry him up; he sinks back down after. */
    ride() {
      if (D.phase !== 'here') return false;
      D.phase = 'ride';
      D.rideT = 0;
      D.rideX = D.x;
      D.vy = -60;
      jelly.impulse(2);
      return true;
    },
    get held() {
      return D.phase === 'held';
    },
    get flying() {
      return D.phase === 'fly';
    },
    /** Is (x, y) on him? */
    hits(x, y, L) {
      if (!walker.here || walker.busy) return false;
      const S = L.scale;
      return Math.abs(x - D.x) < 150 * S && y > D.y - 340 * S && y < D.y + 20 * S;
    },
    /** Picked up by the mouse at (x, y): he hangs from where you caught him. */
    grab(x, y) {
      if (!walker.here || walker.busy) return false;
      if (hopper) hopper.cancel?.();
      D.phase = 'held';
      D.grabDX = D.x - x;
      D.grabDY = D.y - y;
      D.px = x;
      D.py = y;
      D.vx = 0;
      D.vy = 0;
      D.hop = null;
      jelly.impulse(2.2);
      return true;
    },
    /** Where the mouse is while he's held. */
    drag(x, y) {
      D.px = x;
      D.py = y;
    },
    /** Let go: he keeps the throw's speed and sinks back to the sand. */
    release() {
      if (D.phase !== 'held') return;
      D.phase = 'fly';
      D.flyT = 0;
    },
    /** Put him somewhere straight away (no trip). */
    place(L, spot) {
      const s = L.spots[spot] || L.spots.middle;
      Object.assign(D, { phase: 'here', x: s.x, y: s.y, target: spot });
    },
    /** Send him to a spot (he walks there), or tell him to come or go: want = 'here' | 'gone'. */
    step(dt, L, world, { want = 'here', spot = 'middle' } = {}) {
      const s = L.spots;
      const u = L.u;
      D.landed = false;
      D.impact = 0;
      D.rest = 1;
      if (D.phase !== 'held' && D.phase !== 'fly') D.vx *= 0.8;
      let travel = null;
      if (!hopper) hopper = createHopper({ height: 46 * u, secs: HOP });

      // decisions
      if (want === 'here' && D.phase === 'off') {
        D.phase = 'tube';
        D.tubeT = 0;
      }
      if (D.phase === 'held') {
        // follows the mouse on a soft spring, wobbling and swinging as he goes
        const tx = D.px + D.grabDX * 0.6;
        const ty = Math.min(D.py + D.grabDY * 0.6, (L.groundAt ? L.groundAt(D.x) : L.ground) + 10 * u);
        const ax = (tx - D.x) * 90 - D.vx * 12;
        const ay = (ty - D.y) * 90 - D.vy * 12;
        D.vx += ax * dt;
        D.vy += ay * dt;
        D.x += D.vx * dt;
        D.y += D.vy * dt;
        D.rest = 1.06; // hanging pulls him a little taller (0 would squash him flat)
        if (Math.abs(D.vx) > 30 * u) D.facing = Math.sign(D.vx);
        return null;
      }
      if (D.phase === 'swim') {
        const w = D.swim;
        w.p += dt / w.dur;
        const p = clamp(w.p);
        const e = easeInOut(p);
        const a = w.back ? w.to : w.from;
        const b = w.back ? w.from : w.to;
        D.x = a.x + (b.x - a.x) * e;
        D.y = a.y + (b.y - a.y) * e - Math.sin(p * Math.PI) * 140 * u;
        D.depth = a.depth + (b.depth - a.depth) * e;
        // fading into the dark hole on the way in, out of it on the way back
        D.alpha = w.to.fade === false ? 1 : w.back ? clamp(p / 0.2) : clamp((1 - p) / 0.2);
        D.vx = ((b.x - a.x) / w.dur) * 0.5;
        if (Math.abs(b.x - a.x) > 4) D.facing = Math.sign(b.x - a.x);
        D.rest = 1;
        if (p >= 1) {
          if (w.back) {
            D.phase = 'walk';
            D.depth = 1;
            D.alpha = 1;
            D.landed = true;
            D.impact = 0.5;
            jelly.impulse(-2);
          } else {
            D.phase = 'inside';
            D.insideT = w.stay;
          }
        }
        return null;
      }
      if (D.phase === 'inside') {
        D.insideT -= dt;
        if (D.insideT <= 0) {
          D.phase = 'swim';
          D.swim.back = true;
          D.swim.p = 0;
        }
        return null;
      }
      if (D.phase === 'ride') {
        // up the column of bubbles, wobbling and slowly turning, then let go
        D.rideT += dt;
        D.vy += (-170 * u - D.vy) * Math.min(1, dt * 2);
        D.y += D.vy * dt;
        D.x = D.rideX + Math.sin(D.rideT * 2.4) * 18 * u;
        D.vx = Math.cos(D.rideT * 2.4) * 40 * u;
        if (Math.sin(D.rideT * 2.4) > 0.98) D.facing = -D.facing;
        D.rest = 1;
        if (D.rideT > 3.4 || D.y < L.surfaceY + 320 * u) {
          D.phase = 'fly';
          D.flyT = 0;
          D.vy = -40 * u;
          D.vx = (Math.random() - 0.5) * 120 * u;
        }
        return null;
      }
      if (D.phase === 'fly') {
        // thrown: water drag slows him, a gentle sink pulls him down, the walls bounce him
        D.flyT += dt;
        const floor = (L.groundAt ? L.groundAt(D.x) : L.ground) + 10 * u;
        // tossed hard enough upward, he leaps right out through the surface and falls back in
        const top = L.surfaceY + 240 * u; // his feet when his head reaches the surface
        if (!D.breach && D.y < top + 30 * u && D.vy < -500 * u) {
          D.breach = true;
          if (world.splash) world.splash(D.x, L, 1);
          liquid.splash(D, L.scale, 0.8);
        }
        if (D.breach) {
          // in the air: real gravity, no water drag
          D.vy += 2600 * u * dt;
          D.x += D.vx * dt;
          D.y += D.vy * dt;
          if (D.vy > 0 && D.y > top) {
            // back in with a splash; the water slows him hard
            D.breach = false;
            D.vy *= 0.35;
            D.vx *= 0.6;
            if (world.splash) world.splash(D.x, L, 1.3);
            liquid.splash(D, L.scale, 1);
            jelly.impulse(-2.6);
          }
          if (D.x < 90 * u) (D.x = 90 * u), (D.vx = Math.abs(D.vx) * 0.5);
          if (D.x > L.W - 90 * u) (D.x = L.W - 90 * u), (D.vx = -Math.abs(D.vx) * 0.5);
          return null;
        }
        D.vy += 900 * u * dt;
        const drag = Math.exp(-dt * 1.6);
        D.vx *= drag;
        D.vy *= drag;
        D.x += D.vx * dt;
        D.y += D.vy * dt;
        D.rest = 1;
        const m = 90 * u;
        if (D.x < m) (D.x = m), (D.vx = Math.abs(D.vx) * 0.5), jelly.nudge(2), liquid.slosh(40);
        if (D.x > L.W - m) (D.x = L.W - m), (D.vx = -Math.abs(D.vx) * 0.5), jelly.nudge(-2), liquid.slosh(-40);
        if (D.y < top && D.vy < -500 * u && !D.breach) {
          D.breach = true;
          if (world.splash) world.splash(D.x, L, 1);
          liquid.splash(D, L.scale, 0.8);
        } else if (D.y < top) (D.y = top), (D.vy = Math.abs(D.vy) * 0.4), jelly.impulse(-1.5);
        if (D.y >= floor) {
          D.y = floor;
          const hit = clamp(D.vy / (900 * u));
          if (hit > 0.25 && D.flyT < 6) {
            // a bounce
            D.vy = -D.vy * 0.38;
            D.vx *= 0.7;
            D.landed = true;
            D.impact = hit;
            jelly.impulse(-2.4 * hit - 0.8);
            liquid.splash(D, L.scale, hit);
          } else {
            D.phase = 'walk';
            D.vy = 0;
            D.landed = true;
            D.impact = Math.max(0.4, hit);
            jelly.impulse(-2);
            liquid.splash(D, L.scale, Math.max(0.3, hit));
          }
        }
        return null;
      }
      if (want === 'gone' && (D.phase === 'here' || D.phase === 'walk')) D.target = 'hatch';
      if (want === 'here' && (D.phase === 'here' || D.phase === 'walk') && D.target !== spot) {
        D.target = spot;
        D.phase = 'walk';
      }

      if (D.phase === 'tube') {
        D.tubeT += dt;
        const p = clamp(D.tubeT / TUBE);
        travel = { s: easeIn(p), speed: 0.4 + p };
        if (p >= 1) {
          D.phase = 'pop';
          D.flyP = 0;
          if (world.burst) world.burst(L);
        }
      } else if (D.phase === 'pop') {
        // out of the pipe's mouth: a bulge, a drop, a fall, and a big splat on the sand
        D.flyP += dt / POP;
        const p = clamp(D.flyP);
        const a = L.mouth || { x: s.hatch.x, y: s.hatch.y - 260 * u };
        const b = s.hatch;
        D.x = a.x + (b.x - a.x) * p;
        D.y = a.y + 60 * u + (b.y - a.y - 60 * u) * p - Math.sin(p * Math.PI) * 90 * u;
        D.facing = -1;
        D.vx = ((b.x - a.x) / POP);
        if (p >= 1) {
          D.phase = 'walk';
          D.landed = true;
          D.impact = 1;
          jelly.impulse(-3.2);
        }
      } else if (D.phase === 'walk') {
        const to = s[D.target] || s.middle;
        if (!hopper.busy) {
          const dx = to.x - D.x;
          if (Math.abs(dx) < 2 && Math.abs(to.y - D.y) < 2) {
            if (D.target === 'hatch' && want === 'gone') {
              D.phase = 'dive';
              D.flyP = 0;
            } else {
              D.phase = 'here';
              D.arrivedAt = performance.now();
            }
          } else {
            const step = Math.min(Math.abs(dx), 110 * u);
            const tx = D.x + Math.sign(dx) * step;
            const ty = Math.abs(dx) <= 110 * u ? to.y : D.y + (to.y - D.y) * (step / Math.abs(dx || 1));
            hopper.hop(D.x, D.y, tx, ty);
            if (dx && Math.sign(dx) !== D.facing) jelly.nudge(-Math.sign(dx) * 1.2); // turning swings his tip
            if (dx) D.facing = Math.sign(dx);
          }
        }
        if (hopper.busy) {
          const h = hopper.step(dt, D.x, D.y);
          D.x = h.x;
          D.y = h.y;
          D.hop = h.airborne || h.crouching ? h : null;
          D.rest = h.rest;
          D.vx = h.vx;
          if (h.events.includes('takeoff')) jelly.impulse(1.5);
          if (h.events.includes('land')) {
            jelly.impulse(-2.4);
            D.landed = true;
            D.impact = 0.6;
          }
        } else D.hop = null;
      } else if (D.phase === 'dive') {
        D.flyP += dt / POP;
        const p = clamp(D.flyP);
        const a = s.hatch;
        const b = L.mouth || { x: s.hatch.x, y: s.hatch.y - 260 * u };
        D.x = a.x + (b.x - a.x) * p;
        D.y = a.y + (b.y - a.y) * p - Math.sin(p * Math.PI) * 170 * u;
        D.facing = 1;
        if (p >= 1) {
          D.phase = 'up';
          D.tubeT = 0;
          if (world.burst) world.burst(L);
        }
      } else if (D.phase === 'up') {
        D.tubeT += dt;
        const p = clamp(D.tubeT / TUBE);
        travel = { s: 1 - easeInOut(p), speed: 1 };
        if (p >= 1) D.phase = 'off';
      }
      return travel;
    },

    /** What the world needs to know about him this frame. */
    info(L) {
      return {
        x: D.x, y: D.y, headY: D.y - 150 * L.u, visible: walker.here && D.phase !== 'swim' && D.phase !== 'inside', moving: (D.phase === 'walk' && !!D.hop) || D.phase === 'fly' || (D.phase === 'held' && Math.hypot(D.vx, D.vy || 0) > 200 * L.u),
        landed: D.landed, impact: D.impact, vx: D.vx, airborne: !!(D.hop && D.hop.airborne) || D.phase === 'held' || D.phase === 'fly' || D.phase === 'ride', facing: D.facing, held: D.phase === 'held',
        riding: D.phase === 'ride', inside: D.phase === 'inside', far: D.phase === 'swim' || D.phase === 'inside',
      };
    },

    /**
     * Draw him from his sprite box (rendered by the pet at scale S, with `top` units spare
     * above), with his shadow on the ground. `noShadow` for spots where he sits on something.
     */
    /** A jolt to his jelly: + stretches him tall (a startle), - squashes (a landing). */
    kick(v) {
      jelly.impulse(v);
      liquid.slosh((Math.random() < 0.5 ? -1 : 1) * Math.abs(v) * 18);
    },
    draw(g, box, L, dt, { top = 0, noShadow = false, tremble = 0, crouch = 0, sink = 0, clipY = null } = {}) {
      if (!walker.visible) return;
      const S = L.scale;
      let sx = 1;
      let sy = 1;
      let sc = 1;
      let lean = 0;
      if (D.phase === 'pop') {
        const p = clamp(D.flyP);
        // squeezed out of the mouth: small and stretched, rounding out as he falls
        sc = 0.45 + 0.55 * clamp(p / 0.35);
        const k = Math.sin(p * Math.PI);
        sx = 1 - 0.14 * k;
        sy = 1 + 0.2 * k;
        lean = -0.12 * k;
      } else if (D.phase === 'dive') {
        const p = clamp(D.flyP);
        const k = Math.sin(p * Math.PI);
        sx = 1 - 0.18 * k;
        sy = 1 + 0.25 * k;
        sc = 1 - 0.65 * Math.max(0, p * 2.2 - 1.2);
        lean = 0.12 * k;
      } else {
        jelly.step(dt, { rest: D.rest, vx: D.vx / L.u });
        sx = jelly.sx;
        sy = jelly.sy;
        lean = jelly.lean;
      }
      // hunkered down and shivering (hiding from a storm, or bitter cold)
      sx *= 1 + crouch * 0.07;
      sy *= 1 - crouch * 0.1;
      const jit = tremble ? (Math.sin(performance.now() * 0.09) * 0.6 + Math.sin(performance.now() * 0.157) * 0.4) * tremble * 3.2 * L.u : 0;
      const depth = D.phase === 'swim' ? D.depth : 1;
      if (!noShadow && walker.here && depth > 0.97) shadow(g, D, L, sx);
      g.save();
      if (D.phase === 'swim') g.globalAlpha *= D.alpha;
      sc *= depth;
      // tucked down inside something (his clam): sunk, and cut off below its rim
      if (clipY != null) {
        g.beginPath();
        g.rect(D.x - 400 * L.u, D.y - 900 * L.u, 800 * L.u, clipY - (D.y - 900 * L.u));
        g.clip();
      }
      g.translate(D.x + jit, D.y + sink);
      g.transform(1, 0, lean, 1, 0, 0); // his tip trails behind
      g.scale(sx * sc, sy * sc);
      liquid.step(dt, D, S);
      liquid.draw(g, box, -320 * S, -(574 + top) * S, 640 * S, (640 + top) * S, S);
      g.restore();
      if (liquid.drops.length) liquid.drawDrops(g, S);
    },
  };
  return walker;
}
