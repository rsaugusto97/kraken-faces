// What Drip holds and wears while he does things alongside you: a laptop when you code,
// a book when you read, a controller when you game, popcorn for films, a finger to his
// lips in calls. Drawn in Drip's own units (body 0..-248 tall, arms at ±84,-82), between
// his mouth and his front arms, so his hands hold them.
//
// Each prop has a pose (arm angles, where he looks, his mouth) and a little life of its
// own: pages turn, ticks appear, kernels get munched, the held thing lags a touch behind
// his bounce like a real object would.

import { TAU, clamp, roundRect } from '../util.js';

const INK = '#0b1630';
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const smooth = (x) => x * x * (3 - 2 * x);

/** A held thing's own state; one per Drip. */
export function createProps() {
  return {
    kind: null,
    in: 0, // 0..1 how far the prop is in his hands (fades and scales in/out)
    shown: null, // the prop being drawn (stays while fading out)
    typing: 0, // laptop: how fast he types (follows your hands)
    lagY: 0, // the held thing's spring, against his bob
    lagV: 0,
    lastBob: 0,
    page: { next: 8, flip: -1, n: 0 }, // book: page turns
    ticks: { n: 0, next: 2.5, done: 0 }, // clipboard
    scribble: { pts: [], next: 0, line: 0 }, // notebook
    munch: { next: 3, t: -1 }, // popcorn
    pop: [], // little things popping off the prop: { k, x, y, vx, vy, a, rot, c }
    emojiNext: 6,
    paintNext: 1,
    beat: { last: 0, kick: 0, avg: 0 },
  };
}

/**
 * Advance the prop. `doing` is the mind's "doing" for what you're up to (or null), `bob`
 * Drip's current bounce (px), `touch` 0..1 how busy your hands are, `lvl` the music level.
 * Returns the pose for this frame.
 */
export function stepProps(st, doing, dt, t, { bob = 0, touch = 0, lvl = 0 } = {}) {
  const want = doing && doing.prop ? doing.prop : null;
  if (want !== st.shown) {
    st.in = Math.max(0, st.in - dt * 3.5); // put the old one away first
    if (st.in <= 0) {
      st.shown = want;
      st.page = { next: 6 + Math.random() * 6, flip: -1, n: 0 };
      st.ticks = { n: 0, next: 2, done: 0 };
      st.scribble = { pts: [], next: 0, line: 0 };
    }
  } else st.in = Math.min(1, st.in + dt * 2.2);
  st.kind = st.shown;

  // the held thing hangs on a spring, so it lags his bounce a little
  const v = (bob - st.lastBob) / Math.max(dt, 1e-3);
  st.lastBob = bob;
  st.lagV += (-st.lagY * 160 - st.lagV * 14 - v * 0.9) * dt;
  st.lagY = clamp(st.lagY + st.lagV * dt, -10, 10);

  // music: a kick when the level jumps above its running average
  const b = st.beat;
  b.avg += (lvl - b.avg) * ease(dt, 3);
  if (lvl > b.avg * 1.35 + 0.04 && t - b.last > 0.28) {
    b.last = t;
    b.kick = 1;
  }
  b.kick = Math.max(0, b.kick - dt * 5);

  st.typing += ((touch > 0.25 ? 1 : 0.1) - st.typing) * ease(dt, 3);
  const k = smooth(st.in);
  const pose = { aL: null, aR: null, front: false, look: null, mouth: null, eyes: null, bob: 1, lean: 0, k, kick: b.kick };
  const p = st.shown;
  if (!p || k <= 0) return pose;
  const mixA = (a) => a; // angles are blended by the caller with k
  switch (p) {
    case 'laptop': {
      const typ = st.typing;
      const tap = (s) => Math.sin(t * (14 + s * 3) + s) * 0.09 * typ;
      pose.aL = mixA(-0.62 + tap(1));
      pose.aR = mixA(-0.62 + tap(2));
      pose.front = true;
      pose.look = [Math.sin(t * 0.7) * 3, 6]; // reading the screen
      pose.eyes = 'screen';
      pose.bob = 0.45;
      if (typ > 0.6 && Math.random() < dt * 1.6) {
        st.pop.push({ k: 'glyph', ch: ['{', '}', ';', '<>', '()', '=>', '#'][(Math.random() * 7) | 0], x: (Math.random() - 0.5) * 70, y: -30, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 30, a: 1, rot: 0 });
      }
      break;
    }
    case 'notebook': {
      const s = st.scribble;
      pose.aL = -0.5;
      pose.aR = -0.75 + Math.sin(t * 9) * 0.05 * st.typing;
      pose.front = true;
      pose.look = [-5, 7];
      pose.bob = 0.6;
      s.next -= dt * (0.4 + st.typing);
      if (s.next <= 0) {
        s.next = 0.06;
        const line = Math.floor(s.pts.length / 14);
        if (line >= 5) {
          s.pts = [];
          st.page.flip = 0; // new page
        } else {
          const i = s.pts.length % 14;
          s.pts.push([-20 + i * 3.2, -60 + line * 9 + Math.sin(i * 2.3 + line) * 1.6]);
        }
      }
      break;
    }
    case 'brush': {
      pose.aL = -0.45;
      pose.aR = 1.1 + Math.sin(t * 2.6) * 0.45; // painting in big strokes
      pose.look = [8 + Math.sin(t * 2.6) * 4, -4];
      pose.bob = 0.7;
      st.paintNext -= dt;
      if (st.paintNext <= 0) {
        st.paintNext = 0.5 + Math.random() * 0.8;
        const c = ['#ff6b8a', '#ffd166', '#5ab4ff', '#7ee08a', '#c9a2ff'][(Math.random() * 5) | 0];
        st.pop.push({ k: 'paint', c, x: 120, y: -150 + Math.random() * 40, vx: 30 + Math.random() * 40, vy: -30, a: 1, rot: 0 });
      }
      break;
    }
    case 'clipboard': {
      const tk = st.ticks;
      tk.next -= dt;
      if (tk.next <= 0) {
        tk.next = 2.2 + Math.random() * 1.8;
        tk.n++;
        if (tk.n > 4) {
          tk.n = 0;
          st.page.flip = 0;
        } else st.pop.push({ k: 'spark', x: -24, y: -78 + tk.n * 12, vx: 0, vy: -20, a: 1, rot: 0 });
      }
      pose.aL = -0.5;
      pose.aR = -0.8 + (tk.next > 1.9 ? Math.sin(t * 30) * 0.06 : 0);
      pose.front = true;
      pose.look = [-4, 6];
      pose.bob = 0.6;
      break;
    }
    case 'book': {
      const pg = st.page;
      pg.next -= dt;
      if (pg.next <= 0 && pg.flip < 0) {
        pg.flip = 0;
        pg.next = 12 + Math.random() * 14;
      }
      // eyes run along the lines, then hop back
      const line = (t * 0.22) % 1;
      pose.aL = -0.7;
      pose.aR = -0.7;
      pose.front = true;
      pose.look = pg.flip >= 0 ? [4 - pg.flip * 8, 6] : [-6 + line * 12, 5 + Math.floor(t * 0.22) % 3];
      pose.bob = 0.4;
      break;
    }
    case 'phone': {
      pose.aL = -0.4;
      pose.aR = -0.9 + Math.sin(t * 12) * 0.05 * st.typing;
      pose.front = true;
      pose.look = [4, 8];
      pose.eyes = 'screen';
      pose.bob = 0.7;
      st.emojiNext -= dt;
      if (st.emojiNext <= 0) {
        st.emojiNext = 5 + Math.random() * 7;
        st.pop.push({ k: Math.random() < 0.6 ? 'heart' : 'haha', x: 40, y: -80, vx: 10, vy: -50, a: 1, rot: 0 });
      }
      break;
    }
    case 'shh': {
      pose.aL = 0.25;
      pose.aR = null; // drawn as a finger to his lips
      pose.mouth = 'shh';
      pose.look = [Math.sin(t * 0.5) > 0 ? 7 : -7, 0]; // glancing about, being quiet
      pose.bob = 0.25;
      pose.lean = Math.sin(t * 0.8) * 0.02;
      break;
    }
    case 'controller': {
      pose.aL = -0.55 + Math.sin(t * 9) * 0.07;
      pose.aR = -0.55 + Math.sin(t * 11 + 1) * 0.07;
      pose.front = true;
      pose.look = [Math.sin(t * 1.7) * 4, 2];
      pose.bob = 1;
      pose.lean = Math.sin(t * 1.3) * 0.05 + b.kick * 0.05; // leaning into the turns
      break;
    }
    case 'popcorn': {
      const m = st.munch;
      m.next -= dt;
      if (m.next <= 0 && m.t < 0) {
        m.t = 0;
        m.next = 3 + Math.random() * 4;
      }
      let reach = 0;
      if (m.t >= 0) {
        m.t += dt;
        reach = m.t < 0.45 ? smooth(m.t / 0.45) : m.t < 0.7 ? 1 : 1 - smooth((m.t - 0.7) / 0.4);
        if (m.t > 1.1) m.t = -1;
      }
      pose.aL = -0.7;
      pose.aR = -0.6 - reach * 0.9;
      pose.front = true;
      pose.look = [0, -1];
      pose.eyes = 'film';
      pose.mouth = m.t > 0.4 && m.t < 1.6 ? 'chew' : null;
      pose.bob = 0.35;
      pose.reach = reach;
      break;
    }
  }
  return pose;
}

function bookPage(g, x, y, w, h, side, lines = 5) {
  g.fillStyle = '#fffaf0';
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + (side * w) / 2, y - 5, x + side * w, y);
  g.lineTo(x + side * w, y + h);
  g.quadraticCurveTo(x + (side * w) / 2, y + h - 5, x, y + h);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(80,90,120,0.35)';
  g.lineWidth = 2;
  for (let i = 0; i < lines; i++) {
    const ly = y + 9 + i * ((h - 14) / lines);
    g.beginPath();
    g.moveTo(x + side * 6, ly);
    g.lineTo(x + side * (w - 6 - ((i * 7) % 11)), ly);
    g.stroke();
  }
}

/** Draw the held thing (in front of his body, behind his front arms). */
export function drawProp(g, st, pose, t, dt) {
  const p = st.shown;
  if (!p || pose.k <= 0.01) return;
  const k = pose.k;
  g.save();
  g.globalAlpha *= clamp(k * 1.5, 0, 1);
  g.translate(0, st.lagY + (1 - k) * 30);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  switch (p) {
    case 'laptop': {
      // the back of the lid (we're the screen's view), a drop logo that glows
      g.fillStyle = '#c9d2e3';
      roundRect(g, -64, -14, 128, 12, 5);
      g.fill();
      g.fillStyle = '#aab4c8';
      roundRect(g, -64, -6, 128, 4, 2);
      g.fill();
      const lid = g.createLinearGradient(0, -66, 0, -12);
      lid.addColorStop(0, '#e6ebf5');
      lid.addColorStop(1, '#b9c3d6');
      g.fillStyle = lid;
      roundRect(g, -56, -66, 112, 56, 8);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-50, -63);
      g.lineTo(50, -63);
      g.stroke();
      const glow = 0.55 + Math.sin(t * 2) * 0.15;
      g.fillStyle = `rgba(120,210,255,${glow})`;
      g.beginPath();
      g.moveTo(0, -48);
      g.quadraticCurveTo(9, -36, 0, -30);
      g.quadraticCurveTo(-9, -36, 0, -48);
      g.fill();
      break;
    }
    case 'notebook': {
      g.save();
      g.translate(-14, -34);
      g.rotate(-0.12);
      g.fillStyle = '#4f7cff';
      roundRect(g, -40, -34, 74, 62, 6);
      g.fill();
      g.fillStyle = '#fffaf0';
      roundRect(g, -36, -32, 68, 56, 4);
      g.fill();
      g.strokeStyle = 'rgba(90,160,255,0.35)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.moveTo(-32, -20 + i * 9);
        g.lineTo(28, -20 + i * 9);
        g.stroke();
      }
      // his scribbles
      g.strokeStyle = '#33405e';
      g.lineWidth = 2;
      const pts = st.scribble.pts;
      for (let i = 1; i < pts.length; i++) {
        if (i % 14 === 0) continue;
        g.beginPath();
        g.moveTo(pts[i - 1][0] - 8, pts[i - 1][1] + 36);
        g.lineTo(pts[i][0] - 8, pts[i][1] + 36);
        g.stroke();
      }
      // spiral binding
      g.strokeStyle = '#8a94ad';
      g.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(-28 + i * 11, -34, 3.5, Math.PI, TAU);
        g.stroke();
      }
      g.restore();
      // pencil, following the last scribble
      const last = st.scribble.pts[st.scribble.pts.length - 1] || [-20, -60];
      // the same spot on the page, outside the pad's transform
      const px = -14 + (last[0] - 8);
      const py = -34 + (last[1] + 36) - 2;
      g.save();
      g.translate(px + 4, py);
      g.rotate(-0.7);
      g.fillStyle = '#ffd166';
      roundRect(g, -4, -44, 8, 40, 2);
      g.fill();
      g.fillStyle = '#ff8fa3';
      roundRect(g, -4, -50, 8, 7, 2);
      g.fill();
      g.fillStyle = '#f3d9b1';
      g.beginPath();
      g.moveTo(-4, -4);
      g.lineTo(4, -4);
      g.lineTo(0, 6);
      g.closePath();
      g.fill();
      g.restore();
      break;
    }
    case 'brush': {
      // palette in the left hand
      g.save();
      g.translate(-70, -40);
      g.rotate(-0.25);
      g.fillStyle = '#e8c79a';
      g.beginPath();
      g.ellipse(0, 0, 34, 24, 0, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.beginPath();
      g.arc(14, 8, 6, 0, TAU);
      g.fill();
      for (const [x, y, c] of [[-18, -6, '#ff6b8a'], [-4, -12, '#ffd166'], [12, -10, '#5ab4ff'], [-16, 9, '#7ee08a']]) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, y, 6, 0, TAU);
        g.fill();
      }
      g.restore();
      break;
    }
    case 'clipboard': {
      g.save();
      g.translate(-10, -44);
      g.rotate(-0.06);
      g.fillStyle = '#b07a4a';
      roundRect(g, -38, -40, 76, 84, 7);
      g.fill();
      const flip = st.page.flip;
      g.fillStyle = '#fffaf0';
      roundRect(g, -32, -32, 64, 72, 3);
      g.fill();
      g.fillStyle = '#c0c8d8';
      roundRect(g, -14, -46, 28, 12, 4);
      g.fill();
      for (let i = 0; i < 4; i++) {
        const y = -20 + i * 14;
        g.strokeStyle = '#8a94ad';
        g.lineWidth = 2;
        g.strokeRect(-24, y - 5, 9, 9);
        g.strokeStyle = 'rgba(80,90,120,0.4)';
        g.beginPath();
        g.moveTo(-10, y);
        g.lineTo(20 - ((i * 9) % 13), y);
        g.stroke();
        if (i < st.ticks.n && flip < 0) {
          g.strokeStyle = '#2bb673';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(-23, y);
          g.lineTo(-20, y + 4);
          g.lineTo(-13, y - 6);
          g.stroke();
        }
      }
      if (flip >= 0) {
        st.page.flip += dt * 2;
        const f = st.page.flip;
        g.globalAlpha *= 1 - f;
        g.fillStyle = '#fffaf0';
        g.save();
        g.translate(0, -32);
        g.scale(1, 1 - f * 2);
        roundRect(g, -32, 0, 64, 72, 3);
        g.fill();
        g.restore();
        if (f >= 1) st.page.flip = -1;
      }
      g.restore();
      break;
    }
    case 'book': {
      g.save();
      g.translate(0, -46);
      // cover
      g.fillStyle = '#e0556f';
      roundRect(g, -66, -30, 132, 62, 6);
      g.fill();
      bookPage(g, -2, -26, 60, 52, -1);
      bookPage(g, 2, -26, 60, 52, 1);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(-2, -26, 4, 52);
      // a page turning: it swings over the spine
      const pg = st.page;
      if (pg.flip >= 0) {
        pg.flip += dt * 1.4;
        const f = smooth(Math.min(1, pg.flip));
        const sx = Math.cos(f * Math.PI); // 1 -> -1
        g.save();
        g.translate(2, 0);
        g.scale(sx, 1);
        g.translate(0, -Math.sin(f * Math.PI) * 6);
        bookPage(g, 0, -26, 60, 52, 1, sx > 0 ? 5 : 0);
        g.fillStyle = `rgba(0,0,0,${0.15 * Math.sin(f * Math.PI)})`;
        g.fillRect(0, -26, 60, 52);
        g.restore();
        if (pg.flip >= 1) {
          pg.flip = -1;
          pg.n++;
        }
      }
      g.restore();
      break;
    }
    case 'phone': {
      g.save();
      g.translate(40, -50);
      g.rotate(0.15);
      g.fillStyle = '#2b2f3d';
      roundRect(g, -15, -26, 30, 52, 7);
      g.fill();
      g.fillStyle = 'rgba(140,220,255,0.9)';
      roundRect(g, -12, -22, 24, 44, 5);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 4; i++) {
        const right = i % 2;
        roundRect(g, right ? -2 : -10, -18 + i * 10 - ((t * 4) % 10), 12, 6, 3);
        g.fill();
      }
      g.restore();
      break;
    }
    case 'controller': {
      g.fillStyle = '#2b2f3d';
      roundRect(g, -50, -48, 100, 40, 19);
      g.fill();
      g.fillStyle = '#3a4054';
      roundRect(g, -50, -48, 100, 10, 8);
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillRect(-36, -31, 14, 4);
      g.fillRect(-31, -36, 4, 14);
      for (const [bx, by, c] of [[26, -35, '#ff6b8a'], [35, -28, '#5ab4ff'], [26, -21, '#7ee08a'], [17, -28, '#ffd166']]) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(bx, by + (Math.sin(t * 13 + bx) > 0.7 ? 1.5 : 0), 4, 0, TAU);
        g.fill();
      }
      // a light bar that pulses with the action
      g.fillStyle = `rgba(120,200,255,${0.5 + pose.kick * 0.5})`;
      roundRect(g, -12, -46, 24, 4, 2);
      g.fill();
      break;
    }
    case 'popcorn': {
      g.save();
      g.translate(-18, -30);
      // bucket
      g.beginPath();
      g.moveTo(-34, -36);
      g.lineTo(34, -36);
      g.lineTo(26, 26);
      g.lineTo(-26, 26);
      g.closePath();
      g.fillStyle = '#fff';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = '#ff5d73';
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.moveTo(i * 20 - 5, -40);
        g.lineTo(i * 20 + 5, -40);
        g.lineTo(i * 16 + 4, 30);
        g.lineTo(i * 16 - 4, 30);
        g.closePath();
        g.fill();
      }
      g.restore();
      // the popcorn
      g.fillStyle = '#fff6d8';
      for (let i = 0; i < 11; i++) {
        const x = -30 + i * 6;
        const y = -38 - Math.abs(Math.sin(i * 2.1)) * 10;
        g.beginPath();
        g.arc(x, y, 7, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#ffd56b';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(-24 + i * 10, -40 - (i % 2) * 6, 3, 0, TAU);
        g.fill();
      }
      g.restore();
      // a kernel on its way to his mouth
      if (pose.reach > 0.05) {
        const r = pose.reach;
        const x = 50 - r * 46;
        const y = -60 - r * 14;
        g.fillStyle = '#fff6d8';
        g.beginPath();
        g.arc(x, y, 6, 0, TAU);
        g.fill();
      }
      break;
    }
  }
  g.restore();
}

/** The finger to his lips (calls), drawn after his mouth. */
export function drawShh(g, pose, color) {
  if (pose.mouth !== 'shh' || pose.k < 0.05) return;
  const k = pose.k;
  g.save();
  g.globalAlpha *= k;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = 20;
  g.beginPath();
  g.moveTo(80, -80);
  g.quadraticCurveTo(50, -36, 4 + (1 - k) * 60, -58);
  g.stroke();
  g.fillStyle = color;
  roundRect(g, -4 + (1 - k) * 60, -96, 13, 38, 6.5);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.3)';
  roundRect(g, -1 + (1 - k) * 60, -92, 4, 18, 2);
  g.fill();
  g.restore();
}

/** Round reading glasses, over his eyes. `tint` = a screen's glow in the lenses. */
export function drawGlasses(g, k, t, tint) {
  if (k <= 0.01) return;
  g.save();
  g.globalAlpha *= k;
  g.translate(0, (1 - k) * -30);
  g.strokeStyle = '#3b2f2a';
  g.lineWidth = 4.5;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * 33, -106, 23, 0, TAU);
    g.stroke();
    if (tint) {
      g.fillStyle = `rgba(120,210,255,${0.14 + Math.sin(t * 3 + s) * 0.04})`;
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.65)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(s * 33, -106, 16, 3.6, 4.3);
    g.stroke();
    g.strokeStyle = '#3b2f2a';
    g.lineWidth = 4.5;
  }
  g.beginPath();
  g.moveTo(-10, -108);
  g.quadraticCurveTo(0, -114, 10, -108);
  g.stroke();
  g.beginPath();
  g.moveTo(-56, -110);
  g.lineTo(-78, -116);
  g.moveTo(56, -110);
  g.lineTo(78, -116);
  g.stroke();
  g.restore();
}

/** A beret for creating. */
export function drawBeret(g, k) {
  if (k <= 0.01) return;
  g.save();
  g.globalAlpha *= k;
  g.translate(0, (1 - k) * -40);
  g.fillStyle = '#d94a64';
  g.beginPath();
  g.ellipse(-8, -198, 74, 28, -0.18, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.ellipse(-24, -208, 36, 10, -0.18, 0, TAU);
  g.fill();
  g.strokeStyle = '#d94a64';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-6, -224);
  g.lineTo(-2, -236);
  g.stroke();
  g.restore();
}

/** The paint brush in his raised right hand (drawn with the arm). */
export function drawBrush(g, hand, t) {
  const [hx, hy] = hand;
  g.save();
  g.translate(hx, hy);
  g.rotate(-0.5 + Math.sin(t * 2.6) * 0.3);
  g.fillStyle = '#8b5a2b';
  roundRect(g, -3.5, -52, 7, 50, 3);
  g.fill();
  g.fillStyle = '#c0c8d8';
  g.fillRect(-4.5, -60, 9, 10);
  g.fillStyle = '#ff6b8a';
  g.beginPath();
  g.moveTo(-5, -60);
  g.quadraticCurveTo(0, -80, 5, -60);
  g.closePath();
  g.fill();
  g.restore();
}

/** Little things popping off props: code glyphs, paint flecks, ticks, hearts. */
export function drawPops(g, st, dt, heartFn) {
  for (let i = st.pop.length - 1; i >= 0; i--) {
    const f = st.pop[i];
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += (f.k === 'paint' ? 160 : -10) * dt;
    f.a -= dt * (f.k === 'paint' ? 1.2 : 0.7);
    if (f.a <= 0) {
      st.pop.splice(i, 1);
      continue;
    }
    g.save();
    g.globalAlpha *= f.a;
    if (f.k === 'glyph') {
      g.fillStyle = 'rgba(140,225,255,0.95)';
      g.font = '800 18px Nunito, sans-serif';
      g.textAlign = 'center';
      g.fillText(f.ch, f.x, f.y);
    } else if (f.k === 'paint') {
      g.fillStyle = f.c;
      g.beginPath();
      g.arc(f.x, f.y, 5, 0, TAU);
      g.fill();
    } else if (f.k === 'spark') {
      g.fillStyle = '#7ee08a';
      g.font = '900 20px Nunito, sans-serif';
      g.textAlign = 'center';
      g.fillText('✓', f.x, f.y);
    } else if (f.k === 'heart') {
      g.fillStyle = '#ff6b9a';
      heartFn(g, f.x, f.y, 12);
    } else if (f.k === 'haha') {
      g.fillStyle = '#ffd84a';
      g.font = '900 18px Nunito, sans-serif';
      g.textAlign = 'center';
      g.fillText('ha!', f.x, f.y);
    }
    g.restore();
  }
}
