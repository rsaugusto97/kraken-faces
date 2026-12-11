// Motion with a bit of physics, shared by Drip and his worlds.
//
// - A jelly: Drip is a soft drop of water. His shape follows springs, so a landing squashes
//   him and he wobbles back, a take-off stretches him, and his tip lags behind when he moves.
// - A hopper: real hops. A crouch to wind up, a ballistic arc (fast up, a little hang at the
//   top, faster down), a landing with weight, and a short settle before the next hop.
// - A current: the water around him. Moving pushes the water, which spreads out and fades,
//   and plants, sand and snow in the world sample it, so they sway after he's gone by.

/** One step of a damped spring (semi-implicit Euler, stable at frame rates). */
export function spring(s, target, k, c, dt) {
  s.v += ((target - s.x) * k - s.v * c) * dt;
  s.x += s.v * dt;
  return s.x;
}

export function createJelly() {
  const sq = { x: 1, v: 0 }; // vertical scale
  const lean = { x: 0, v: 0 }; // how far his tip trails (skew)
  return {
    sx: 1,
    sy: 1,
    lean: 0,
    /** Squash (negative) or stretch (positive) him: a landing is about -3, a take-off +2. */
    impulse(v) {
      sq.v += v;
    },
    /** A push to the tip, for a sudden turn or a bump. */
    nudge(v) {
      lean.v += v;
    },
    /**
     * `rest` the shape he'd have if nothing moved him (breathing, a held squat), `vx` his
     * sideways speed in his own units per second (positive = moving right).
     */
    step(dt, { rest = 1, vx = 0 } = {}) {
      dt = Math.min(dt, 1 / 30);
      spring(sq, rest, 340, 13, dt); // quick and bouncy: a drop of water
      spring(lean, Math.max(-0.16, Math.min(0.16, vx * 0.0008)), 150, 10, dt);
      const y = Math.max(0.76, Math.min(1.24, sq.x));
      this.sy = y;
      this.sx = 1 / Math.sqrt(y) ** 1.1; // keeps his volume, roughly
      this.lean = lean.x;
      return this;
    },
  };
}

const smooth = (x) => x * x * (3 - 2 * x);

/**
 * Hops from where he is to a target. Positions are in whatever units the caller uses;
 * `height` is the hop's apex in those units, `secs` the time in the air.
 */
export function createHopper({ height = 46, secs = 0.42, crouch = 0.11, settle = 0.07 } = {}) {
  let h = null; // { fx, fy, tx, ty, t, phase }
  const out = { x: 0, y: 0, lift: 0, airborne: false, crouching: false, events: [], p: 0, vx: 0, rest: 1 };
  return {
    get busy() {
      return !!h;
    },
    /** Start a hop (ignored if one is under way). `height` overrides for a big leap. */
    hop(fx, fy, tx, ty, opts = {}) {
      if (h) return false;
      const dist = Math.hypot(tx - fx, ty - fy);
      h = {
        fx, fy, tx, ty, t: 0, phase: 'crouch',
        height: opts.height || height * (0.75 + 0.25 * Math.min(1, dist / (height * 2.4))),
        secs: opts.secs || secs * (0.85 + 0.15 * Math.min(1, dist / (height * 2.4))),
      };
      return true;
    },
    cancel() {
      h = null;
    },
    /** Advance; returns { x, y (with the arc), lift, airborne, events: ['takeoff'|'land'], rest, vx }. */
    step(dt, x, y) {
      out.events.length = 0;
      out.x = x;
      out.y = y;
      out.lift = 0;
      out.airborne = false;
      out.crouching = false;
      out.rest = 1;
      out.vx = 0;
      if (!h) return out;
      h.t += dt;
      if (h.phase === 'crouch') {
        // wind up: sink down a little
        const p = Math.min(1, h.t / crouch);
        out.rest = 1 - 0.16 * smooth(p);
        out.crouching = true;
        out.x = h.fx;
        out.y = h.fy;
        if (p >= 1) {
          h.phase = 'air';
          h.t = 0;
          out.events.push('takeoff');
        }
        return out;
      }
      if (h.phase === 'air') {
        const p = Math.min(1, h.t / h.secs);
        // ballistic: steady across, a parabola up and down
        const lift = 4 * h.height * p * (1 - p);
        out.x = h.fx + (h.tx - h.fx) * p;
        out.y = h.fy + (h.ty - h.fy) * p - lift;
        out.lift = lift;
        out.airborne = true;
        out.vx = (h.tx - h.fx) / h.secs;
        out.p = p;
        // stretched going up, rounder at the top, stretched coming down
        out.rest = 1 + 0.07 * Math.abs(1 - 2 * p);
        if (p >= 1) {
          h.phase = 'settle';
          h.t = 0;
          out.x = h.tx;
          out.y = h.ty;
          out.airborne = false;
          out.events.push('land');
        }
        return out;
      }
      // settle: a beat on the ground before the next hop
      out.x = h.tx;
      out.y = h.ty;
      out.rest = 0.94;
      if (h.t >= settle) h = null;
      return out;
    },
  };
}

/**
 * The water's sideways flow across the scene, as a row of cells from x=0 to x=1.
 * Things in the world sample `at(x)` (about -1..1) to sway with it.
 */
export function createCurrent(cells = 96) {
  let v = new Float32Array(cells);
  let tmp = new Float32Array(cells);
  return {
    /** Moving through the water: push it along at `x` (0..1) with speed `s` (-1..1-ish). */
    push(x, s, spread = 0.04) {
      const c = x * (cells - 1);
      const r = Math.max(1, spread * cells);
      for (let i = Math.max(0, Math.floor(c - r * 2)); i <= Math.min(cells - 1, Math.ceil(c + r * 2)); i++) {
        const d = (i - c) / r;
        v[i] += s * Math.exp(-d * d);
      }
    },
    /** A landing or a splash: water rushes outward on both sides. */
    burst(x, s, spread = 0.05) {
      const c = x * (cells - 1);
      const r = Math.max(1, spread * cells);
      for (let i = Math.max(0, Math.floor(c - r * 3)); i <= Math.min(cells - 1, Math.ceil(c + r * 3)); i++) {
        const d = (i - c) / r;
        v[i] += s * Math.sign(d) * Math.abs(d) * Math.exp(-d * d);
      }
    },
    step(dt) {
      dt = Math.min(dt, 0.05);
      // spread to the neighbours (it travels outward) and fade
      const k = Math.min(0.45, dt * 9);
      for (let i = 0; i < cells; i++) {
        const l = v[Math.max(0, i - 1)];
        const r = v[Math.min(cells - 1, i + 1)];
        tmp[i] = (v[i] + (l + r - 2 * v[i]) * k) * (1 - dt * 1.1);
        if (Math.abs(tmp[i]) > 3) tmp[i] = Math.sign(tmp[i]) * 3;
      }
      [v, tmp] = [tmp, v];
    },
    at(x) {
      const c = Math.max(0, Math.min(cells - 1, x * (cells - 1)));
      const i = Math.floor(c);
      const f = c - i;
      return v[i] * (1 - f) + v[Math.min(cells - 1, i + 1)] * f;
    },
  };
}
