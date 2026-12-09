// Drip: a coolant droplet living in your cooler. Its mood comes from your PC (hot,
// busy, gaming, idle), your day (breaks, meetings coming up), the time (sleeps at
// night) and the weather (umbrella, beanie, sunglasses). It talks in speech bubbles
// that double as a status readout.

import { TAU, ease, fmtDuration, hex, mix, pctStr, rgb, rng, roundRect, tempStr, text, textWidth } from '../util.js';
import { blockKind, dayStatus } from '../schedule.js';
import { describe, weather } from '../weather.js';

const BODY = {
  chill: [hex('#9af3ff'), hex('#38bdf8'), hex('#1b64d0')],
  hot: [hex('#ffd9b0'), hex('#ff8a4c'), hex('#cf3a24')],
  sleep: [hex('#8cb6ff'), hex('#3b6fd0'), hex('#1d3580')],
};
const INK = '#0b1630';
const P = 0.86; // pet scale
const OX = 320;
const OY = 476; // bottom of the body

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

export default function createPet() {
  const R = rng(99);
  const bubbles = Array.from({ length: 26 }, () => ({ x: 40 + R() * 560, y: R() * 640, r: 2 + R() * 6, s: 0.6 + R() * 0.8, ph: R() * TAU }));
  let blinkT = 2;
  let blink = 0;
  let look = [0, 0];
  let lookTarget = [0, 0];
  let lookT = 1;
  let heat = 0;
  let sleepy = 0;
  let msgIndex = 0;
  let msgClock = 0;
  let bubbleA = 0;
  let lastMsg = '';
  const zs = [];
  let zTimer = 0;
  const sweat = [];
  let sweatTimer = 0;

  function chooseMood(env) {
    const { sys, settings, now } = env;
    const cfg = settings.pet;
    const mins = now.getHours() * 60 + now.getMinutes();
    const hotLimit = cfg.hot ?? 80;
    const hot = (sys.cpuTemp ?? 0) >= hotLimit || (sys.gpuTemp ?? 0) >= hotLimit + 3;
    const gaming = (sys.gpuLoad ?? 0) >= 0.6;
    const busy = (sys.cpuLoad ?? 0) >= 0.6;
    const asleep = inWindow(mins, parseHM(cfg.sleepFrom), parseHM(cfg.sleepTo));
    const ds = env.dayStatus || dayStatus(settings.day, now);
    const onBreak = ds.state === 'during' && blockKind(ds.current.label) === 'break';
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
    // Urgent: shown continuously.
    if (mood === 'hot') return { urgent: true, list: [`Toasty! CPU ${tempStr(sys.cpuTemp, u)}${sys.gpuTemp != null ? `, GPU ${tempStr(sys.gpuTemp, u)}` : ''}`] };
    if (ds.state === 'during' && ds.nextBlock && blockKind(ds.nextBlock.label) === 'meeting' && ds.left <= ds.warn) {
      return { urgent: true, list: [`${ds.nextBlock.label} in ${fmtDuration(ds.left)}!`] };
    }
    if (mood === 'stretch') return { urgent: true, list: [`${ds.current.label} — stand up and stretch!`] };
    if (mood === 'sleep') return { urgent: false, list: [] };
    // Rotating tips.
    const list = [];
    const h = now.getHours();
    if (mood === 'gaming') list.push(`GG! GPU at ${pctStr(sys.gpuLoad)}, ${tempStr(sys.gpuTemp, u)}`);
    if (mood === 'busy') list.push(`Crunching… CPU ${pctStr(sys.cpuLoad)}`);
    if (sys.cpuTemp != null) list.push(`CPU ${tempStr(sys.cpuTemp, u)} · ${mood === 'chill' ? 'all chill' : pctStr(sys.cpuLoad) + ' load'}`);
    if (ds.state === 'during') list.push(`${fmtDuration(ds.left)} left of ${ds.current.label}`);
    if (w) {
      const d = describe(w.code);
      list.push(`${tempStr(w.temp, u)} and ${d.text.toLowerCase()} outside`);
      const rainSoon = (w.hours || []).filter((x) => x.t > Date.now()).slice(0, 3).some((x) => x.pop >= 60);
      if (rainSoon && d.kind !== 'rain' && d.kind !== 'storm') list.push('Rain coming soon — grab an umbrella');
    }
    if (sys.ramPct != null && sys.ramPct > 0.8) list.push(`RAM ${pctStr(sys.ramPct)} full — so many tabs`);
    if (mood === 'drowsy') list.push('So quiet in here…');
    if (h >= 5 && h < 11) list.push('Good morning!');
    if (h >= 22 || h < 2) list.push('Getting late… bed soon?');
    if (ds.state === 'after') list.push('Work’s done. Nice job today!');
    return { urgent: false, list };
  }

  function drawBubble(g, msg, alpha, high) {
    if (alpha <= 0.01 || !msg) return;
    const size = 22;
    // With an umbrella up, the bubble sits higher, where the circle is narrower.
    const bottom = high ? 128 : 178;
    const lines = wrapLines(g, msg, high ? 300 : 380, size, 600);
    const w = Math.max(...lines.map((l) => textWidth(g, l, size, 600))) + 40;
    const h = lines.length * 28 + 22;
    const x = OX - w / 2;
    const y = bottom - h;
    g.save();
    g.globalAlpha = alpha;
    g.translate(OX, bottom + 12);
    const sc = 0.92 + 0.08 * alpha;
    g.scale(sc, sc);
    g.translate(-OX, -(bottom + 12));
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.shadowColor = 'rgba(0,0,0,0.3)';
    g.shadowBlur = 16;
    roundRect(g, x, y, w, h, 18);
    g.fill();
    g.beginPath();
    g.moveTo(OX - 10, y + h - 1);
    g.lineTo(OX + 4, y + h + 14);
    g.lineTo(OX + 12, y + h - 1);
    g.fill();
    g.shadowBlur = 0;
    lines.forEach((l, i) => text(g, l, OX, y + 37 + i * 28, { size, weight: 600, color: INK }));
    g.restore();
  }

  return {
    render(g, env) {
      const { sys, settings, dt, t, now } = env;
      const { mood, ds } = chooseMood(env);
      const w = weather.data;
      const wd = w ? describe(w.code) : null;

      heat += ((mood === 'hot' ? 1 : 0) - heat) * ease(dt, 1.5);
      sleepy += ((mood === 'sleep' ? 1 : 0) - sleepy) * ease(dt, 1);

      // --- tank background ---
      const night = now.getHours() >= 21 || now.getHours() < 7;
      let top = night ? hex('#071528') : hex('#0f3d63');
      let bot = night ? hex('#02070f') : hex('#05192b');
      top = mix(top, hex('#4a1c12'), heat * 0.6);
      bot = mix(bot, hex('#1e0805'), heat * 0.6);
      top = mix(top, hex('#050a18'), sleepy * 0.5);
      const bg = g.createLinearGradient(0, 0, 0, 640);
      bg.addColorStop(0, rgb(top));
      bg.addColorStop(1, rgb(bot));
      g.fillStyle = bg;
      g.fillRect(0, 0, 640, 640);

      // light rays
      if (!night) {
        g.save();
        g.globalAlpha = 0.07 * (1 - sleepy);
        g.fillStyle = '#bfe9ff';
        for (let i = 0; i < 4; i++) {
          const x = 120 + i * 130 + Math.sin(t * 0.2 + i) * 20;
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x + 50, 0);
          g.lineTo(x - 70, 640);
          g.lineTo(x - 150, 640);
          g.closePath();
          g.fill();
        }
        g.restore();
      }

      // rising bubbles (faster with load)
      const rise = 25 + (sys.cpuLoad ?? 0.1) * 120;
      g.strokeStyle = 'rgba(190,235,255,0.35)';
      g.lineWidth = 1.5;
      for (const b of bubbles) {
        b.y -= dt * rise * b.s;
        b.ph += dt * 2;
        if (b.y < -10) {
          b.y = 650;
          b.x = 40 + Math.random() * 560;
        }
        const x = b.x + Math.sin(b.ph) * 4;
        g.beginPath();
        g.arc(x, b.y, b.r, 0, TAU);
        g.stroke();
      }

      // floor
      const floor = g.createLinearGradient(0, 470, 0, 640);
      floor.addColorStop(0, night ? '#0d2236' : '#1b4a5e');
      floor.addColorStop(1, '#04101a');
      g.fillStyle = floor;
      g.beginPath();
      g.ellipse(320, 575, 360, 100, 0, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.05)';
      for (const [px, py, pr] of [[180, 520, 14], [232, 535, 8], [430, 515, 11], [470, 540, 16], [120, 560, 10]]) {
        g.beginPath();
        g.ellipse(px, py, pr * 1.4, pr * 0.7, 0, 0, TAU);
        g.fill();
      }

      // --- animation params ---
      let bob = Math.sin(t * 1.6) * 6;
      let sx = 1 + Math.sin(t * 1.6 + Math.PI / 2) * 0.02;
      let sy = 2 - sx;
      if (mood === 'sleep') {
        bob = 0;
        sy = 1 + Math.sin(t * 0.9) * 0.03;
        sx = 2 - sy;
      } else if (mood === 'gaming') {
        const b = Math.abs(Math.sin(t * 4.2));
        bob = -b * 22;
        sy = 0.9 + b * 0.14;
        sx = 2 - sy;
      } else if (mood === 'busy') {
        bob = Math.sin(t * 6) * 3;
      } else if (mood === 'hot') {
        bob = Math.sin(t * 2) * 2;
        sx = 1.06 + Math.sin(t * 2) * 0.01;
        sy = 0.94;
      } else if (mood === 'stretch') {
        const s = Math.max(0, Math.sin(t * 1.3));
        sy = 1 + s * 0.13;
        sx = 1 - s * 0.07;
        bob = 0;
      } else if (mood === 'drowsy') {
        bob = Math.sin(t * 0.8) * 4;
      }

      // blinking & looking around
      blinkT -= dt;
      if (blinkT <= 0) {
        blink = 1;
        blinkT = 2.5 + Math.random() * 4;
      }
      blink = Math.max(0, blink - dt * 7);
      const lidBlink = blink > 0 ? Math.sin((1 - blink) * Math.PI) : 0;
      lookT -= dt;
      if (lookT <= 0) {
        lookTarget = Math.random() < 0.4 ? [0, 0] : [(Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6];
        lookT = 1.5 + Math.random() * 3;
      }
      look[0] += (lookTarget[0] - look[0]) * ease(dt, 8);
      look[1] += (lookTarget[1] - look[1]) * ease(dt, 8);

      // shadow
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.ellipse(OX, OY + 4, 74 * sx * (1 + bob / 200), 11, 0, 0, TAU);
      g.fill();

      // --- body ---
      g.save();
      g.translate(OX, OY + bob);
      g.scale(P * sx, P * sy);

      const base = mood === 'sleep' ? BODY.sleep : BODY.chill;
      const c0 = mix(base[0], BODY.hot[0], heat);
      const c1 = mix(base[1], BODY.hot[1], heat);
      const c2 = mix(base[2], BODY.hot[2], heat);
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
      // highlight
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath();
      g.ellipse(-44, -156, 13, 27, -0.45, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(-30, -118, 5, 0, TAU);
      g.fill();

      // cheeks
      g.fillStyle = `rgba(255,110,150,${0.32 + heat * 0.25})`;
      g.beginPath();
      g.ellipse(-56, -78, 13, 7, 0, 0, TAU);
      g.ellipse(56, -78, 13, 7, 0, 0, TAU);
      g.fill();

      // --- eyes ---
      const sunny = w && wd.kind === 'clear' && w.temp >= 24 && w.isDay;
      const ex = 33;
      const ey = -106;
      g.fillStyle = INK;
      g.strokeStyle = INK;
      g.lineCap = 'round';
      g.lineWidth = 5;
      if (sunny && mood !== 'sleep') {
        // sunglasses
        g.fillStyle = '#10131c';
        for (const s of [-1, 1]) {
          roundRect(g, s * ex - 24, ey - 15, 48, 30, 12);
          g.fill();
        }
        g.fillRect(-12, ey - 8, 24, 5);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(-ex - 14, ey - 9, 10, 4);
        g.fillRect(ex - 14, ey - 9, 10, 4);
      } else if (mood === 'sleep') {
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(s * ex, ey - 6, 12, 0.2 * Math.PI, 0.8 * Math.PI);
          g.stroke();
        }
      } else if (mood === 'stretch') {
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(s * ex, ey + 8, 12, 1.2 * Math.PI, 1.8 * Math.PI);
          g.stroke();
        }
      } else if (mood === 'gaming') {
        g.fillStyle = '#ffd84a';
        g.strokeStyle = INK;
        g.lineWidth = 3;
        for (const s of [-1, 1]) {
          star(g, s * ex + look[0] * 0.3, ey, 17, Math.sin(t * 3) * 0.2);
          g.fill();
          g.stroke();
        }
      } else {
        const lid = mood === 'busy' ? 0.38 : mood === 'drowsy' ? 0.55 : mood === 'hot' ? 0.45 : 0;
        for (const s of [-1, 1]) {
          const x = s * ex + look[0];
          const y = ey + look[1];
          const ry = 17 * (1 - lidBlink * 0.9);
          g.save();
          if (lid) {
            g.beginPath();
            g.rect(x - 20, y - 17 + 34 * lid, 40, 40);
            g.clip();
          }
          g.fillStyle = INK;
          g.beginPath();
          g.ellipse(x, y, 13, ry, 0, 0, TAU);
          g.fill();
          if (ry > 6) {
            g.fillStyle = '#fff';
            g.beginPath();
            g.arc(x - 4, y - 6 + 34 * lid * 0.5, 4.5, 0, TAU);
            g.fill();
            g.beginPath();
            g.arc(x + 4, y + 6, 2, 0, TAU);
            g.fill();
          }
          g.restore();
          if (lid) {
            g.strokeStyle = INK;
            g.lineWidth = 4;
            g.beginPath();
            const ly = y - 17 + 34 * lid;
            const tilt = mood === 'busy' ? s * 4 : mood === 'hot' ? -s * 3 : 0;
            g.moveTo(x - 15, ly - tilt);
            g.lineTo(x + 15, ly + tilt);
            g.stroke();
          }
        }
      }

      // --- mouth ---
      g.strokeStyle = INK;
      g.fillStyle = INK;
      g.lineWidth = 5;
      const my = -72;
      if (mood === 'sleep' || mood === 'drowsy') {
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(0, my, 6, 4 + (mood === 'sleep' ? Math.sin(t * 0.9) * 1.5 : 0), 0, 0, TAU);
        g.stroke();
      } else if (mood === 'gaming' || mood === 'stretch') {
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
          const x = -16 + (i / 12) * 32;
          const y = my + Math.sin(i * 1.6 + t * 6) * 3;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      } else if (mood === 'busy') {
        g.beginPath();
        g.moveTo(-10, my);
        g.quadraticCurveTo(2, my + 4, 12, my - 3);
        g.stroke();
      } else {
        g.beginPath();
        g.arc(0, my - 10, 14, 0.18 * Math.PI, 0.82 * Math.PI);
        g.stroke();
      }

      // --- accessories ---
      const raining = wd && (wd.kind === 'rain' || wd.kind === 'storm');
      const cold = w && (wd.kind === 'snow' || w.temp <= 4);
      if (cold && !raining) {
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
      g.restore(); // body transform

      if (raining) {
        // umbrella floats above, bobbing with the pet
        const ux = OX;
        const uy = OY + bob - 292 * P;
        g.strokeStyle = '#e2e8f0';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(ux, uy);
        g.lineTo(ux, OY + bob - 252 * P);
        g.stroke();
        g.fillStyle = '#ff5d73';
        g.beginPath();
        g.arc(ux, uy, 84, Math.PI, 0);
        for (let i = 0; i < 4; i++) {
          const x1 = ux + 84 - i * 42;
          g.quadraticCurveTo(x1 - 21, uy - 13, x1 - 42, uy);
        }
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(0,0,0,0.15)';
        g.beginPath();
        g.moveTo(ux, uy - 84);
        g.quadraticCurveTo(ux - 28, uy - 46, ux - 42, uy);
        g.lineTo(ux, uy);
        g.closePath();
        g.fill();
      }

      // --- effects ---
      const headX = OX;
      const headY = OY + bob - 240 * P * sy;
      if (mood === 'sleep') {
        zTimer -= dt;
        if (zTimer <= 0) {
          zs.push({ x: headX + 40, y: headY + 20, a: 1, s: 18 + Math.random() * 10 });
          zTimer = 1.6;
        }
      }
      for (let i = zs.length - 1; i >= 0; i--) {
        const z = zs[i];
        z.y -= dt * 22;
        z.x += dt * 10;
        z.a -= dt * 0.28;
        z.s += dt * 4;
        if (z.a <= 0) zs.splice(i, 1);
        else text(g, 'z', z.x, z.y, { size: z.s, weight: 700, color: '#cfe0ff', alpha: z.a });
      }

      if (mood === 'hot' || mood === 'busy') {
        sweatTimer -= dt;
        if (sweatTimer <= 0) {
          const side = Math.random() < 0.5 ? -1 : 1;
          sweat.push({ x: OX + side * (58 + Math.random() * 18), y: OY - 175 + Math.random() * 30, v: 0, a: 1 });
          sweatTimer = mood === 'hot' ? 0.5 : 1.4;
        }
      }
      g.fillStyle = 'rgba(160,220,255,0.9)';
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
        teardrop(g, s.x, s.y, 1.2);
      }
      g.globalAlpha = 1;

      if (mood === 'hot') {
        g.strokeStyle = 'rgba(255,170,120,0.55)';
        g.lineWidth = 3;
        for (let k = -1; k <= 1; k++) {
          const x = OX + k * 34;
          const rise2 = (t * 30 + k * 20) % 60;
          g.globalAlpha = 1 - rise2 / 60;
          g.beginPath();
          for (let i = 0; i <= 10; i++) {
            const y = headY - 20 - i * 4 - rise2;
            const xx = x + Math.sin(i * 0.9 + t * 4) * 5;
            i ? g.lineTo(xx, y) : g.moveTo(xx, y);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (mood === 'gaming' || mood === 'stretch') {
        g.fillStyle = mood === 'gaming' ? '#ffe680' : '#c8ffe4';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + t * 0.6;
          const r = 135 + Math.sin(t * 2 + i) * 10;
          const s = 6 + Math.sin(t * 4 + i * 2) * 3;
          sparkle(g, OX + Math.cos(a) * r, OY - 105 + Math.sin(a) * r * 0.8, Math.max(2, s));
        }
      }
      if (mood === 'busy') {
        g.strokeStyle = 'rgba(255,255,255,0.35)';
        g.lineWidth = 3;
        g.lineCap = 'round';
        for (const s of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const y = OY - 140 + i * 26;
            const x = OX + s * (118 + i * 4);
            const off = ((t * 3 + i) % 1) * 8;
            g.beginPath();
            g.moveTo(x + s * off, y);
            g.lineTo(x + s * (off + 16), y);
            g.stroke();
          }
        }
      }

      // --- speech bubble ---
      const { urgent, list } = messages(env, mood, ds);
      let msg = '';
      let show = false;
      if (urgent) {
        msg = list[0];
        show = true;
      } else if (list.length) {
        msgClock += dt;
        const cycle = msgClock % 13; // 8s shown, 5s hidden
        if (msgClock >= 13 * (msgIndex + 1)) msgIndex++;
        msg = list[msgIndex % list.length];
        show = cycle > 1 && cycle < 9;
      }
      if (show && msg) lastMsg = msg;
      bubbleA += ((show ? 1 : 0) - bubbleA) * ease(dt, 6);
      drawBubble(g, show ? msg : lastMsg, bubbleA, raining);

      // --- name and stats ---
      const name = (settings.pet.name || 'Drip').slice(0, 16);
      text(g, name, 320, 548, { size: 22, weight: 700, alpha: 0.9 });
      if (settings.showStats) {
        const parts = [];
        if (sys.cpuTemp != null) parts.push(`CPU ${tempStr(sys.cpuTemp, settings.units)}`);
        if (sys.gpuTemp != null) parts.push(`GPU ${tempStr(sys.gpuTemp, settings.units)}`);
        if (sys.ramPct != null) parts.push(`RAM ${pctStr(sys.ramPct)}`);
        if (parts.length) text(g, parts.join('  ·  '), 320, 576, { size: 15, weight: 600, alpha: 0.5 });
      }
    },
  };
}
