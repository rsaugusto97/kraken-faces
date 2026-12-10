// Drip as a liquid: his picture is cut into thin horizontal slices, and each slice moves on
// its own spring. Shaking him sends a wave down his body, hanging from the mouse lets his
// bottom sag into a drop, flying stretches him along the way he's going, and fast moves
// shed little droplets that drift down and fade. On the sand the slices settle so he looks
// exactly like his normal self.

const N = 30; // slices

export function createLiquid() {
  const off = new Float32Array(N); // sideways offset of each slice (in his units)
  const vel = new Float32Array(N);
  const wid = new Float32Array(N).fill(1); // width of each slice
  const wv = new Float32Array(N);
  const drops = [];
  let px = null;
  let py = null;
  let pvx = 0;
  let pvy = 0;
  let sag = 0;
  let stretch = 0;
  let ang = 0;
  let shed = 0;

  return {
    drops,
    /** A wobble through his body, e.g. a poke (+ to the right). */
    slosh(v) {
      for (let i = 0; i < N; i++) vel[i] += v * (0.4 + 0.6 * Math.sin((i / N) * Math.PI));
    },
    /** A splat: slices near his bottom spread out, then pull back in. */
    splat(v) {
      for (let i = 0; i < N; i++) wv[i] += v * Math.pow(i / (N - 1), 2.2);
    },
    /**
     * Advance one frame. `D` is the walker state (x, y, phase, grabDY), `S` his scale.
     * Returns nothing; draw() uses what this leaves.
     */
    step(dt, D, S) {
      dt = Math.min(dt, 1 / 30);
      if (!dt) return;
      if (px == null) (px = D.x), (py = D.y);
      const vx = (D.x - px) / dt;
      const vy = (D.y - py) / dt;
      px = D.x;
      py = D.y;
      // his acceleration, in his own units, softened so a single jumpy frame doesn't jolt him
      const ax = Math.max(-9000, Math.min(9000, (vx - pvx) / dt / S));
      const ay = Math.max(-9000, Math.min(9000, (vy - pvy) / dt / S));
      pvx += (vx - pvx) * Math.min(1, dt * 30);
      pvy += (vy - pvy) * Math.min(1, dt * 30);
      const held = D.phase === 'held';
      const air = held || D.phase === 'fly';
      // where he's anchored: his feet on the sand, the mouse's grip when held, nowhere in flight
      let anchor = 1;
      if (held) anchor = Math.max(0.15, Math.min(0.45, 1 + (D.grabDY || 0) / (574 * S) - 0.06));
      else if (D.phase === 'fly') anchor = 0.5;
      const k = air ? 70 : 220;
      const c = air ? 4.5 : 9;
      for (let i = 0; i < N; i++) {
        const f = i / (N - 1); // 0 top .. 1 bottom
        const lever = f - anchor;
        // inertia: when he's pushed one way, the slices away from the anchor lag behind
        const push = -ax * Math.abs(lever) * 0.022;
        // neighbours pull each other along, so the wave travels smoothly
        const nb = ((i ? off[i - 1] : off[i]) + (i < N - 1 ? off[i + 1] : off[i])) * 0.5 - off[i];
        vel[i] += (push - off[i] * k + nb * 160 - vel[i] * c) * dt;
        off[i] += vel[i] * dt;
        off[i] = Math.max(-90, Math.min(90, off[i]));
        // width: hanging thins his neck and fattens his bottom into a drop
        const wantW = 1 + sag * (f > anchor ? 0.16 * Math.sin(((f - anchor) / (1 - anchor + 1e-3)) * Math.PI * 0.9) : -0.1 * (1 - f));
        wv[i] += ((wantW - wid[i]) * 260 - wv[i] * 11) * dt;
        wid[i] += wv[i] * dt;
      }
      // hanging: the longer he hangs and the faster he's lifted, the further he sags
      const wantSag = held ? Math.min(1, 0.55 + Math.max(0, -ay) * 0.00012) : 0;
      sag += (wantSag - sag) * Math.min(1, dt * (held ? 4 : 7));
      // flying: stretched along the way he's moving
      const sp = Math.hypot(vx, vy) / S;
      const wantSt = D.phase === 'fly' ? Math.min(0.18, sp / 9000) : 0;
      stretch += (wantSt - stretch) * Math.min(1, dt * 8);
      if (sp > 60) ang = Math.atan2(vy, vx);
      // shedding: quick moves fling little drops from his trailing edge
      shed += (air ? sp / 2600 : 0) * dt * 14;
      while (shed > 1) {
        shed -= 1;
        const back = Math.atan2(-vy, -vx) + (Math.random() - 0.5) * 1.4;
        drops.push({
          x: D.x + Math.cos(back) * 110 * S,
          y: D.y - 170 * S + Math.sin(back) * 110 * S,
          vx: -vx * 0.15 + (Math.random() - 0.5) * 80 * S,
          vy: -vy * 0.15 + (Math.random() - 0.5) * 80 * S,
          r: (5 + Math.random() * 9) * S,
          a: 1,
        });
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.vy += 160 * S * dt;
        d.vx *= Math.exp(-dt * 2);
        d.vy *= Math.exp(-dt * 1.2);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.a -= dt * 0.9;
        d.r *= 1 - dt * 0.4;
        if (d.a <= 0) drops.splice(i, 1);
      }
      if (drops.length > 60) drops.splice(0, drops.length - 60);
    },
    /** A big landing: a splash of droplets out to the sides. */
    splash(D, S, k = 1) {
      const n = Math.round(6 + 10 * k);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        drops.push({
          x: D.x + side * (60 + Math.random() * 60) * S,
          y: D.y - 20 * S,
          vx: side * (120 + Math.random() * 260) * S * k,
          vy: -(160 + Math.random() * 300) * S * k,
          r: (5 + Math.random() * 8) * S,
          a: 1,
        });
      }
      this.splat(1.6 * k);
    },
    /**
     * Draw his picture `box` sliced. (dx, dy, dw, dh) is where the whole picture would go in
     * the current transform; `cy` the centre his stretch pivots on.
     */
    draw(g, box, dx, dy, dw, dh, S) {
      const calm = !stretch && !sag && off.every((o) => Math.abs(o) < 0.3) && wid.every((w) => Math.abs(w - 1) < 0.004);
      g.save();
      if (stretch > 0.005) {
        // pivot on his middle, stretch along the flight, squeeze across it
        const cy = dy + dh * 0.62;
        g.translate(0, cy);
        g.rotate(ang);
        g.scale(1 + stretch, 1 / Math.sqrt(1 + stretch));
        g.rotate(-ang);
        g.translate(0, -cy);
      }
      if (calm) {
        g.drawImage(box, dx, dy, dw, dh);
        g.restore();
        return;
      }
      // hanging, he's a little longer below the grip
      const sh = 1 + sag * 0.18;
      const bw = box.width;
      const bh = box.height;
      for (let i = 0; i < N; i++) {
        const s0 = (i / N) * bh;
        const s1 = ((i + 1) / N) * bh;
        const y0 = dy + (i / N) * dh * sh - dh * (sh - 1) * 0.6;
        const h = (dh * sh) / N + 0.8; // a hair of overlap so no seams show
        const w = dw * wid[i];
        g.drawImage(box, 0, s0, bw, s1 - s0, dx + (dw - w) / 2 + off[i] * S, y0, w, h);
      }
      g.restore();
    },
    /** The droplets he's shed, drawn in world space. */
    drawDrops(g, S) {
      for (const d of drops) {
        const gr = g.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.3, 0, d.x, d.y, d.r);
        gr.addColorStop(0, `rgba(235,252,255,${0.95 * d.a})`);
        gr.addColorStop(0.5, `rgba(120,215,250,${0.75 * d.a})`);
        gr.addColorStop(1, `rgba(60,160,220,${0.5 * d.a})`);
        g.fillStyle = gr;
        g.beginPath();
        g.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        g.fill();
      }
    },
  };
}
