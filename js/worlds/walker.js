// How Drip gets around a desktop world: down the pipe and out of its mouth, hopping
// between spots, and back up the pipe when he heads for the cooler. Used by the desktop
// (desk.js) and the mockups, so both move him the same way.
//
// Phases: off (not here) -> tube (sliding down the pipe) -> pop (out of the mouth, falling
// to the sand) -> walk (hopping to a spot) -> here (at the spot) ... -> walk to the hatch
// -> dive (into the pipe's mouth) -> up (back up the pipe) -> off.

import { clamp } from '../util.js';
import { createHopper, createJelly } from '../motion.js';

const TUBE = 1.25;
const POP = 0.9;
const HOP = 0.42;
const easeIn = (p) => p * p;
const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

export function createWalker() {
  const jelly = createJelly();
  let hopper = null;
  const D = { phase: 'off', x: 0, y: 0, facing: 1, target: 'middle', flyP: 0, tubeT: 0, hop: null, vx: 0, rest: 1, landed: false, impact: 0, arrivedAt: 0 };

  const walker = {
    D,
    jelly,
    get here() {
      return D.phase === 'here' || D.phase === 'walk';
    },
    get visible() {
      return D.phase === 'here' || D.phase === 'walk' || D.phase === 'pop' || D.phase === 'dive';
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
      D.vx *= 0.8;
      let travel = null;
      if (!hopper) hopper = createHopper({ height: 46 * u, secs: HOP });

      // decisions
      if (want === 'here' && D.phase === 'off') {
        D.phase = 'tube';
        D.tubeT = 0;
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
        x: D.x, y: D.y, headY: D.y - 150 * L.u, visible: walker.here, moving: D.phase === 'walk' && !!D.hop,
        landed: D.landed, impact: D.impact, vx: D.vx, airborne: !!(D.hop && D.hop.airborne), facing: D.facing,
      };
    },

    /**
     * Draw him from his sprite box (rendered by the pet at scale S, with `top` units spare
     * above), with his shadow on the ground. `noShadow` for spots where he sits on something.
     */
    draw(g, box, L, dt, { top = 0, noShadow = false } = {}) {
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
      // shadow on the ground: stays put, shrinks and fades as he rises
      const floorY = L.groundAt ? L.groundAt(D.x) + 10 * L.u : L.ground;
      const lift = Math.max(0, floorY - D.y);
      const k = clamp(1 - lift / (160 * L.u));
      if (!noShadow && walker.here) {
        g.fillStyle = `rgba(40,30,20,${0.3 * (0.35 + 0.65 * k)})`;
        g.beginPath();
        g.ellipse(D.x, floorY + 2 * L.u, 66 * L.u * sx * (0.55 + 0.45 * k), 11 * L.u * (0.55 + 0.45 * k), 0, 0, Math.PI * 2);
        g.fill();
      }
      g.save();
      g.translate(D.x, D.y);
      g.transform(1, 0, lean, 1, 0, 0); // his tip trails behind
      g.scale(sx * sc, sy * sc);
      g.drawImage(box, -320 * S, -(574 + top) * S, 640 * S, (640 + top) * S);
      g.restore();
    },
  };
  return walker;
}
