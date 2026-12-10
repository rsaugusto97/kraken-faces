// Drip: a coolant droplet living in your cooler.
//
// Mood comes from your PC (hot, busy, gaming, idle), your day (breaks, meetings coming
// up), the clock (bedtime) and the weather (umbrella, beanie, sunglasses, Santa hat in
// December). When things are calm Drip has a life of its own: it hops around the tank,
// waves, dances, winks, chases and pops bubbles, and jumps when the CPU suddenly spikes.
// Speech bubbles double as a status readout.

import { TAU, clamp, ease, fmtDuration, hex, mix, pctStr, rgb, rng, roundRect, tempStr, text, textWidth } from '../util.js';
import { blockKind, isBreakLike } from '../schedule.js';
import { describe, weather } from '../weather.js';
import { chips, sensorChips } from '../ui.js';

const BODY = {
  chill: [hex('#a5f5ff'), hex('#3cc4fa'), hex('#1b66d6')],
  hot: [hex('#ffdcb4'), hex('#ff8a4c'), hex('#cf3a24')],
  sleep: [hex('#9cc0ff'), hex('#4479d8'), hex('#213b8c')],
};
const INK = '#0b1630';
const P = 1.06; // pet scale (body is ~260 px tall)
const OY = 506; // floor line
const XMIN = 205;
const XMAX = 435;

const parseHM = (s) => {
  const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};
function inWindow(mins, from, to) {
  if (from == null || to == null || from === to) return false;
  return from < to ? mins >= from && mins < to : mins >= from || mins < to;
}

function droplet(g) {
  g.beginPath();
  g.moveTo(0, -248);
  g.bezierCurveTo(36, -196, 96, -160, 96, -96);
  g.arc(0, -96, 96, 0, Math.PI, false);
  g.bezierCurveTo(-96, -160, -36, -196, 0, -248);
  g.closePath();
}
function star(g, x, y, r, rot = 0) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}
function sparkle(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.quadraticCurveTo(x, y, x, y - r);
  g.fill();
}
function heart(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.2, x, y - s * 0.45);
  g.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  g.fill();
}
function note(g, x, y, s) {
  g.beginPath();
  g.ellipse(x, y, s * 0.55, s * 0.4, -0.4, 0, TAU);
  g.fill();
  g.fillRect(x + s * 0.4, y - s * 1.6, s * 0.16, s * 1.6);
  g.beginPath();
  g.moveTo(x + s * 0.56, y - s * 1.6);
  g.quadraticCurveTo(x + s * 1.2, y - s * 1.2, x + s * 1.0, y - s * 0.7);
  g.lineTo(x + s * 0.56, y - s * 1.1);
  g.fill();
}
function teardrop(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y - 10 * s);
  g.quadraticCurveTo(x + 7 * s, y, x, y + 5 * s);
  g.quadraticCurveTo(x - 7 * s, y, x, y - 10 * s);
  g.fill();
}
function wrapLines(g, str, maxW, size, weight) {
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const tryLine = cur ? `${cur} ${w}` : w;
    if (textWidth(g, tryLine, size, weight) > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = tryLine;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

/** Stubby arm. side: -1 left, 1 right. a: radians from straight down, positive = raised outward. */
function arm(g, side, a, color) {
  g.save();
  g.translate(side * 84, -82);
  g.rotate(-side * a);
  g.fillStyle = color;
  roundRect(g, -10, -6, 20, 46, 10);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(g, -6, 0, 6, 26, 3);
  g.fill();
  g.restore();
}
const handPos = (side, a) => [side * 84 + Math.sin(a) * side * 40, -82 + Math.cos(a) * 40];

export default function createPet() {
  const R = rng(99);
  const bubbles = Array.from({ length: 24 }, () => ({ x: 40 + R() * 560, y: R() * 640, r: 2 + R() * 6, s: 0.6 + R() * 0.8, ph: R() * TAU }));
  const weeds = [
    { x: 78, h: 120, n: 3, c: '#2f9e7a' },
    { x: 566, h: 140, n: 3, c: '#2a8f8a' },
    { x: 140, h: 70, n: 2, c: '#3fb07f' },
  ];
  let x = 320;
  let hop = null; // { from, to, t }
  let hopTarget = null;
  let jumpY = 0;
  let land = 0; // squash after landing
  let facing = 0; // -1..1 eyes direction
  let blinkT = 2;
  let blink = 0;
  let look = [0, 0];
  let lookTarget = [0, 0];
  let lookT = 1;
  let heat = 0;
  let sleepy = 0;
  let action = null; // { name, t, dur, ... }
  let actionTimer = 3;
  let msgIndex = 0;
  let msgClock = 0;
  let bubbleA = 0;
  let lastMsg = '';
  let loadAvg = null;
  let wasHot = false;
  let relief = 0;
  const fx = []; // floating effects: z, heart, note, bang, dust, pop
  const sweat = [];
  let sweatTimer = 0;
  let zTimer = 0;
  let noteTimer = 0;
  let toy = null; // bubble Drip chases

  function chooseMood(env) {
    const { sys, settings, now } = env;
    const cfg = settings.pet;
    const mins = now.getHours() * 60 + now.getMinutes();
    const hotLimit = cfg.hot ?? 80;
    const hot = (sys.cpuTemp ?? 0) >= hotLimit || (sys.gpuTemp ?? 0) >= hotLimit + 3;
    const gaming = (sys.gpuLoad ?? 0) >= 0.6;
    const busy = (sys.cpuLoad ?? 0) >= 0.6;
    const asleep = inWindow(mins, parseHM(cfg.sleepFrom), parseHM(cfg.sleepTo));
    const ds = env.dayStatus;
    const onBreak = ds.state === 'during' && isBreakLike(ds.current.label);
    if (hot) return { mood: 'hot', ds };
    if (gaming) return { mood: 'gaming', ds };
    if (busy) return { mood: 'busy', ds };
    if (asleep) return { mood: 'sleep', ds };
    if (onBreak) return { mood: 'stretch', ds };
    if (sys.idleSeconds > 15 * 60) return { mood: 'drowsy', ds };
    return { mood: 'chill', ds };
  }

  function messages(env, mood, ds) {
    const { sys, settings, now } = env;
    const u = settings.units;
    const w = weather.data;
    if (mood === 'hot') return { urgent: true, list: [`Toasty! CPU ${tempStr(sys.cpuTemp, u)}${sys.gpuTemp != null ? `, GPU ${tempStr(sys.gpuTemp, u)}` : ''}`] };
    if (relief > 0) return { urgent: true, list: ['Phew, cooling down…'] };
    if (ds.state === 'during' && ds.nextBlock && blockKind(ds.nextBlock.label) === 'meeting' && ds.left <= ds.warn) {
      return { urgent: true, list: [`${ds.nextBlock.label} in ${fmtDuration(ds.left)}!`] };
    }
    if (mood === 'stretch') return { urgent: true, list: [`${ds.current.label}! Stand up and stretch`] };
    if (mood === 'sleep') return { urgent: false, list: [] };
    const list = [];
    const h = now.getHours();
    if (mood === 'gaming') list.push(`GG! GPU ${pctStr(sys.gpuLoad)} · ${tempStr(sys.gpuTemp, u)}`);
    if (mood === 'busy') list.push(`Crunching… CPU ${pctStr(sys.cpuLoad)}`);
    if (sys.cpuTemp != null) list.push(`CPU ${tempStr(sys.cpuTemp, u)} · ${mood === 'chill' ? 'all chill' : pctStr(sys.cpuLoad) + ' load'}`);
    if (ds.state === 'during') list.push(`${fmtDuration(ds.left)} left of ${ds.current.label}`);
    if (w) {
      const d = describe(w.code);
      list.push(`${tempStr(w.temp, u)} and ${d.text.toLowerCase()} outside`);
      const rainSoon = (w.hours || []).filter((x) => x.t > Date.now()).slice(0, 3).some((x) => x.pop >= 60);
      if (rainSoon && d.kind !== 'rain' && d.kind !== 'storm') list.push('Rain soon. Grab an umbrella!');
    }
    if (sys.ramPct != null && sys.ramPct > 0.8) list.push(`RAM ${pctStr(sys.ramPct)} full. So many tabs!`);
    if (mood === 'drowsy') list.push('So quiet in here…');
    if (h >= 5 && h < 11) list.push('Good morning!');
    if (h >= 22 || h < 2) list.push('Getting late… bed soon?');
    if (ds.state === 'after') list.push('Work’s done. Nice job today!');
    return { urgent: false, list };
  }

  function startAction(mood, sysLoad) {
    const calm = mood === 'chill' || mood === 'drowsy';
    if (!calm) return;
    const pool = mood === 'drowsy' ? ['yawn', 'hop', 'yawn'] : ['hop', 'hop', 'wave', 'dance', 'bubble', 'look', 'wink'];
    const name = pool[Math.floor(Math.random() * pool.length)];
    if (name === 'hop') {
      let to = XMIN + Math.random() * (XMAX - XMIN);
      if (Math.abs(to - x) < 60) to = x > 320 ? XMIN + 20 : XMAX - 20;
      hopTarget = to;
      action = { name, t: 0, dur: 99 };
    } else if (name === 'bubble') {
      const side = x > 320 ? -1 : 1;
      toy = { x: x + side * 70, y: 600, r: 16, popped: false };
      action = { name, t: 0, dur: 99 };
    } else {
      const dur = { wave: 2.6, dance: 3.6, look: 2.4, wink: 1.6, yawn: 2.6 }[name];
      action = { name, t: 0, dur };
      if (name === 'wink' || name === 'look') fx.push({ k: 'heart', x: x + 70, y: OY - 250, a: 1, v: 30 });
    }
  }

  function drawBubble(g, msg, alpha, bx, bottom, maxW, side = 0) {
    if (alpha <= 0.01 || !msg) return;
    const size = 24;
    const lines = wrapLines(g, msg, maxW, size, 800);
    const w = Math.max(...lines.map((l) => textWidth(g, l, size, 800))) + 44;
    const h = lines.length * 30 + 24;
    // side bubbles (when the umbrella is up) sit beside Drip instead of above
    const want = side ? bx + side * (w / 2 + 70) : bx;
    const cx = side
      ? clamp(want, 42 + w / 2, 598 - w / 2)
      : clamp(want, Math.min(320, 110 + w / 2), Math.max(320, 530 - w / 2));
    const xx = cx - w / 2;
    const y = bottom - h;
    bx = clamp(bx, xx + 30, xx + w - 30); // keep the tail under the bubble
    g.save();
    g.globalAlpha = alpha;
    const sc = 0.9 + 0.1 * alpha;
    g.translate(bx, bottom + 12);
    g.scale(sc, sc);
    g.translate(-bx, -(bottom + 12));
    g.fillStyle = 'rgba(255,255,255,0.97)';
    g.shadowColor = 'rgba(0,10,30,0.35)';
    g.shadowBlur = 18;
    roundRect(g, xx, y, w, h, 22);
    g.fill();
    g.beginPath();
    g.moveTo(bx - 10, y + h - 1);
    g.lineTo(bx + 2, y + h + 15);
    g.lineTo(bx + 13, y + h - 1);
    g.fill();
    g.shadowBlur = 0;
    lines.forEach((l, i) => text(g, l, cx, y + 39 + i * 30, { size, weight: 800, color: INK }));
    g.restore();
  }

  return {
    render(g, env) {
      const { sys, settings, dt, t, now } = env;
      const { mood, ds } = chooseMood(env);
      const w = weather.data;
      const wd = w ? describe(w.code) : null;
      const raining = wd && (wd.kind === 'rain' || wd.kind === 'storm');
      const cold = w && (wd.kind === 'snow' || w.temp <= 4);
      const sunny = w && wd.kind === 'clear' && w.temp >= 24 && w.isDay;
      const december = now.getMonth() === 11;

      heat += ((mood === 'hot' ? 1 : 0) - heat) * ease(dt, 1.5);
      sleepy += ((mood === 'sleep' ? 1 : 0) - sleepy) * ease(dt, 1);

      // ---- reactions ----
      if (sys.cpuLoad != null) {
        if (loadAvg == null) loadAvg = sys.cpuLoad;
        if (sys.cpuLoad - loadAvg > 0.3 && mood !== 'sleep' && (!action || action.name !== 'surprise')) {
          action = { name: 'surprise', t: 0, dur: 1.1 };
          hop = null;
          fx.push({ k: 'bang', x, y: OY - 300, a: 1, v: 10 });
        }
        loadAvg += (sys.cpuLoad - loadAvg) * ease(dt, 0.4);
      }
      if (wasHot && mood !== 'hot') relief = 4;
      wasHot = mood === 'hot';
      relief = Math.max(0, relief - dt);

      // ---- idle life ----
      if (mood !== 'chill' && mood !== 'drowsy' && action && action.name !== 'surprise') {
        action = null;
        hop = null;
        toy = null;
      }
      if (!action) {
        actionTimer -= dt;
        if (actionTimer <= 0) {
          startAction(mood);
          actionTimer = 3 + Math.random() * 5;
        }
      }
      // hopping toward a target
      if (action && action.name === 'hop') {
        if (!hop) {
          const dir = Math.sign(hopTarget - x);
          const to = Math.abs(hopTarget - x) < 50 ? hopTarget : x + dir * 46;
          hop = { from: x, to, t: 0 };
        }
        hop.t += dt / 0.48;
        const p = Math.min(1, hop.t);
        x = hop.from + (hop.to - hop.from) * p;
        jumpY = -Math.sin(p * Math.PI) * 42;
        facing += (Math.sign(hop.to - hop.from) - facing) * ease(dt, 10);
        if (p >= 1) {
          land = 1;
          fx.push({ k: 'dust', x: x - 30, y: OY, a: 0.7, v: -1 }, { k: 'dust', x: x + 30, y: OY, a: 0.7, v: 1 });
          hop = null;
          if (Math.abs(x - hopTarget) < 1) {
            action = null;
            jumpY = 0;
          }
        }
      } else if (action && action.name === 'bubble' && toy) {
        toy.y -= dt * 70;
        facing += (Math.sign(toy.x - x) * 0.8 - facing) * ease(dt, 6);
        lookTarget = [Math.sign(toy.x - x) * 6, -6];
        const headY = OY - 250 * P;
        if (!toy.popped && toy.y < headY + 40) {
          // jump and pop it
          action.jump = (action.jump || 0) + dt / 0.5;
          jumpY = -Math.sin(Math.min(1, action.jump) * Math.PI) * 50;
          if (action.jump > 0.45) {
            toy.popped = true;
            fx.push({ k: 'pop', x: toy.x, y: toy.y, a: 1, v: 0 });
          }
        }
        if (toy.popped && (action.jump || 0) >= 1) {
          jumpY = 0;
          land = 1;
          action = null;
          toy = null;
        } else if (toy.popped) {
          action.jump += dt / 0.5;
          jumpY = -Math.sin(Math.min(1, action.jump) * Math.PI) * 50;
        }
      } else if (action && action.name === 'surprise') {
        const p = action.t / 0.6;
        jumpY = p < 1 ? -Math.sin(p * Math.PI) * 36 : 0;
      } else {
        jumpY += (0 - jumpY) * ease(dt, 12);
        facing += (0 - facing) * ease(dt, 3);
      }
      if (action) {
        action.t += dt;
        if (action.t >= action.dur) action = null;
      }
      land = Math.max(0, land - dt * 4);

      // ---- tank ----
      const night = now.getHours() >= 21 || now.getHours() < 7;
      let top = night ? hex('#08183a') : hex('#1170a8');
      let bot = night ? hex('#040a1a') : hex('#0a2f52');
      top = mix(top, hex('#5a2414'), heat * 0.6);
      bot = mix(bot, hex('#260a06'), heat * 0.6);
      top = mix(top, hex('#060c22'), sleepy * 0.5);
      const bg = g.createLinearGradient(0, 0, 0, 640);
      bg.addColorStop(0, rgb(top));
      bg.addColorStop(1, rgb(bot));
      g.fillStyle = bg;
      g.fillRect(0, 0, 640, 640);
      if (!night) {
        g.save();
        g.globalAlpha = 0.08 * (1 - sleepy);
        g.fillStyle = '#d6f2ff';
        for (let i = 0; i < 4; i++) {
          const rx = 110 + i * 140 + Math.sin(t * 0.2 + i) * 20;
          g.beginPath();
          g.moveTo(rx, 0);
          g.lineTo(rx + 56, 0);
          g.lineTo(rx - 60, 640);
          g.lineTo(rx - 150, 640);
          g.closePath();
          g.fill();
        }
        g.restore();
      }
      const rise = 25 + (sys.cpuLoad ?? 0.1) * 120;
      g.strokeStyle = 'rgba(200,240,255,0.4)';
      g.lineWidth = 2;
      for (const b of bubbles) {
        b.y -= dt * rise * b.s;
        b.ph += dt * 2;
        if (b.y < -10) {
          b.y = 650;
          b.x = 40 + Math.random() * 560;
        }
        g.beginPath();
        g.arc(b.x + Math.sin(b.ph) * 4, b.y, b.r, 0, TAU);
        g.stroke();
      }
      // seaweed
      for (const wd2 of weeds) {
        for (let k = 0; k < wd2.n; k++) {
          const bx = wd2.x + k * 14 - 14;
          const h = wd2.h * (0.75 + k * 0.15);
          g.strokeStyle = rgb(mix(hex(wd2.c), hex('#06101e'), night ? 0.55 : 0.1));
          g.lineWidth = 9;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(bx, 560);
          for (let i = 1; i <= 6; i++) {
            const yy = 560 - (h * i) / 6;
            const sway = Math.sin(t * 1.4 + i * 0.6 + k + wd2.x) * i * 3;
            g.lineTo(bx + sway, yy);
          }
          g.stroke();
        }
      }
      // floor
      const floor = g.createLinearGradient(0, 495, 0, 640);
      floor.addColorStop(0, night ? '#123049' : '#2a6f86');
      floor.addColorStop(1, '#05141f');
      g.fillStyle = floor;
      g.beginPath();
      g.ellipse(320, 612, 390, 114, 0, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.07)';
      for (const [px, py, pr] of [[170, 528, 14], [226, 548, 8], [450, 524, 11], [492, 552, 16], [110, 570, 10], [540, 585, 9]]) {
        g.beginPath();
        g.ellipse(px, py, pr * 1.4, pr * 0.7, 0, 0, TAU);
        g.fill();
      }
      // the bubble toy
      if (toy && !toy.popped) {
        g.save();
        g.strokeStyle = 'rgba(220,250,255,0.9)';
        g.lineWidth = 3;
        g.fillStyle = 'rgba(200,240,255,0.18)';
        g.beginPath();
        g.arc(toy.x + Math.sin(t * 3) * 4, toy.y, toy.r, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.beginPath();
        g.arc(toy.x - 5 + Math.sin(t * 3) * 4, toy.y - 6, 4, 0, TAU);
        g.fill();
        g.restore();
      }

      // ---- body animation ----
      let bob = Math.sin(t * 1.6) * 6;
      let sx = 1 + Math.sin(t * 1.6 + Math.PI / 2) * 0.02;
      let sy = 2 - sx;
      let tilt = 0;
      const act = action ? action.name : null;
      if (mood === 'sleep') {
        bob = 0;
        sy = 1 + Math.sin(t * 0.9) * 0.03;
        sx = 2 - sy;
      } else if (mood === 'gaming') {
        const b = Math.abs(Math.sin(t * 4.2));
        bob = -b * 16;
        sy = 0.93 + b * 0.1;
        sx = 2 - sy;
      } else if (mood === 'busy') {
        bob = Math.sin(t * 6) * 2;
      } else if (mood === 'hot') {
        bob = Math.sin(t * 2) * 2;
        sx = 1.06 + Math.sin(t * 2) * 0.01;
        sy = 0.94;
      } else if (mood === 'stretch') {
        const s = Math.max(0, Math.sin(t * 1.3));
        sy = 1 + s * 0.12;
        sx = 1 - s * 0.06;
        bob = 0;
      }
      if (act === 'dance') {
        tilt = Math.sin(t * 7) * 0.12;
        bob = -Math.abs(Math.sin(t * 7)) * 12;
      }
      if (hop || jumpY < -2) {
        bob = 0;
        sy = 1.08;
        sx = 0.94;
      }
      if (land > 0) {
        sy = 1 - land * 0.14;
        sx = 1 + land * 0.12;
      }

      // blinking & looking
      blinkT -= dt;
      if (blinkT <= 0) {
        blink = 1;
        blinkT = 2.2 + Math.random() * 4;
        if (Math.random() < 0.2) blinkT = 0.25; // double blink
      }
      blink = Math.max(0, blink - dt * 7);
      const lidBlink = blink > 0 ? Math.sin((1 - blink) * Math.PI) : 0;
      lookT -= dt;
      if (lookT <= 0 && act !== 'bubble') {
        lookTarget = Math.random() < 0.4 ? [0, 0] : [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 7];
        lookT = 1.5 + Math.random() * 3;
      }
      if (act === 'look') lookTarget = [0, 2];
      look[0] += (lookTarget[0] + facing * 7 - look[0]) * ease(dt, 8);
      look[1] += (lookTarget[1] - look[1]) * ease(dt, 8);

      // arm poses
      let aL = 0.35 + Math.sin(t * 1.6) * 0.05;
      let aR = 0.35 + Math.sin(t * 1.6 + 1) * 0.05;
      let armsFront = false;
      if (mood === 'sleep') aL = aR = 0.12;
      if (mood === 'stretch') {
        aL = aR = 2.7 + Math.sin(t * 1.3) * 0.25;
      }
      if (mood === 'hot') aR = 2.3 + Math.sin(t * 16) * 0.35; // fanning itself
      if (mood === 'gaming' || mood === 'busy') {
        aL = aR = -0.55 + Math.sin(t * (mood === 'busy' ? 20 : 9)) * 0.08;
        armsFront = true;
      }
      if (act === 'wave') aR = 2.5 + Math.sin(t * 10) * 0.4;
      if (act === 'dance') {
        aL = 1.5 + Math.sin(t * 7) * 0.9;
        aR = 1.5 - Math.sin(t * 7) * 0.9;
      }
      if (act === 'yawn') aL = aR = 2.2 + Math.sin(action.t * 2) * 0.3;
      if (act === 'surprise') aL = aR = 2.0;
      if (hop) aL = aR = 1.0;
      if (raining && mood !== 'sleep' && mood !== 'gaming' && mood !== 'busy') aR = 2.75; // holding the umbrella

      // shadow
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.ellipse(x, OY + 4, 84 * sx * (1 + jumpY / 260), 12, 0, 0, TAU);
      g.fill();

      // ---- the pet ----
      g.save();
      g.translate(x, OY + bob + jumpY);
      g.rotate(tilt);
      g.scale(P * sx, P * sy);

      const base = mood === 'sleep' ? BODY.sleep : BODY.chill;
      const c0 = mix(base[0], BODY.hot[0], heat);
      const c1 = mix(base[1], BODY.hot[1], heat);
      const c2 = mix(base[2], BODY.hot[2], heat);
      const armC = rgb(mix(c1, c2, 0.35));
      if (!armsFront) {
        arm(g, -1, aL, armC);
        arm(g, 1, aR, armC);
      }
      const body = g.createRadialGradient(-34, -150, 10, 0, -110, 175);
      body.addColorStop(0, rgb(c0));
      body.addColorStop(0.45, rgb(c1));
      body.addColorStop(1, rgb(c2));
      g.save();
      g.shadowColor = rgb(c1, 0.6);
      g.shadowBlur = 40;
      droplet(g);
      g.fillStyle = body;
      g.fill();
      g.restore();
      g.fillStyle = 'rgba(255,255,255,0.6)';
      g.beginPath();
      g.ellipse(-44, -156, 13, 27, -0.45, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(-30, -118, 5, 0, TAU);
      g.fill();
      // cheeks
      const blush = act === 'look' || act === 'wink' ? 0.6 : 0.34;
      g.fillStyle = `rgba(255,110,150,${blush + heat * 0.2})`;
      g.beginPath();
      g.ellipse(-56, -78, 14, 8, 0, 0, TAU);
      g.ellipse(56, -78, 14, 8, 0, 0, TAU);
      g.fill();

      // eyes
      const ex = 33;
      const ey = -106;
      g.fillStyle = INK;
      g.strokeStyle = INK;
      g.lineCap = 'round';
      g.lineWidth = 5.5;
      const closedArc = (cx, cy, up) => {
        g.beginPath();
        if (up) g.arc(cx, cy + 8, 12, 1.2 * Math.PI, 1.8 * Math.PI);
        else g.arc(cx, cy - 6, 12, 0.2 * Math.PI, 0.8 * Math.PI);
        g.stroke();
      };
      if (sunny && mood !== 'sleep') {
        g.fillStyle = '#10131c';
        for (const s of [-1, 1]) {
          roundRect(g, s * ex - 25 + look[0] * 0.3, ey - 16, 50, 32, 13);
          g.fill();
        }
        g.fillRect(-12, ey - 8, 24, 5);
        g.fillStyle = 'rgba(255,255,255,0.4)';
        g.fillRect(-ex - 15, ey - 9, 11, 4);
        g.fillRect(ex - 15, ey - 9, 11, 4);
      } else if (mood === 'sleep') {
        closedArc(-ex, ey, false);
        closedArc(ex, ey, false);
      } else if (mood === 'stretch' || act === 'dance' || act === 'yawn') {
        closedArc(-ex, ey, true);
        closedArc(ex, ey, true);
      } else if (mood === 'gaming') {
        g.fillStyle = '#ffd84a';
        g.lineWidth = 3;
        for (const s of [-1, 1]) {
          star(g, s * ex + look[0] * 0.3, ey, 18, Math.sin(t * 3) * 0.2);
          g.fill();
          g.stroke();
        }
      } else {
        const lid = mood === 'busy' ? 0.38 : mood === 'drowsy' ? 0.55 : mood === 'hot' ? 0.45 : 0;
        const big = act === 'surprise' ? 1.25 : act === 'look' ? 1.12 : 1;
        for (const s of [-1, 1]) {
          if (act === 'wink' && s === 1) {
            closedArc(s * ex, ey, true);
            continue;
          }
          const cx = s * ex + look[0];
          const cy = ey + look[1];
          const ry = 18 * big * (1 - lidBlink * 0.92);
          g.save();
          if (lid) {
            g.beginPath();
            g.rect(cx - 22, cy - 18 + 36 * lid, 44, 44);
            g.clip();
          }
          g.fillStyle = INK;
          g.beginPath();
          g.ellipse(cx, cy, 14 * big, ry, 0, 0, TAU);
          g.fill();
          if (ry > 6) {
            g.fillStyle = '#fff';
            g.beginPath();
            g.arc(cx - 4.5, cy - 6.5 + 36 * lid * 0.5, 5 * big, 0, TAU);
            g.fill();
            g.beginPath();
            g.arc(cx + 4.5, cy + 6.5, 2.2 * big, 0, TAU);
            g.fill();
          }
          g.restore();
          if (lid) {
            g.strokeStyle = INK;
            g.lineWidth = 4.5;
            g.beginPath();
            const ly = cy - 18 + 36 * lid;
            const tl = mood === 'busy' ? s * 4 : mood === 'hot' ? -s * 3 : 0;
            g.moveTo(cx - 16, ly - tl);
            g.lineTo(cx + 16, ly + tl);
            g.stroke();
          }
        }
      }

      // mouth
      g.strokeStyle = INK;
      g.fillStyle = INK;
      g.lineWidth = 5;
      const my = -72;
      if (act === 'yawn' || act === 'surprise') {
        const o = act === 'yawn' ? 8 + Math.sin(Math.min(1, action.t / action.dur) * Math.PI) * 9 : 9;
        g.beginPath();
        g.ellipse(0, my, o * 0.8, o, 0, 0, TAU);
        g.fill();
      } else if (mood === 'sleep' || mood === 'drowsy') {
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(0, my, 6, 4 + (mood === 'sleep' ? Math.sin(t * 0.9) * 1.5 : 0), 0, 0, TAU);
        g.stroke();
      } else if (mood === 'gaming' || mood === 'stretch' || act === 'dance' || act === 'wave' || act === 'wink') {
        g.beginPath();
        g.arc(0, my - 4, 17, 0, Math.PI);
        g.closePath();
        g.fill();
        g.fillStyle = '#ff7a9c';
        g.beginPath();
        g.ellipse(0, my + 7, 8, 4, 0, 0, TAU);
        g.fill();
      } else if (mood === 'hot') {
        g.lineWidth = 4;
        g.beginPath();
        for (let i = 0; i <= 12; i++) {
          const mx = -16 + (i / 12) * 32;
          const yy = my + Math.sin(i * 1.6 + t * 6) * 3;
          i ? g.lineTo(mx, yy) : g.moveTo(mx, yy);
        }
        g.stroke();
      } else if (mood === 'busy') {
        g.beginPath();
        g.moveTo(-10, my);
        g.quadraticCurveTo(2, my + 4, 12, my - 3);
        g.stroke();
      } else {
        g.beginPath();
        g.arc(look[0] * 0.3, my - 10, 14, 0.18 * Math.PI, 0.82 * Math.PI);
        g.stroke();
      }

      // gadgets held in front
      if (mood === 'gaming') {
        g.fillStyle = '#2b2f3d';
        roundRect(g, -46, -46, 92, 38, 18);
        g.fill();
        g.fillStyle = '#ffffff';
        g.fillRect(-32, -29, 14, 4);
        g.fillRect(-27, -34, 4, 14);
        for (const [bx, by, c] of [[24, -33, '#ff6b8a'], [33, -26, '#5ab4ff'], [24, -20, '#7ee08a']]) {
          g.fillStyle = c;
          g.beginPath();
          g.arc(bx, by, 4, 0, TAU);
          g.fill();
        }
      } else if (mood === 'busy') {
        g.fillStyle = '#c9d2e3';
        roundRect(g, -52, -12, 104, 12, 5);
        g.fill();
        g.fillStyle = '#2b2f3d';
        roundRect(g, -44, -56, 88, 46, 7);
        g.fill();
        g.fillStyle = '#7ee0ff';
        g.beginPath();
        g.arc(0, -33, 6, 0, TAU);
        g.fill();
      }
      if (armsFront) {
        arm(g, -1, aL, armC);
        arm(g, 1, aR, armC);
      }

      // hats
      if (mood === 'sleep') {
        // floppy nightcap
        g.fillStyle = '#5b6ee8';
        g.beginPath();
        g.moveTo(-56, -182);
        g.quadraticCurveTo(-10, -300, 70, -250);
        g.quadraticCurveTo(30, -235, 56, -182);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.35)';
        g.lineWidth = 6;
        for (const k of [0.35, 0.6]) {
          g.beginPath();
          g.moveTo(-56 + 40 * k, -182 - 80 * k);
          g.lineTo(56 - 10 * k, -182 - 40 * k);
          g.stroke();
        }
        g.fillStyle = '#eef2ff';
        roundRect(g, -64, -196, 128, 22, 11);
        g.fill();
        g.beginPath();
        g.arc(74, -250, 12, 0, TAU);
        g.fill();
      } else if (december) {
        // Santa hat
        g.fillStyle = '#e53945';
        g.beginPath();
        g.moveTo(-58, -182);
        g.quadraticCurveTo(-6, -310, 64, -268);
        g.quadraticCurveTo(26, -246, 58, -182);
        g.closePath();
        g.fill();
        g.fillStyle = '#ffffff';
        roundRect(g, -66, -198, 132, 26, 13);
        g.fill();
        g.beginPath();
        g.arc(68 + Math.sin(t * 2) * 2, -266, 14, 0, TAU);
        g.fill();
      } else if (cold) {
        g.fillStyle = '#ef4444';
        g.beginPath();
        g.moveTo(-60, -176);
        g.quadraticCurveTo(0, -306, 60, -176);
        g.closePath();
        g.fill();
        g.fillStyle = '#fecaca';
        roundRect(g, -66, -190, 132, 22, 11);
        g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(0, -246, 14, 0, TAU);
        g.fill();
      }

      // umbrella in the raised right hand
      if (raining && mood !== 'sleep' && mood !== 'gaming' && mood !== 'busy') {
        const [hx, hy] = handPos(1, aR);
        const ux = hx - 40;
        const uy = -318;
        g.strokeStyle = '#e2e8f0';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(hx, hy + 10);
        g.lineTo(ux, uy);
        g.stroke();
        g.fillStyle = '#ff5d73';
        g.beginPath();
        g.arc(ux, uy, 96, Math.PI, 0);
        for (let i = 0; i < 4; i++) {
          const x1 = ux + 96 - i * 48;
          g.quadraticCurveTo(x1 - 24, uy - 15, x1 - 48, uy);
        }
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(0,0,0,0.14)';
        g.beginPath();
        g.moveTo(ux, uy - 96);
        g.quadraticCurveTo(ux - 30, uy - 50, ux - 48, uy);
        g.lineTo(ux, uy);
        g.closePath();
        g.fill();
      }
      g.restore();

      // ---- effects ----
      const headX = x;
      const headY = OY + bob + jumpY - 250 * P * sy;
      if (mood === 'sleep') {
        zTimer -= dt;
        if (zTimer <= 0) {
          fx.push({ k: 'z', x: headX + 60, y: headY + 30, a: 1, v: 18 + Math.random() * 10 });
          zTimer = 1.6;
        }
      }
      if (act === 'dance') {
        noteTimer -= dt;
        if (noteTimer <= 0) {
          fx.push({ k: 'note', x: headX + (Math.random() < 0.5 ? -90 : 90), y: headY + 60, a: 1, v: 0 });
          noteTimer = 0.6;
        }
      }
      if (mood === 'hot' || mood === 'busy') {
        sweatTimer -= dt;
        if (sweatTimer <= 0) {
          const side = Math.random() < 0.5 ? -1 : 1;
          sweat.push({ x: x + side * (64 + Math.random() * 18), y: OY - 190 + Math.random() * 30, v: 0, a: 1 });
          sweatTimer = mood === 'hot' ? 0.5 : 1.4;
        }
      }
      g.fillStyle = 'rgba(170,225,255,0.95)';
      for (let i = sweat.length - 1; i >= 0; i--) {
        const s = sweat[i];
        s.v += dt * 140;
        s.y += s.v * dt;
        s.a -= dt * 0.9;
        if (s.a <= 0) {
          sweat.splice(i, 1);
          continue;
        }
        g.globalAlpha = s.a;
        teardrop(g, s.x, s.y, 1.3);
      }
      g.globalAlpha = 1;
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        f.a -= dt * (f.k === 'pop' ? 2.2 : f.k === 'dust' ? 1.6 : 0.4);
        if (f.a <= 0) {
          fx.splice(i, 1);
          continue;
        }
        g.save();
        g.globalAlpha = f.a;
        if (f.k === 'z') {
          f.y -= dt * 24;
          f.x += dt * 10;
          f.v += dt * 4;
          text(g, 'z', f.x, f.y, { size: f.v, weight: 900, color: '#d6e4ff' });
        } else if (f.k === 'heart') {
          f.y -= dt * 30;
          g.fillStyle = '#ff6b9a';
          heart(g, f.x + Math.sin(f.y / 12) * 4, f.y, 14);
        } else if (f.k === 'note') {
          f.y -= dt * 40;
          g.fillStyle = '#fff3a8';
          note(g, f.x + Math.sin(f.y / 10) * 5, f.y, 14);
        } else if (f.k === 'bang') {
          f.y -= dt * 8;
          text(g, '!', f.x, f.y, { size: 64, weight: 900, color: '#ffd84a', shadow: 10 });
        } else if (f.k === 'dust') {
          f.x += f.v * dt * 40;
          g.fillStyle = 'rgba(220,240,255,0.6)';
          g.beginPath();
          g.arc(f.x, f.y - 4, 10 * (1.6 - f.a), 0, TAU);
          g.fill();
        } else if (f.k === 'pop') {
          g.strokeStyle = 'rgba(230,250,255,0.95)';
          g.lineWidth = 3;
          g.lineCap = 'round';
          const r = 16 + (1 - f.a) * 26;
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * TAU;
            g.beginPath();
            g.moveTo(f.x + Math.cos(a) * r * 0.7, f.y + Math.sin(a) * r * 0.7);
            g.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r);
            g.stroke();
          }
        }
        g.restore();
      }
      if (mood === 'hot') {
        g.strokeStyle = 'rgba(255,170,120,0.6)';
        g.lineWidth = 3.5;
        for (let k = -1; k <= 1; k++) {
          const hx = headX + k * 38;
          const r2 = (t * 30 + k * 20) % 60;
          g.globalAlpha = 1 - r2 / 60;
          g.beginPath();
          for (let i = 0; i <= 10; i++) {
            const yy = headY - 26 - i * 4 - r2;
            const xx = hx + Math.sin(i * 0.9 + t * 4) * 5;
            i ? g.lineTo(xx, yy) : g.moveTo(xx, yy);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (mood === 'gaming' || mood === 'stretch') {
        g.fillStyle = mood === 'gaming' ? '#ffe680' : '#c8ffe4';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + t * 0.6;
          const r = 160 + Math.sin(t * 2 + i) * 10;
          const s = 7 + Math.sin(t * 4 + i * 2) * 3;
          sparkle(g, x + Math.cos(a) * r, OY - 125 + Math.sin(a) * r * 0.75, Math.max(2, s));
        }
      }

      // ---- speech bubble ----
      const { urgent, list } = messages(env, mood, ds);
      let msg = '';
      let show = false;
      if (urgent) {
        msg = list[0];
        show = true;
      } else if (list.length && mood !== 'sleep') {
        msgClock += dt;
        const cycle = msgClock % 13;
        if (msgClock >= 13 * (msgIndex + 1)) msgIndex++;
        msg = list[msgIndex % list.length];
        show = cycle > 1 && cycle < 9;
      }
      if (show && msg) lastMsg = msg;
      bubbleA += ((show ? 1 : 0) - bubbleA) * ease(dt, 6);
      const umbrellaUp = raining && mood !== 'sleep' && mood !== 'gaming' && mood !== 'busy';
      const bubbleBottom = umbrellaUp ? 318 : Math.min(205, OY - 272 * P + jumpY * 0.3 - 8);
      const side = umbrellaUp ? (x > 320 ? -1 : 1) : 0;
      drawBubble(g, show ? msg : lastMsg, bubbleA, x, bubbleBottom, umbrellaUp ? 236 : 380, side);

      // ---- name and stats ----
      const name = (settings.pet.name || 'Drip').slice(0, 16);
      text(g, name, 320, 560, { size: 26, weight: 900, alpha: 0.95, shadow: 8 });
      if (settings.showStats) {
        const items = sensorChips(sys, settings.units, ['liquid', 'ram']);
        chips(g, items, 320, 597, { size: 18, labelSize: 12, h: 34, gap: 8, fill: 'rgba(0,10,25,0.45)' });
      }
    },
  };
}
