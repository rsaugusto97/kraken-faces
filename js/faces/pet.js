// Drip: a coolant droplet living in your cooler.
//
// Mood comes from your PC (hot, busy, gaming, idle), your day (breaks, meetings coming
// up), the clock (bedtime), the weather (umbrella, beanie, sunglasses, a snowman when it
// snows) and how you're looking after yourself: a wellbeing meter that drains while you
// work and refills on breaks, a break streak that unlocks outfits, and water reminders
// (see care.js). Holidays bring hats and decorations.
//
// There are no numbers on screen. Drip pipes up now and then: a temperature here, the
// weather there, and he reacts when something changes (a game starts, the CPU spikes,
// it starts to rain). When things are calm he has a life of his own: he hops around the
// tank, waves, dances, winks, and chases and pops bubbles.

import { TAU, clamp, ease, fmtDuration, hex, mix, pctStr, rgb, rng, roundRect, tempStr, text, textWidth } from '../util.js';
import { blockKind, isBreakLike } from '../schedule.js';
import { describe, weather } from '../weather.js';
import { pill } from '../ui.js';
import { TIER_COLOR, isBedtime } from '../care.js';
import { nextChange } from '../companion.js';
import { createRoomCooler } from '../worlds/room.js';
import { createAquariumDesk } from '../worlds/aquarium4.js';
import { createWalker } from '../worlds/walker.js';
import { createShelter } from '../worlds/shelter.js';
import { speechBubble } from '../worlds/common.js';
import { fmtMins } from '../util.js';
import { miniDrip } from '../ui.js';
import { createJelly } from '../motion.js';
import { brows, faceMask, frostCoat, handFan, leafUmbrella, scarf, shellShield, strawHat } from './wxprops.js';
import { createProps, stepProps, drawProp, drawShh, drawGlasses, drawBeret, drawBrush, drawPops } from './props.js';

const BODY = {
  chill: [hex('#a5f5ff'), hex('#3cc4fa'), hex('#1b66d6')],
  hot: [hex('#ffdcb4'), hex('#ff8a4c'), hex('#cf3a24')],
  sleep: [hex('#9cc0ff'), hex('#4479d8'), hex('#213b8c')],
};
const INK = '#0b1630';
const P = 1.3; // pet scale (body is ~320 px tall)
const OY = 574; // floor line
const XMIN = 205;
const XMAX = 435;
const SNOWMAN_X = 110;
const DECOR_X = 530;
const CONFETTI = ['#ff5d73', '#ffd166', '#4fe0a6', '#5ab4ff', '#c9a2ff', '#ff9f43'];

// Top of each hat in Drip's own units (the bare head tip is at -248), so the speech
// bubble can sit above it, or beside Drip when there's no room.
const HAT_TOP = {
  none: -248, nightcap: -268, santa: -282, beanie: -262, party: -336, witch: -324, bunny: -310,
  hearts: -300, flower: -312, bow: -268, headphones: -232, tophat: -298, crown: -262, wizard: -336,
  pirate: -270, halo: -294, straw: -288,
};

// How Drip acts out each of the reef's weather states (js/reefstate.js), from the weather
// storyboard: his eyes, brows and mouth, his pose, and what he holds or wears.
//   eyes happy|squeeze, lid 0..1, big (eye size), brows worried|cross|peer, mouth (below),
//   arms [left, right], hug (arms round himself), slump, crouch, tremble, brace (lean into
//   the current), lean (peer forward), lookUp, and props leaf, shell, straw, fan, mask,
//   scarf, frost, glasses, cap.
const WEATHER_LOOK = {
  sunny: { idleOk: 1, eyes: 'happy', mouth: 'laugh', arms: [1.15, 1.15], bounce: 1 },
  cloudy: { idleOk: 1, lid: 0.5, mouth: 'flat', slump: 1, arms: [0.08, 0.08], lookUp: 0.3 },
  fog: { lid: 0.4, brows: 'peer', mouth: 'hmm', lean: 1, arms: [0.25, 2.1] },
  rain: { leaf: 1, mouth: 'smile', lookUp: 1, big: 1.06 },
  heavyrain: { eyes: 'squeeze', mouth: 'teeth', cover: 1, tremble: 1, crouch: 1, splash: 1 },
  hail: { shell: 1, big: 1.12, brows: 'worried', mouth: 'frown', arms: [2.72, 2.72], reach: 2.7 },
  snow: { mouth: 'tongue', big: 1.08, lookUp: 1, catch: 1 },
  freezing: { scarf: 1, eyes: 'squeeze', mouth: 'teeth', hug: 1, tremble: 0.6 },
  extremecold: { scarf: 1, frost: 1, hug: 1, rub: 1, big: 1.1, brows: 'worried', mouth: 'wobble', tremble: 1 },
  windy: { brace: 1, big: 1.12, brows: 'worried', mouth: 'wobble', arms: [1.7, 0.15] },
  hot: { straw: 1, fan: 1, lid: 0.45, mouth: 'tongue', sweat: 1, arms: [0.25, null], slump: 0.5 },
  smoke: { mask: 1, lid: 0.42, brows: 'worried', slump: 0.6, arms: [0.1, 0.1] },
  uv: { idleOk: 1, glasses: 1, mouth: 'smirk', arms: [-0.3, 0.45] },
  nightclear: { idleOk: 1, cap: 1, lid: 0.55, mouth: 'sleepy', yawn: 1 },
  nightrain: { cap: 1, leaf: 1, eyes: 'happy', mouth: 'smile' },
  nightsnow: { cap: 1, lid: 0.5, mouth: 'smile', lookUp: 0.5 },
};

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
function flame(g, x, y, s) {
  g.beginPath();
  g.moveTo(x + 0.15 * s, y - 1.7 * s);
  g.bezierCurveTo(x + 0.35 * s, y - 1.0 * s, x + s, y - 0.75 * s, x + s, y + 0.15 * s);
  g.arc(x, y + 0.15 * s, s, 0, Math.PI, false);
  g.bezierCurveTo(x - s, y - 0.35 * s, x - 0.8 * s, y - 0.75 * s, x - 0.6 * s, y - 1.1 * s);
  g.quadraticCurveTo(x - 0.4 * s, y - 0.55 * s, x - 0.15 * s, y - 0.6 * s);
  g.quadraticCurveTo(x - 0.15 * s, y - 1.2 * s, x + 0.15 * s, y - 1.7 * s);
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
  return lines.slice(0, 3);
}
const BUBBLE_SIZE = 25;
const bubbleHeight = (g, msg, maxW) => wrapLines(g, msg, maxW, BUBBLE_SIZE, 800).length * 31 + 24;

/** Stubby arm. side: -1 left, 1 right. a: radians from straight down, positive = raised outward. */
// Knitted mittens on cold days (0..1, set each frame by the pet).
let MITT = 0;
// How far his arms stretch (1 = stubby; holding a shell over his head they reach up).
let ARM_LEN = 1;
function arm(g, side, a, color) {
  g.save();
  g.translate(side * 84, -82);
  g.rotate(-side * a);
  g.fillStyle = color;
  const len = 46 * ARM_LEN;
  roundRect(g, -10, -6, 20, len, 10);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(g, -6, 0, 6, len * 0.56, 3);
  g.fill();
  if (MITT > 0.02) {
    g.globalAlpha *= MITT;
    const s = 0.6 + 0.4 * MITT; // they pop on
    g.translate(0, len - 6);
    g.scale(s, s);
    g.fillStyle = '#e8414f';
    g.beginPath();
    g.ellipse(0, 6, 16, 17, 0, 0, TAU);
    g.ellipse(side * -13, -2, 7, 9, side * 0.5, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.ellipse(-5, 2, 5, 7, -0.3, 0, TAU);
    g.fill();
    // a little knit pattern and a fluffy white cuff
    g.strokeStyle = 'rgba(150,20,40,0.45)';
    g.lineWidth = 2;
    for (const yy of [4, 12]) {
      g.beginPath();
      for (let k = 0; k <= 4; k++) (k ? g.lineTo : g.moveTo).call(g, -10 + k * 5, yy + (k % 2 ? 3 : 0));
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    roundRect(g, -14, -14, 28, 10, 5);
    g.fill();
  }
  g.restore();
}

function earmuffs(g, k, band = true) {
  g.save();
  g.globalAlpha *= k;
  if (band) {
    // under a hat the band is hidden; bare-headed it arcs over his tip
    g.strokeStyle = '#e8414f';
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.ellipse(0, -150, 84, 96, 0, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
  }
  for (const sd of [-1, 1]) {
    const x = sd * 86;
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.moveTo(x + Math.cos(a) * 20, -146 + Math.sin(a) * 22);
      g.arc(x + Math.cos(a) * 14, -146 + Math.sin(a) * 16, 9, 0, TAU);
    }
    g.fill();
    g.fillStyle = '#ffd6e2';
    g.beginPath();
    g.ellipse(x, -146, 13, 15, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}
const handPos = (side, a) => [side * 84 + Math.sin(a) * side * 40 * ARM_LEN, -82 + Math.cos(a) * 40 * ARM_LEN];

// ---- hats and outfits (Drip's own units, head tip at 0,-248) ----

function headband(g, color) {
  g.strokeStyle = color;
  g.lineWidth = 10;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(0, -128, 84, Math.PI * 1.2, Math.PI * 1.8);
  g.stroke();
}

// Mouths for the weather looks (model-sheet shapes: smile, laugh, little o, pout and friends).
function wxMouth(g, kind, my, t, look) {
  g.save();
  g.strokeStyle = INK;
  g.fillStyle = INK;
  g.lineCap = 'round';
  g.lineWidth = 5;
  const lx = look[0] * 0.3;
  if (kind === 'laugh' || kind === 'tongue') {
    g.beginPath();
    g.arc(lx, my - 4, kind === 'laugh' ? 17 : 14, 0, Math.PI);
    g.closePath();
    g.fill();
    g.fillStyle = '#ff7a9c';
    g.beginPath();
    if (kind === 'laugh') g.ellipse(lx, my + 7, 8, 4, 0, 0, TAU);
    else {
      // tongue out, wiggling
      g.ellipse(lx + 2, my + 10 + Math.sin(t * 3) * 1.5, 8, 10, 0, 0, TAU);
    }
    g.fill();
  } else if (kind === 'smile') {
    g.beginPath();
    g.arc(lx, my - 10, 14, 0.18 * Math.PI, 0.82 * Math.PI);
    g.stroke();
  } else if (kind === 'smirk') {
    g.beginPath();
    g.moveTo(lx - 14, my - 2);
    g.quadraticCurveTo(lx + 2, my + 8, lx + 16, my - 6);
    g.stroke();
  } else if (kind === 'flat') {
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(lx - 10, my);
    g.quadraticCurveTo(lx, my - 2, lx + 10, my + 1);
    g.stroke();
  } else if (kind === 'hmm') {
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(lx - 6, my + 1);
    g.quadraticCurveTo(lx + 4, my - 4, lx + 12, my);
    g.stroke();
  } else if (kind === 'frown') {
    g.lineWidth = 4.5;
    g.beginPath();
    g.arc(lx, my + 10, 11, 1.2 * Math.PI, 1.8 * Math.PI);
    g.stroke();
  } else if (kind === 'o' || kind === 'sleepy') {
    const o = kind === 'o' ? 7 + Math.sin(t * 5) * 1 : 5 + Math.sin(t * 0.9) * 1.2;
    g.beginPath();
    g.ellipse(lx, my, o * 0.8, o, 0, 0, TAU);
    if (kind === 'o') g.fill();
    else {
      g.lineWidth = 4;
      g.stroke();
    }
  } else if (kind === 'teeth') {
    const ch = Math.abs(Math.sin(t * 30)) * 2;
    g.fillStyle = '#ffffff';
    roundRect(g, -16, my - 7 - ch, 32, 14 + ch * 2, 6);
    g.fill();
    g.lineWidth = 3.5;
    g.stroke();
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-16, my);
    g.lineTo(16, my);
    for (let k = -2; k <= 2; k++) {
      g.moveTo(k * 6, my - 6 - ch);
      g.lineTo(k * 6, my + 6 + ch);
    }
    g.stroke();
  } else if (kind === 'wobble') {
    g.lineWidth = 4.5;
    g.beginPath();
    for (let k = 0; k <= 8; k++) {
      const xx = lx - 15 + k * 3.75;
      const yy = my + Math.sin(k * 1.6 + t * 18) * 2.4;
      k ? g.lineTo(xx, yy) : g.moveTo(xx, yy);
    }
    g.stroke();
  }
  g.restore();
}

function drawHat(g, kind, t) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (kind) {
    case 'nightcap':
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
      break;
    case 'straw':
      strawHat(g, t);
      break;
    case 'santa':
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
      break;
    case 'beanie':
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
      break;
    case 'party': {
      g.rotate(0.12);
      g.beginPath();
      g.moveTo(-46, -190);
      g.lineTo(0, -318);
      g.lineTo(46, -190);
      g.closePath();
      const gr = g.createLinearGradient(-46, 0, 46, 0);
      gr.addColorStop(0, '#ff5da2');
      gr.addColorStop(1, '#ff9f43');
      g.fillStyle = gr;
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 4; i++) {
        const yy = -300 + i * 30;
        g.beginPath();
        g.moveTo(-60, yy + 18);
        g.lineTo(60, yy - 6);
        g.lineTo(60, yy + 4);
        g.lineTo(-60, yy + 28);
        g.closePath();
        g.fill();
      }
      g.restore();
      g.fillStyle = '#ffe066';
      g.beginPath();
      g.arc(Math.sin(t * 5) * 2, -322, 13, 0, TAU);
      g.fill();
      g.fillStyle = '#7c5cff';
      roundRect(g, -52, -200, 104, 16, 8);
      g.fill();
      break;
    }
    case 'witch': {
      g.beginPath();
      g.moveTo(-44, -192);
      g.quadraticCurveTo(-24, -252, -2, -292);
      g.quadraticCurveTo(26, -322, 60, -302 + Math.sin(t * 2) * 3);
      g.quadraticCurveTo(30, -298, 18, -276);
      g.quadraticCurveTo(34, -234, 44, -192);
      g.closePath();
      g.fillStyle = '#4c2a85';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = '#ff9f1c';
      g.fillRect(-60, -224, 120, 15);
      g.restore();
      g.strokeStyle = '#ffd166';
      g.lineWidth = 3;
      g.strokeRect(-9, -226, 18, 19);
      g.fillStyle = '#2d1a4a';
      g.beginPath();
      g.ellipse(0, -190, 82, 15, 0, 0, TAU);
      g.fill();
      break;
    }
    case 'bunny':
      for (const sd of [-1, 1]) {
        g.save();
        g.translate(sd * 26, -206);
        g.rotate(sd * (0.22 + Math.sin(t * 2.2 + sd) * 0.05));
        g.fillStyle = '#f7f3ff';
        g.beginPath();
        g.ellipse(0, -50, 18, 52, 0, 0, TAU);
        g.fill();
        g.fillStyle = '#ffb3c8';
        g.beginPath();
        g.ellipse(0, -48, 8, 38, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      headband(g, '#ff8fb3');
      break;
    case 'hearts':
      headband(g, '#ff4f7b');
      for (const sd of [-1, 1]) {
        const b = Math.sin(t * 3 + sd) * 5;
        g.strokeStyle = '#ffd1dc';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(sd * 24, -208);
        for (let i = 1; i <= 6; i++) g.lineTo(sd * (24 + i * 2) + (i % 2 ? 6 : -6), -208 - i * 11 + (b * i) / 6);
        g.stroke();
        g.fillStyle = '#ff4f7b';
        heart(g, sd * 38, -284 + b, 15);
      }
      break;
    case 'flower':
      g.translate(14, -236);
      g.rotate(0.25 + Math.sin(t * 1.8) * 0.06);
      g.strokeStyle = '#3fb07f';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(-4, -26, 0, -50);
      g.stroke();
      g.fillStyle = '#4cc38a';
      g.beginPath();
      g.ellipse(8, -22, 10, 5, -0.6, 0, TAU);
      g.fill();
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.beginPath();
        g.ellipse(Math.cos(a) * 13, -58 + Math.sin(a) * 13, 9, 5, a, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#ffcc33';
      g.beginPath();
      g.arc(0, -58, 8, 0, TAU);
      g.fill();
      break;
    case 'bow':
      g.translate(0, -238);
      g.rotate(-0.12);
      for (const sd of [-1, 1]) {
        g.fillStyle = '#ff6fae';
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(sd * 30, -30, sd * 44, -6);
        g.quadraticCurveTo(sd * 40, 22, 0, 0);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.beginPath();
        g.ellipse(sd * 26, -10, 7, 4, sd * 0.4, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#ff4f9a';
      roundRect(g, -10, -10, 20, 20, 7);
      g.fill();
      break;
    case 'headphones':
      g.strokeStyle = '#2b2f3d';
      g.lineWidth = 12;
      g.beginPath();
      g.arc(0, -120, 104, Math.PI * 1.06, Math.PI * 1.94);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, -120, 100, Math.PI * 1.2, Math.PI * 1.45);
      g.stroke();
      for (const sd of [-1, 1]) {
        g.fillStyle = '#2b2f3d';
        roundRect(g, sd * 98 - 16, -152, 32, 60, 14);
        g.fill();
        g.fillStyle = '#ff5d73';
        roundRect(g, sd * 98 - 10, -144, 20, 44, 9);
        g.fill();
      }
      break;
    case 'tophat':
      g.rotate(-0.08);
      g.fillStyle = '#23263a';
      roundRect(g, -38, -292, 76, 100, 8);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(-28, -284, 8, 70);
      g.fillStyle = '#e53945';
      g.fillRect(-38, -220, 76, 14);
      g.fillStyle = '#1a1c2a';
      g.beginPath();
      g.ellipse(0, -194, 64, 12, 0, 0, TAU);
      g.fill();
      break;
    case 'crown': {
      const gr = g.createLinearGradient(0, -256, 0, -186);
      gr.addColorStop(0, '#fff1a8');
      gr.addColorStop(1, '#f5b301');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-50, -186);
      g.lineTo(-56, -240);
      g.lineTo(-28, -212);
      g.lineTo(0, -254);
      g.lineTo(28, -212);
      g.lineTo(56, -240);
      g.lineTo(50, -186);
      g.closePath();
      g.fill();
      g.strokeStyle = '#c98a00';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = '#fff1a8';
      for (const [px, py] of [[-56, -242], [0, -256], [56, -242]]) {
        g.beginPath();
        g.arc(px, py, 6, 0, TAU);
        g.fill();
      }
      for (const [px, py, c] of [[-28, -198, '#ff4d6d'], [0, -200, '#4d9bff'], [28, -198, '#3ddc97']]) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(px, py, 6.5, 0, TAU);
        g.fill();
      }
      break;
    }
    case 'wizard':
      g.fillStyle = '#3b5bdb';
      g.beginPath();
      g.moveTo(-46, -192);
      g.quadraticCurveTo(-18, -280, 8, -334);
      g.quadraticCurveTo(22, -270, 46, -192);
      g.closePath();
      g.fill();
      g.fillStyle = '#ffe066';
      star(g, -12, -232, 10, 0.2);
      g.fill();
      star(g, 12, -266, 7, -0.3 + Math.sin(t * 2) * 0.2);
      g.fill();
      star(g, 18, -210, 6);
      g.fill();
      g.fillStyle = '#2c46b8';
      g.beginPath();
      g.ellipse(0, -190, 80, 14, 0, 0, TAU);
      g.fill();
      break;
    case 'pirate':
      g.fillStyle = '#1f2030';
      g.beginPath();
      g.moveTo(-84, -198);
      g.quadraticCurveTo(-64, -220, -42, -212);
      g.quadraticCurveTo(-30, -266, 0, -268);
      g.quadraticCurveTo(30, -266, 42, -212);
      g.quadraticCurveTo(64, -220, 84, -198);
      g.quadraticCurveTo(0, -168, -84, -198);
      g.closePath();
      g.fill();
      g.strokeStyle = '#e9b949';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-84, -198);
      g.quadraticCurveTo(0, -168, 84, -198);
      g.stroke();
      g.strokeStyle = '#f5f5f5';
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(-15, -246);
      g.lineTo(15, -216);
      g.moveTo(15, -246);
      g.lineTo(-15, -216);
      g.stroke();
      g.fillStyle = '#f5f5f5';
      g.beginPath();
      g.arc(0, -234, 11, 0, TAU);
      g.fill();
      g.fillRect(-6, -226, 12, 7);
      g.fillStyle = '#1f2030';
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.arc(sd * 4, -235, 3, 0, TAU);
        g.fill();
      }
      break;
    case 'halo': {
      const y = -274 + Math.sin(t * 2) * 4;
      g.shadowColor = '#ffe680';
      g.shadowBlur = 20;
      g.strokeStyle = '#ffd84a';
      g.lineWidth = 8;
      g.beginPath();
      g.ellipse(0, y, 50, 13, 0, 0, TAU);
      g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = '#fff6c2';
      sparkle(g, 60, y - 16 + Math.sin(t * 3) * 3, 7);
      sparkle(g, -58, y + 6, 5);
      break;
    }
    default:
      break;
  }
  g.restore();
}

// ---- tank decorations (drawn around a base point on the floor) ----

function drawSnowman(g, x, y, p, t) {
  if (p <= 0.01) return;
  const seg = (a, b) => clamp((p - a) / (b - a));
  const balls = [[y - 30, 34 * seg(0, 0.35)], [y - 80, 25 * seg(0.35, 0.65)], [y - 118, 18 * seg(0.65, 0.85)]];
  const d = seg(0.85, 1);
  const hy = y - 118;
  g.save();
  g.fillStyle = 'rgba(0,20,40,0.22)';
  g.beginPath();
  g.ellipse(x, y + 2, 42 * seg(0, 0.35), 8, 0, 0, TAU);
  g.fill();
  if (d > 0) {
    // twig arms, behind the body
    g.globalAlpha = d;
    g.strokeStyle = '#7a4b2a';
    g.lineWidth = 4;
    g.lineCap = 'round';
    const cy = y - 80;
    g.beginPath();
    g.moveTo(x - 20, cy - 4);
    g.lineTo(x - 50, cy - 26);
    g.moveTo(x - 42, cy - 20);
    g.lineTo(x - 48, cy - 34);
    g.moveTo(x + 20, cy - 4);
    g.lineTo(x + 50, cy - 22 + Math.sin(t * 2) * 3);
    g.moveTo(x + 42, cy - 17);
    g.lineTo(x + 52, cy - 30);
    g.stroke();
    g.globalAlpha = 1;
  }
  for (const [cy, r] of balls) {
    if (r < 1) continue;
    const gr = g.createRadialGradient(x - r * 0.35, cy - r * 0.4, r * 0.1, x, cy, r);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(1, '#c4d8ef');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, cy, r, 0, TAU);
    g.fill();
  }
  if (d > 0) {
    g.globalAlpha = d;
    g.fillStyle = '#1b1f2a';
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.arc(x + sd * 6, hy - 4, 2.6, 0, TAU);
      g.fill();
    }
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.arc(x + i * 4.5, hy + 6 + (4 - i * i) * 0.5, 1.6, 0, TAU);
      g.fill();
    }
    for (const by of [y - 92, y - 80, y - 68]) {
      g.beginPath();
      g.arc(x, by, 3, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#ff8c1a';
    g.beginPath();
    g.moveTo(x, hy - 1);
    g.lineTo(x + 17, hy + 2);
    g.lineTo(x, hy + 4);
    g.fill();
    g.fillStyle = '#e53945';
    roundRect(g, x - 19, hy + 13, 38, 9, 4);
    g.fill();
    roundRect(g, x + 6, hy + 16, 9, 24, 4);
    g.fill();
    if (d > 0.5) {
      g.fillStyle = '#1b1f2a';
      roundRect(g, x - 12, hy - 40, 24, 26, 3);
      g.fill();
      g.beginPath();
      g.ellipse(x, hy - 15, 20, 4.5, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#e53945';
      g.fillRect(x - 12, hy - 21, 24, 4);
    }
    g.globalAlpha = 1;
  }
  g.restore();
}

function drawTree(g, t) {
  g.fillStyle = '#7a4b2a';
  g.fillRect(-8, -22, 16, 22);
  for (const [top, bot, hw] of [[-118, -72, 30], [-92, -44, 40], [-66, -16, 50]]) {
    g.fillStyle = '#2f9e5b';
    g.beginPath();
    g.moveTo(0, top);
    g.quadraticCurveTo(hw * 0.4, (top + bot) / 2, hw, bot);
    g.quadraticCurveTo(0, bot + 8, -hw, bot);
    g.quadraticCurveTo(-hw * 0.4, (top + bot) / 2, 0, top);
    g.fill();
  }
  const lights = [[-12, -84], [10, -80], [-22, -56], [4, -54], [24, -50], [-34, -28], [-8, -26], [18, -24], [38, -22]];
  lights.forEach(([dx, dy], i) => {
    const on = (Math.sin(t * 3 + i * 1.7) + 1) / 2;
    g.globalAlpha = 0.45 + on * 0.55;
    g.fillStyle = CONFETTI[i % CONFETTI.length];
    g.beginPath();
    g.arc(dx, dy, 4.5, 0, TAU);
    g.fill();
  });
  g.globalAlpha = 1;
  g.save();
  g.shadowColor = '#ffe066';
  g.shadowBlur = 14 + Math.sin(t * 3) * 6;
  g.fillStyle = '#ffe066';
  star(g, 0, -124, 14, Math.sin(t) * 0.1);
  g.fill();
  g.restore();
}

function drawPumpkin(g, t) {
  const cy = -30;
  const flick = 0.75 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.08;
  g.save();
  g.shadowColor = `rgba(255,170,40,${0.55 * flick})`;
  g.shadowBlur = 34;
  g.fillStyle = '#ff8c1a';
  for (const [dx, rx] of [[-18, 24], [18, 24], [0, 26]]) {
    g.beginPath();
    g.ellipse(dx, cy, rx, 30, 0, 0, TAU);
    g.fill();
  }
  g.restore();
  g.strokeStyle = 'rgba(160,60,0,0.45)';
  g.lineWidth = 2.5;
  for (const dx of [-12, 12]) {
    g.beginPath();
    g.ellipse(dx, cy, 10, 29, 0, 0, TAU);
    g.stroke();
  }
  g.fillStyle = '#3f7d2a';
  g.fillRect(-3, cy - 40, 7, 13);
  g.fillStyle = `rgba(255,224,102,${flick})`;
  g.beginPath();
  for (const sd of [-1, 1]) {
    g.moveTo(sd * 18, cy - 2);
    g.lineTo(sd * 7, cy - 2);
    g.lineTo(sd * 12, cy - 13);
    g.closePath();
  }
  g.fill();
  g.beginPath();
  g.moveTo(-19, cy + 6);
  g.lineTo(-11, cy + 11);
  g.lineTo(-5, cy + 6);
  g.lineTo(0, cy + 12);
  g.lineTo(5, cy + 6);
  g.lineTo(11, cy + 11);
  g.lineTo(19, cy + 6);
  g.quadraticCurveTo(0, cy + 24, -19, cy + 6);
  g.fill();
}

function drawCake(g, t) {
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath();
  g.ellipse(0, -2, 52, 8, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#ff9ec7';
  roundRect(g, -40, -46, 80, 44, 8);
  g.fill();
  g.fillStyle = '#fff4f9';
  roundRect(g, -40, -50, 80, 14, 7);
  g.fill();
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(-30 + i * 15, -36, 5, 8, 0, 0, TAU);
    g.fill();
  }
  CONFETTI.forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(-30 + i * 12, -22 + (i % 2) * 8, 5, 2.5);
  });
  g.fillStyle = '#fff0f6';
  roundRect(g, -26, -82, 52, 34, 7);
  g.fill();
  g.fillStyle = '#ff6fae';
  roundRect(g, -26, -84, 52, 9, 4);
  g.fill();
  [-14, 0, 14].forEach((cx, i) => {
    g.fillStyle = ['#5ab4ff', '#ffd166', '#4fe0a6'][i];
    g.fillRect(cx - 3, -104, 6, 22);
    g.save();
    g.shadowColor = '#ffb703';
    g.shadowBlur = 12;
    g.fillStyle = '#ffcf4a';
    g.beginPath();
    g.ellipse(cx + Math.sin(t * 8 + i) * 1.2, -111, 3.6, 6.5 + Math.sin(t * 11 + i), 0, 0, TAU);
    g.fill();
    g.restore();
  });
}

function drawEgg(g, t) {
  g.rotate(Math.sin(t * 1.5) * 0.06);
  g.beginPath();
  g.ellipse(0, -36, 27, 36, 0, 0, TAU);
  const gr = g.createLinearGradient(0, -72, 0, 0);
  gr.addColorStop(0, '#d8b8ff');
  gr.addColorStop(1, '#7ea6ff');
  g.fillStyle = gr;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#ffd166';
  g.beginPath();
  g.moveTo(-30, -44);
  for (let i = 0; i <= 8; i++) g.lineTo(-30 + i * 7.5, i % 2 ? -36 : -46);
  g.lineTo(30, -30);
  for (let i = 8; i >= 0; i--) g.lineTo(-30 + i * 7.5, i % 2 ? -26 : -36);
  g.closePath();
  g.fill();
  g.fillStyle = '#ff8fb3';
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.arc(i * 10, -14, 3.2, 0, TAU);
    g.fill();
  }
  g.restore();
}

function drawBat(g, x, y, f) {
  g.fillStyle = '#1b1030';
  g.beginPath();
  g.ellipse(x, y, 7, 9, 0, 0, TAU);
  g.fill();
  for (const sd of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + sd * 5, y - 2);
    g.quadraticCurveTo(x + sd * 18, y - 14 - f * 10, x + sd * 30, y - 6 - f * 12);
    g.lineTo(x + sd * 24, y + 2 - f * 4);
    g.lineTo(x + sd * 16, y - 1 - f * 3);
    g.lineTo(x + sd * 10, y + 5);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(x + sd * 2, y - 7);
    g.lineTo(x + sd * 6, y - 14);
    g.lineTo(x + sd * 6, y - 6);
    g.fill();
  }
  g.fillStyle = '#ffd166';
  for (const sd of [-1, 1]) {
    g.beginPath();
    g.arc(x + sd * 2.6, y - 2, 1.4, 0, TAU);
    g.fill();
  }
}

/** Wellbeing meter and streak, top of the tank. */
const TRAVEL_SECS = 1.6;

/** The hatch in the floor Drip travels through. */
function drawHatch(g, x, y, open) {
  g.save();
  const w = 120 * open;
  g.fillStyle = '#3b4656';
  g.beginPath();
  g.ellipse(x, y + 2, w + 10, 18 * open + 4, 0, 0, TAU);
  g.fill();
  const hole = g.createRadialGradient(x, y + 2, 4, x, y + 2, w);
  hole.addColorStop(0, '#02060c');
  hole.addColorStop(1, '#0b1626');
  g.fillStyle = hole;
  g.beginPath();
  g.ellipse(x, y + 2, w, 16 * open, 0, 0, TAU);
  g.fill();
  g.restore();
}

/** Left behind while Drip is on the desktop. */
function drawAwayNote(g, away, t, alpha) {
  g.save();
  g.globalAlpha = alpha;
  const note = away.note || 'On your desktop!';
  const sub = away.sub || 'Back soon';
  const w = clamp(Math.max(textWidth(g, note, 25, 900), textWidth(g, sub, 21, 700)) + 130, 340, 520);
  const h = 150;
  const x0 = 320 - w / 2;
  const y0 = 250 + Math.sin(t * 1.4) * 4;
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.shadowColor = 'rgba(0,10,30,0.35)';
  g.shadowBlur = 18;
  roundRect(g, x0, y0, w, h, 26);
  g.fill();
  g.shadowBlur = 0;
  miniDrip(g, x0 + 50, y0 + 62, 1.7);
  text(g, note, x0 + 94, y0 + 56, { size: 25, weight: 900, color: INK, align: 'left' });
  text(g, sub, x0 + 94, y0 + 88, { size: 21, weight: 700, color: '#4a5878', align: 'left' });
  if (away.line) {
    const lines = wrapLines(g, away.line, w - 40, 18, 800);
    text(g, lines[0] + (lines.length > 1 ? '…' : ''), 320, y0 + 126, { size: 18, weight: 800, color: '#1b66d6' });
  }
  g.restore();
}

function drawHud(g, care, t, alpha) {
  const num = String(care.streak);
  const nw = textWidth(g, num, 22, 900);
  const w = 186 + nw + 18;
  const h = 40;
  const x0 = 320 - w / 2;
  const y = 44;
  const cy = y + h / 2;
  const col = TIER_COLOR[care.tier];
  g.save();
  g.globalAlpha = alpha;
  pill(g, x0, y, w, h, { fill: 'rgba(4,14,32,0.5)', stroke: 'rgba(255,255,255,0.12)' });
  const beat = care.tier === 'sad' ? 1 + Math.max(0, Math.sin(t * 6)) * 0.16 : 1 + Math.max(0, Math.sin(t * 2.4)) * 0.05;
  g.fillStyle = col;
  heart(g, x0 + 26, cy + 1, 10 * beat);
  const bx = x0 + 46;
  const bw = 102;
  roundRect(g, bx, cy - 6, bw, 12, 6);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fill();
  roundRect(g, bx, cy - 6, Math.max(12, bw * care.mood), 12, 6);
  g.fillStyle = col;
  g.fill();
  const fx0 = x0 + 174;
  const lit = care.streak > 0;
  g.fillStyle = lit ? '#ff8a3c' : 'rgba(255,255,255,0.3)';
  flame(g, fx0, cy + 1, 9 * (lit ? 1 + Math.sin(t * 9) * 0.05 : 1));
  if (lit) {
    g.fillStyle = '#ffd166';
    flame(g, fx0, cy + 5, 4.5);
  }
  text(g, num, fx0 + 16, cy + 8, { size: 22, weight: 900, align: 'left' });
  g.restore();
}

export default function createPet() {
  const R = rng(99);
  const bubbles = Array.from({ length: 24 }, () => ({ x: 40 + R() * 560, y: R() * 640, r: 2 + R() * 6, s: 0.6 + R() * 0.8, ph: R() * TAU }));
  const flakes = Array.from({ length: 46 }, () => ({ x: R() * 640, y: R() * 640, r: 1.6 + R() * 3.2, s: 0.5 + R() * 0.9, ph: R() * TAU }));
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
  const look = [0, 0];
  let lookTarget = [0, 0];
  let lookT = 1;
  let heat = 0;
  let sleepy = 0;
  let snowCover = 0;
  let action = null; // { name, t, dur, ... }
  let actionTimer = 3;
  let loadAvg = null;
  let wasHot = false;
  let relief = 0;
  let xmin = XMIN;
  let xmax = XMAX;
  const fx = []; // floating effects: z, heart, note, bang, dust, pop
  const sweat = [];
  const confetti = [];
  const floaters = []; // hearts drifting up on Valentine's
  let sweatTimer = 0;
  const props = createProps(); // what he holds while doing things with you
  const jel = createJelly(); // his soft body: shape changes spring and wobble
  let prevX = null;
  let prevLand = 0;
  let wasAir = false;
  let pose = { k: 0 };
  let gk = 0; // glasses
  let bk = 0; // beret
  let momentSeen = 0;
  let zTimer = 0;
  let noteTimer = 0;
  let puffTimer = 0;
  let floatTimer = 0;
  let confettiAcc = 0;
  let toy = null; // bubble Drip chases
  let room = null;
  let awayP = 0; // 0 = here, 1 = gone to the desktop
  let hatch = 0;
  let noteA = 0;

  // talking: Drip pipes up now and then, and right away when something changes
  let say = null; // { text, left }
  let quiet = 3;
  let lastLine = '';
  let prevMood = null;
  let prevSky = null;
  let lastTemp = null;
  let tempClock = 0;
  let bubbleA = 0;
  let shownMsg = '';
  let bubbleSide = 0;

  function speak(line, secs = 6) {
    if (!line) return;
    say = { text: line, left: secs };
    lastLine = line;
  }

  function chooseMood(env) {
    const { sys, settings } = env;
    const cfg = settings.pet;
    const hotLimit = cfg.hot ?? 80;
    const hot = (sys.cpuTemp ?? 0) >= hotLimit || (sys.gpuTemp ?? 0) >= hotLimit + 3;
    const gaming = (sys.gpuLoad ?? 0) >= 0.6;
    const busy = (sys.cpuLoad ?? 0) >= 0.6;
    const ds = env.dayStatus;
    const onBreak = ds.state === 'during' && isBreakLike(ds.current.label);
    if (hot) return { mood: 'hot', ds };
    // the mind knows what you're actually doing, which beats guessing from the load
    const doing = env.doing;
    if (doing && doing.kind === 'game') return { mood: 'gaming', ds };
    if (doing && doing.prop) return { mood: 'chill', ds };
    if (gaming) return { mood: 'gaming', ds };
    if (busy) return { mood: 'busy', ds };
    if (env.forceMood) return { mood: env.forceMood, ds };
    if (isBedtime(env.now, cfg) && !settings._demo) return { mood: 'sleep', ds }; // the preview's Try it buttons keep him awake
    if (onBreak) return { mood: 'stretch', ds };
    if (env.care.tier === 'sad') return { mood: 'tired', ds };
    if (sys.idleSeconds > 15 * 60) return { mood: 'drowsy', ds };
    return { mood: 'chill', ds };
  }

  /** Things that can't wait: shown for as long as they're true. */
  function urgentLine(env, mood, ds, care, drinking, partying) {
    const { sys, settings, t } = env;
    const u = settings.units;
    if (mood === 'hot') return `Toasty! CPU ${tempStr(sys.cpuTemp, u)}${sys.gpuTemp != null ? `, GPU ${tempStr(sys.gpuTemp, u)}` : ''}`;
    if (drinking) return 'Water time! Have a sip with me';
    // the mind: an ask (water, a break, bedtime) or a moment (hello, GG, a record)
    if (env.ask && env.ask.text) return env.ask.text;
    if (env.mindMoment && env.mindMoment.line && !env.mindMoment.recap) return env.mindMoment.line;
    const moment = env.companion && env.companion.moment;
    if (moment) return moment.line;
    if (partying) return `New outfit unlocked: ${care.party.name}!`;
    if (relief > 0) return 'Phew, cooling down…';
    if (ds.state === 'during' && ds.nextBlock && blockKind(ds.nextBlock.label) === 'meeting' && ds.left <= ds.warn) {
      return `${ds.nextBlock.label} in ${fmtDuration(ds.left)}!`;
    }
    if (mood === 'stretch' && t % 24 < 9) return `${ds.current.label}! Stand up and stretch`;
    return null;
  }

  /** Things Drip might mention when he feels like chatting, with how keen he is on each. */
  function chatter(env, mood, ds, care) {
    const { sys, settings, now } = env;
    const u = settings.units;
    const out = [];
    const add = (line, weight = 1) => out.push([line, weight]);
    if (care.holiday && care.holiday.hello) add(care.holiday.hello, 3);
    if (mood === 'tired') add('Over 2 hours without a break. Stretch with me?', 6);
    else if (care.tier === 'tired') add('Break soon? We’ve been at it a while', 3);
    if (mood === 'gaming') add(`GPU’s at ${tempStr(sys.gpuTemp, u)} and working hard. GG!`, 2);
    if (mood === 'busy') add(`Crunching away… CPU ${pctStr(sys.cpuLoad)} busy`, 2);
    if (sys.cpuTemp != null) {
      const c = sys.cpuTemp;
      add(c < 50 ? `Nice and cool in here. CPU ${tempStr(c, u)}` : c < 68 ? `CPU’s at ${tempStr(c, u)}. Comfy` : `Getting warm! CPU ${tempStr(c, u)}`, 0.8);
    }
    if (sys.liquidTemp != null) add(`My water’s ${tempStr(sys.liquidTemp, u)}. Lovely`, 0.4);
    if (ds.state === 'during') add(`${fmtDuration(ds.left)} left of ${ds.current.label}`, 1);
    const w = weather.data;
    if (w) {
      const d = describe(w.code);
      add(`${tempStr(w.temp, u)} and ${d.text.toLowerCase()} outside`, 1);
      const ch = nextChange(w, Date.now());
      if (ch && ch.t - Date.now() < 4 * 3600e3) {
        const at = fmtMins(new Date(ch.t).getHours() * 60, settings.clock24);
        add(ch.wet ? `${ch.what} around ${at}. Plan ahead!` : `Should dry up around ${at}`, 1.6);
      }
      if (w.hi != null && now.getHours() < 12) add(`High of ${tempStr(w.hi, u)} today`, 0.6);
    }
    if (sys.ramPct != null && sys.ramPct > 0.8) add(`RAM ${pctStr(sys.ramPct)} full. So many tabs!`, 1);
    if (care.streak >= 2 && care.tier === 'happy') add(`${care.streak}-day break streak!`, 1);
    if (care.snowing && care.snowman < 1) add('Building a snowman!', 2);
    else if (care.snowman >= 1) add('Meet my snowman!', 1.5);
    if (mood === 'drowsy') add('So quiet in here…', 1.5);
    const h = now.getHours();
    if (h >= 5 && h < 11) add('Good morning!', 1);
    if (h >= 22 || h < 2) add('Getting late… bed soon?', 1.5);
    if (ds.state === 'after') add('Work’s done. Nice job today!', 1);
    for (const [line, wgt] of env.mindChatter || []) add(line, wgt);
    add('Blub blub!', 0.4);
    add('I like it in here', 0.3);
    return out;
  }

  function pick(pool) {
    const options = pool.filter(([line]) => line !== lastLine);
    const total = options.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * total;
    for (const [line, w] of options) {
      r -= w;
      if (r <= 0) return line;
    }
    return options.length ? options[options.length - 1][0] : '';
  }

  function brainAct(name) {
    const dur = { wave: 2.6, dance: 3.6, look: 2.4, wink: 1.6, surprise: 1.1, yawn: 2.6, flinch: 1.5, sigh: 2.0, shiver: 2.2 }[name];
    if (!dur || (action && action.name === name)) return;
    hop = null;
    toy = null;
    action = { name, t: 0, dur };
  }

  let stay = false;
  function startAction(mood, care) {
    if (props.shown) return; // busy with you: no wandering off
    const calm = mood === 'chill' || mood === 'drowsy' || mood === 'tired';
    if (!calm) return;
    let pool = stay ? ['wave', 'dance', 'look', 'wink', 'wave'] : ['hop', 'hop', 'wave', 'dance', 'bubble', 'look', 'wink'];
    if (mood === 'drowsy') pool = ['yawn', 'hop', 'yawn'];
    if (mood === 'tired') pool = ['yawn'];
    else if (care.snowing && care.snowman < 1 && !stay) pool = ['build', 'build', 'build', 'hop', 'wave'];
    const name = pool[Math.floor(Math.random() * pool.length)];
    if (name === 'hop') {
      let to = xmin + Math.random() * (xmax - xmin);
      if (Math.abs(to - x) < 60) to = x > (xmin + xmax) / 2 ? xmin + 20 : xmax - 20;
      hopTarget = to;
      action = { name, t: 0, dur: 99 };
    } else if (name === 'build') {
      if (x > xmin + 20) {
        hopTarget = xmin;
        action = { name: 'hop', t: 0, dur: 99, next: 'build' };
      } else action = { name, t: 0, dur: 4.5 };
    } else if (name === 'bubble') {
      const side = x > 320 ? -1 : 1;
      toy = { x: x + side * 92, y: 650, r: 18, popped: false };
      action = { name, t: 0, dur: 99 };
    } else {
      const dur = { wave: 2.6, dance: 3.6, look: 2.4, wink: 1.6, yawn: 2.6 }[name];
      action = { name, t: 0, dur };
      if (name === 'wink' || name === 'look') fx.push({ k: 'heart', x: x + 66 * P, y: OY - 236 * P, a: 1, v: 30 });
    }
  }

  function drawBubble(g, msg, alpha, bx, bottom, maxW, side = 0, right = 594) {
    if (alpha <= 0.01 || !msg) return;
    const size = BUBBLE_SIZE;
    const lines = wrapLines(g, msg, maxW, size, 800);
    const w = Math.max(...lines.map((l) => textWidth(g, l, size, 800))) + 44;
    const h = lines.length * 31 + 24;
    // side bubbles sit beside Drip instead of above (umbrella up, or a tall hat)
    const want = side ? bx + side * (w / 2 + 84) : bx;
    const cx = side
      ? clamp(want, 46 + w / 2, right - w / 2)
      : clamp(want, Math.min(320, 110 + w / 2), Math.max(320, 530 - w / 2));
    const xx = cx - w / 2;
    const y = bottom - h;
    const tail = clamp(side ? cx - side * (w / 2 - 34) : bx, xx + 30, xx + w - 30);
    g.save();
    g.globalAlpha = alpha;
    const sc = 0.9 + 0.1 * alpha;
    g.translate(tail, bottom + 12);
    g.scale(sc, sc);
    g.translate(-tail, -(bottom + 12));
    g.fillStyle = 'rgba(255,255,255,0.97)';
    g.shadowColor = 'rgba(0,10,30,0.35)';
    g.shadowBlur = 18;
    roundRect(g, xx, y, w, h, 22);
    g.fill();
    g.beginPath();
    g.moveTo(tail - 10, y + h - 1);
    g.lineTo(tail + 2 - side * 10, y + h + 16);
    g.lineTo(tail + 13, y + h - 1);
    g.fill();
    g.shadowBlur = 0;
    lines.forEach((l, i) => text(g, l, cx, y + 40 + i * 31, { size, weight: 800, color: INK }));
    g.restore();
  }

  // The cooler's reef: a close-up of the same water world as the desktop (his clam bed,
  // the sand, the kelp). The world and his hops are drawn here; Drip himself is drawn
  // bare into a sprite box that the walker places, squashes and shadows.
  let reef = null;
  // a startle: his hat flies off and lands back on, droplets fly off him
  const hatPop = { y: 0, vy: 0, rot: 0, vr: 0, on: false };
  const spray = []; // { x, y, vx, vy, a, r, bubble }
  let sighBubble = -1;
  let mittK = 0;
  // the weather kit, each eased on and off
  const WK = { leaf: 0, shell: 0, straw: 0, fan: 0, mask: 0, scarf: 0, frost: 0, glasses: 0, cap: 0 };
  let wl = null;
  let shellHit = 0;
  let duck = 0;
  let yawnIn = 18;
  const frostPts = Array.from({ length: 22 }, (_, i) => {
    const a = i * 2.39996;
    const r = 40 + ((i * 37) % 60);
    return [Math.cos(a) * r * 0.9, -120 + Math.sin(a) * r * 0.95 - 20, 5 + (i % 3) * 3, i];
  });
  let chillSeen = false;
  let shiverIn = 20;
  let breathIn = 2;
  let lastMood = null;
  const REEF_TOP = 200;
  function renderReef(g, env) {
    const R = reef || (reef = {
      world: createAquariumDesk({ compact: true }),
      walker: createWalker(),
      shelter: createShelter(),
      box: document.createElement('canvas'),
      speech: { text: '', alpha: 0, headY: 0 },
      placed: false,
      note: 0,
    });
    const tf = g.getTransform();
    const dpr = Math.max(1, Math.round(Math.hypot(tf.a, tf.b) * 4) / 4);
    const L = R.world.layout(640, 640, dpr);
    const gone = !!(env.away && env.away.gone);
    const sleeping = lastMood === 'sleep';
    const D0 = R.walker.D;
    const cover = R.shelter.step(env.dt, { want: !!R.world.wantHide && R.walker.here, atBed: D0.phase === 'here' && D0.target === 'bed' });
    if (cover.act) self.act(cover.act);
    const spot = sleeping || cover.spot ? 'bed' : 'middle';
    if (!R.placed) {
      if (!gone) R.walker.place(L, spot);
      R.placed = true;
    }
    const travel = R.walker.step(env.dt, L, R.world, { want: gone ? 'gone' : 'here', spot });
    const D = R.walker.D;
    const inBed = sleeping && D.phase === 'here' && D.target === 'bed';
    const wenv = { ...env, travel, drip: { ...R.walker.info(L), doing: cover.inside ? 'hide' : inBed ? 'nap' : env.doing ? env.doing.kind : null, peek: cover.hide.peek } };
    R.world.back(g, wenv, L);
    for (const ev of L.events) {
      self.act(ev);
      if (ev === 'flinch') R.walker.kick(1.2);
    }

    const S = L.scale;
    const px = Math.ceil(640 * S * dpr);
    const py = Math.ceil((640 + REEF_TOP) * S * dpr);
    if (R.box.width !== px || R.box.height !== py) {
      R.box.width = px;
      R.box.height = py;
    }
    const bg = R.box.getContext('2d');
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.clearRect(0, 0, px, py);
    bg.setTransform(S * dpr, 0, 0, S * dpr, 0, REEF_TOP * S * dpr);
    let lookAt = null;
    if (L.lookAt) {
      const k = 260 * L.u;
      lookAt = [clamp((L.lookAt.x - D.x) / k, -1, 1) * 11, clamp((L.lookAt.y - wenv.drip.headY) / k, -1, 1) * 7];
    }
    self.render(bg, { ...env, away: null, bare: true, hud: false, stay: true, noShadow: true, indoors: false, underwater: true, lookAt, speechOut: R.speech, hide: cover.hide, chill: R.world.chill || 0, reef: R.world.reef ? { ...R.world.reef, tink: R.world.sets ? R.world.sets.tink : 0 } : null, doing: cover.inside ? null : env.doing });
    R.world.shield = self.shieldOn && R.walker.here ? { x: D.x, y: wenv.drip.headY - 70 * L.u, w: 280 * L.u } : null;
    R.walker.draw(g, R.box, L, env.dt, { top: REEF_TOP, noShadow: inBed || cover.inside, tremble: cover.hide.k * (1 - cover.hide.peek * 0.6), crouch: cover.hide.k * (1 - cover.hide.peek), sink: cover.inside ? cover.hide.k * (1 - cover.hide.peek * 0.55) * 95 * L.u : 0, clipY: cover.inside && L.spots.bed ? L.spots.bed.y + 24 * L.u : null });
    R.world.front(g, wenv, L);

    // words and the little meters, full size on top of the water
    if (R.walker.here) speechBubble(g, R.speech.text, D.x, D.y + (R.speech.headY - 574) * S, R.speech.alpha, 0.9, 640);
    R.note += ((D.phase === 'off' ? 1 : 0) - R.note) * ease(env.dt, 3);
    if (R.note > 0.01 && env.away && !env.away.silent) drawAwayNote(g, env.away, env.t, R.note);
    if (env.hud !== false && R.note < 0.99) drawHud(g, env.care, env.t, (sleeping ? 0.55 : 1) * (1 - R.note));
  }

  const self = {
    /** Say something now (the desktop uses this when you click him, or to greet you). */
    say(line, secs = 5) {
      speak(line, secs);
    },
    /** React to something in his world: 'wave', 'surprise', 'dance', 'wink', 'look'. */
    act(name) {
      // the weather's big moments, from his world
      if (name === 'thaw') {
        speak(['Chinook! It\'s melting!', 'Warm air! The ice is breaking up!'][Math.floor(Math.random() * 2)], 4);
        name = 'dance';
      } else if (name === 'aurora') {
        speak('Ooh! Northern lights tonight. Look north!', 5);
        name = 'look';
      }
      if (action && action.name === name) return;
      const dur = { wave: 2.6, dance: 3.6, look: 2.4, wink: 1.6, surprise: 1.1, yawn: 2.6, flinch: 1.5, sigh: 2.0, shiver: 2.2 }[name];
      if (!dur) return;
      if (name === 'flinch') {
        Object.assign(hatPop, { y: 0, vy: -760, rot: 0, vr: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 3), on: true });
        for (let k = 0; k < 8; k++) {
          const a = -Math.PI / 2 + (k / 7 - 0.5) * 3.0 + (Math.random() - 0.5) * 0.3;
          const v = 300 + Math.random() * 200;
          spray.push({ x: Math.cos(a) * 135, y: -120 + Math.sin(a) * 125, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, a: 1.25, r: 13 + Math.random() * 7 });
        }
        speak(['Eep!', 'Yikes!', 'Whoa!'][Math.floor(Math.random() * 3)], 1.8);
      }
      if (name === 'sigh') sighBubble = 0.45;
      hop = null;
      toy = null;
      action = { name, t: 0, dur };
    },
    render(g, env) {
      // The cozy room world: Drip at home in his room instead of his tank.
      if (!env.bare && env.settings.pet.world === 'room') {
        (room || (room = createRoomCooler())).render(g, env);
        env = { ...env, bare: true, indoors: true };
      } else if (!env.bare && typeof document !== 'undefined') {
        renderReef(g, env);
        return;
      }
      const { sys, settings, dt, t, now } = env;
      const care = env.care;
      // a moment from the mind (hello, welcome back, GG, a record): act it out once
      const mm = env.mindMoment;
      if (mm && mm.at !== momentSeen) {
        momentSeen = mm.at;
        const how = { wave: 'wave', cheer: 'dance', dance: 'dance', curious: 'look', happy: 'wink' }[mm.mood];
        if (how) brainAct(how);
      }
      stay = !!env.stay;
      const { mood, ds } = chooseMood(env);
      lastMood = mood;
      // a cold day (the reef frozen over, or a bitter wind chill): mittens and earmuffs on,
      // a big "Brrr!" when it first bites, shivers now and then, breath in little bubbles
      const chill = env.chill || 0;
      mittK += ((chill > 0.4 ? 1 : 0) - mittK) * ease(dt, 3);
      if (chill > 0.6 && !chillSeen && mood !== 'sleep') {
        chillSeen = true;
        self.act('shiver');
        speak(['Brrr!', 'Brrr, it\'s freezing!', 'Ooh, chilly!'][Math.floor(Math.random() * 3)], 2.6);
      }
      if (chill < 0.3) chillSeen = false;
      shiverIn -= dt;
      if (chill > 0.5 && shiverIn <= 0 && !action && mood !== 'sleep') {
        self.act('shiver');
        shiverIn = 16 + Math.random() * 26;
      }
      breathIn -= dt;
      if (chill > 0.3 && breathIn <= 0 && mood !== 'sleep') {
        breathIn = 2.4 + Math.random() * 1.2;
        for (let k = 0; k < 3; k++) spray.push({ x: 6 + k * 5, y: -80 - k * 6, vx: 20 + k * 8, vy: -70 - k * 20, a: 0.9, r: 4 + k * 1.5, bubble: true });
      }
      const u = settings.units;
      let w = weather.data;
      let wd = w ? describe(w.code) : null;
      if (settings._demo === 'snow') {
        wd = { kind: 'snow', text: 'Snow' };
        w = { ...(w || {}), temp: -1, isDay: 1 };
      }
      // Indoors (the cozy room) there's no umbrella: the rain stays on the window.
      const raining = wd && (wd.kind === 'rain' || wd.kind === 'storm') && !env.indoors && !env.underwater;
      const cold = w && (wd.kind === 'snow' || w.temp <= 4);
      const sunny = w && wd.kind === 'clear' && w.temp >= 24 && w.isDay;
      // Gone through the hatch to his desktop home (only when the Drip app says so).
      const visiting = !!(env.away && env.away.gone);
      const drinking = care.water && mood !== 'sleep' && !visiting;
      const partying = !!care.party && mood !== 'sleep' && !drinking;
      // ---- the weather, acted out: his face, his pose and his kit ----
      const reef = env.reef || null;
      const rAny = reef ? reef.id : null;
      const calmish = mood === 'chill' || mood === 'drowsy' || mood === 'tired';
      const rid = rAny && calmish && !drinking && !partying && !visiting && !env.doing && !(env.hide && env.hide.k > 0.3) ? rAny : null;
      wl = rid ? WEATHER_LOOK[rid] || null : null;
      {
        const always = rAny ? WEATHER_LOOK[rAny] || {} : {};
        for (const key of Object.keys(WK)) {
          // what he wears stays on whatever he's doing; what he holds only when he's free
          const worn = key === 'scarf' || key === 'frost' || key === 'cap' || key === 'straw' || key === 'mask';
          const on = worn ? !!always[key] && !visiting : !!(wl && wl[key]);
          WK[key] += ((on ? 1 : 0) - WK[key]) * ease(dt, 3);
        }
      }
      if (reef && reef.tink > 0.5 && WK.shell > 0.5) {
        shellHit = 1;
        duck = 1;
      }
      shellHit = Math.max(0, shellHit - dt * 2.5);
      duck = Math.max(0, duck - dt * 1.6);
      self.shieldOn = WK.shell > 0.5;
      // the downpour bouncing off him
      if (wl && wl.splash && Math.random() < dt * 9) {
        const sd = Math.random() < 0.5 ? -1 : 1;
        spray.push({ x: sd * (70 + Math.random() * 40), y: -10 - Math.random() * 30, vx: sd * (80 + Math.random() * 120), vy: -(160 + Math.random() * 160), a: 1, r: 5 + Math.random() * 4 });
      }
      if (wl && wl.yawn) {
        yawnIn -= dt;
        if (yawnIn <= 0 && !action) {
          self.act('yawn');
          yawnIn = 22 + Math.random() * 30;
        }
      }
      const holiday = care.holiday;
      const decor = holiday && holiday.decor && holiday.decor !== 'hearts' ? holiday.decor : null;
      xmin = raining && mood !== 'sleep' ? 330 : care.snowman > 0.02 && !env.bare ? 270 : XMIN;
      xmax = Math.max(xmin, decor ? 390 : XMAX);
      if (env.stay) xmin = xmax = 320; // the desktop walks him around itself
      if (partying) care.partied(dt);

      heat += ((mood === 'hot' ? 1 : 0) - heat) * ease(dt, 1.5);
      sleepy += ((mood === 'sleep' ? 1 : 0) - sleepy) * ease(dt, 1);
      snowCover += ((care.snowing || care.snowman > 0.05 ? 1 : 0) - snowCover) * ease(dt, 0.8);

      // ---- reactions ----
      if (sys.cpuLoad != null) {
        if (loadAvg == null) loadAvg = sys.cpuLoad;
        if (sys.cpuLoad - loadAvg > 0.3 && mood !== 'sleep' && (!action || action.name !== 'surprise')) {
          action = { name: 'surprise', t: 0, dur: 1.1 };
          hop = null;
          fx.push({ k: 'bang', x, y: OY - 290 * P, a: 1, v: 10 });
          if (Math.random() < 0.5) speak(Math.random() < 0.5 ? 'Whoa! What was that?' : 'Eek! Busy all of a sudden', 3.5);
        }
        loadAvg += (sys.cpuLoad - loadAvg) * ease(dt, 0.4);
      }
      if (wasHot && mood !== 'hot') relief = 4;
      wasHot = mood === 'hot';
      relief = Math.max(0, relief - dt);

      // ---- things worth remarking on as they happen ----
      if (prevMood && mood !== prevMood && mood !== 'sleep') {
        const back = prevMood === 'gaming' || prevMood === 'busy';
        const line = {
          gaming: ds.state === 'during' && blockKind(ds.current.label) === 'focus' ? `Game time? It’s ${ds.current.label} till ${fmtMins(ds.current.end, settings.clock24)}!` : 'Ooh, game time!',
          busy: 'Whoa, lots going on!',
          tired: 'I’m getting tired… break soon?',
          chill: prevMood === 'sleep' ? 'Morning! I missed you' : back ? 'Phew, all quiet again' : null,
        }[mood];
        if (line) speak(line, 5);
      }
      prevMood = mood;
      tempClock += dt;
      if (sys.cpuTemp != null) {
        if (lastTemp == null) lastTemp = sys.cpuTemp;
        const d = sys.cpuTemp - lastTemp;
        if (Math.abs(d) >= 10 && tempClock > 40 && mood !== 'hot' && mood !== 'sleep') {
          speak(d > 0 ? `Warming up! CPU’s at ${tempStr(sys.cpuTemp, u)} now` : `Cooling off, ${tempStr(sys.cpuTemp, u)} now`, 5);
          lastTemp = sys.cpuTemp;
          tempClock = 0;
        }
      }
      const sky = wd ? wd.kind : null;
      if (prevSky && sky && sky !== prevSky && mood !== 'sleep') {
        speak({ rain: 'Ooh, it’s raining!', storm: 'Thunder! Eek!', snow: 'It’s snowing!! Snowman time!', clear: 'The sun’s out!' }[sky], 6);
      }
      if (sky) prevSky = sky;

      // ---- idle life ----
      const calm = mood === 'chill' || mood === 'drowsy' || mood === 'tired';
      if ((!calm || drinking || partying || visiting) && action && action.name !== 'surprise') {
        action = null;
        hop = null;
        toy = null;
      }
      if (!action && calm && !drinking && !partying && !visiting) {
        if (x < xmin - 5 || x > xmax + 5) {
          hopTarget = clamp(x, xmin, xmax);
          action = { name: 'hop', t: 0, dur: 99 };
        } else {
          actionTimer -= dt;
          if (actionTimer <= 0) {
            // big weather keeps him busy living through it: fewer idle fidgets
            const busyWx = wl && !wl.idleOk;
            if (!busyWx || Math.random() < 0.25) startAction(mood, care);
            actionTimer = busyWx ? 10 + Math.random() * 12 : 3 + Math.random() * 5;
          }
        }
      }
      if (action && action.name === 'hop') {
        if (!hop) {
          const dir = Math.sign(hopTarget - x);
          const to = Math.abs(hopTarget - x) < 56 ? hopTarget : x + dir * 52;
          hop = { from: x, to, t: -0.24 }; // a short crouch to wind up first
        }
        hop.t += dt / 0.5;
        const p = clamp(hop.t, 0, 1);
        x = hop.from + (hop.to - hop.from) * p;
        jumpY = -4 * p * (1 - p) * 46; // a real arc: fast up, a hang, fast down
        facing += (Math.sign(hop.to - hop.from) - facing) * ease(dt, 10);
        if (p >= 1) {
          land = 1;
          fx.push({ k: 'dust', x: x - 40, y: OY, a: 0.7, v: -1 }, { k: 'dust', x: x + 40, y: OY, a: 0.7, v: 1 });
          hop = null;
          if (Math.abs(x - hopTarget) < 1) {
            action = action.next ? { name: action.next, t: 0, dur: 4.5 } : null;
            jumpY = 0;
          }
        }
      } else if (action && action.name === 'bubble' && toy) {
        toy.y -= dt * 80;
        facing += (Math.sign(toy.x - x) * 0.8 - facing) * ease(dt, 6);
        lookTarget = [Math.sign(toy.x - x) * 6, -6];
        const headY = OY - 250 * P;
        if (!toy.popped && toy.y < headY + 50) {
          action.jump = (action.jump || 0) + dt / 0.5;
          jumpY = -Math.sin(Math.min(1, action.jump) * Math.PI) * 54;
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
          jumpY = -Math.sin(Math.min(1, action.jump) * Math.PI) * 54;
        }
      } else if (action && action.name === 'build') {
        facing += (-1 - facing) * ease(dt, 6);
        lookTarget = [-8, 3];
        puffTimer -= dt;
        if (puffTimer <= 0) {
          fx.push({ k: 'dust', x: SNOWMAN_X + 40 + Math.random() * 24, y: OY - 90 - Math.random() * 70, a: 0.8, v: -0.5 });
          puffTimer = 0.4;
        }
      } else if (action && action.name === 'surprise') {
        const p = action.t / 0.6;
        jumpY = p < 1 ? -Math.sin(p * Math.PI) * 40 : 0;
      } else if (action && action.name === 'flinch') {
        // a split-second crouch, then he jolts straight up and drops back
        const at = action.t;
        jumpY = at < 0.06 ? (at / 0.06) * 8 : at < 0.56 ? -Math.sin(((at - 0.06) / 0.5) * Math.PI) * 74 : 0;
      } else if (action && action.name === 'shiver') {
        jumpY = Math.sin(t * 46) * 2.2 * Math.sin(Math.min(1, action.t / action.dur) * Math.PI);
        facing += (Math.sin(t * 40) * 0.08 - facing) * ease(dt, 20);
      } else if (action && action.name === 'sigh') {
        // all the air goes out of him, and he settles
        const at = action.t / action.dur;
        jumpY = Math.sin(Math.min(1, at * 1.6) * Math.PI) * 7;
      } else {
        jumpY += (0 - jumpY) * ease(dt, 12);
        facing += (0 - facing) * ease(dt, 3);
      }
      if (action) {
        action.t += dt;
        if (action.t >= action.dur) action = null;
      }
      land = Math.max(0, land - dt * 4);

      // ---- tank (left out on the desktop, where Drip stands on the wallpaper) ----
      if (!env.bare) {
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
      // Valentine's: hearts drifting up
      if (holiday && holiday.decor === 'hearts') {
        floatTimer -= dt;
        if (floatTimer <= 0) {
          floaters.push({ x: 60 + Math.random() * 520, y: 660, s: 8 + Math.random() * 9, v: 28 + Math.random() * 22, ph: Math.random() * TAU });
          floatTimer = 0.9;
        }
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.y -= f.v * dt;
        if (f.y < -20) {
          floaters.splice(i, 1);
          continue;
        }
        g.globalAlpha = 0.5;
        g.fillStyle = '#ff7aa2';
        heart(g, f.x + Math.sin(t * 1.5 + f.ph) * 10, f.y, f.s);
      }
      g.globalAlpha = 1;
      // Halloween night: bats
      if (holiday && holiday.bats) {
        for (let i = 0; i < 3; i++) {
          const bx = ((t * 55 + i * 260) % 860) - 110;
          drawBat(g, bx, 150 + i * 46 + Math.sin(t * 2 + i) * 18, Math.sin(t * 14 + i * 2));
        }
      }
      // snow globe
      if (care.snowing) {
        g.fillStyle = 'rgba(255,255,255,0.85)';
        for (const f of flakes) {
          f.y += dt * 26 * f.s;
          f.ph += dt;
          if (f.y > 650) {
            f.y = -10;
            f.x = Math.random() * 640;
          }
          g.beginPath();
          g.arc(f.x + Math.sin(f.ph) * 8, f.y, f.r, 0, TAU);
          g.fill();
        }
      }
      // seaweed (making room for the snowman and decorations)
      for (const wd2 of weeds) {
        if (wd2.x === 140 && care.snowman > 0.02) continue;
        if (wd2.x === 566 && decor) continue;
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
      if (snowCover > 0.01) {
        g.globalAlpha = snowCover;
        const sn = g.createLinearGradient(0, 500, 0, 640);
        sn.addColorStop(0, night ? '#c9d8ee' : '#f4f9ff');
        sn.addColorStop(1, night ? '#7f93b4' : '#b9cde6');
        g.fillStyle = sn;
        g.beginPath();
        g.moveTo(-10, 640);
        for (let i = 0; i <= 16; i++) {
          const xx = -10 + i * 41;
          const yy = 612 - 110 * Math.sqrt(Math.max(0, 1 - ((xx - 320) / 392) ** 2)) + Math.sin(i * 1.7) * 4;
          g.lineTo(xx, yy);
        }
        g.lineTo(650, 640);
        g.closePath();
        g.fill();
        g.globalAlpha = 1;
      }
      // decorations
      g.save();
      g.translate(SNOWMAN_X, 524);
      g.scale(1.3, 1.3);
      drawSnowman(g, 0, 0, care.snowman, t);
      g.restore();
      }
      if (decor && !env.stay) {
        g.save();
        g.translate(DECOR_X, 516);
        g.scale(1.15, 1.15);
        ({ tree: drawTree, pumpkin: drawPumpkin, cake: drawCake, egg: drawEgg })[decor]?.(g, t);
        g.restore();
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
      const act = action ? action.name : null;
      const dancing = act === 'dance' || partying;
      let bob = Math.sin(t * 1.6) * 6;
      let sx = 1 + Math.sin(t * 1.6 + Math.PI / 2) * 0.02;
      let sy = 2 - sx;
      let tilt = 0;
      if (mood === 'sleep') {
        bob = 0;
        sy = 1 + Math.sin(t * 0.9) * 0.03;
        sx = 2 - sy;
      } else if (drinking) {
        bob = Math.sin(t * 1.2) * 3;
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
      } else if (mood === 'tired') {
        bob = Math.sin(t * 0.8) * 3;
        sy = 0.96;
        sx = 1.03;
      }
      if (wl && !act) {
        if (wl.slump) {
          sx = 1 + 0.07 * wl.slump + Math.sin(t * 1.1) * 0.01;
          sy = 2 - sx;
          bob *= 1 - 0.6 * wl.slump;
        }
        if (wl.crouch) {
          sy = 0.9;
          sx = 1.08;
          bob *= 0.3;
        }
        if (wl.hug) bob *= 0.4;
        if (wl.tremble) bob += Math.sin(t * 46) * 1.6 * wl.tremble;
        if (wl.bounce) bob -= Math.abs(Math.sin(t * 2.4)) * 6;
        // leaning into the current: the gusts push and he pushes back
        if (wl.brace) tilt += -0.17 + Math.sin(t * 2.3) * Math.sin(t * 0.7) * 0.05;
        if (wl.lean) tilt += facing * 0.08 + Math.sin(t * 0.6) * 0.03;
      }
      if (duck > 0) {
        sy -= 0.1 * duck;
        sx += 0.08 * duck;
      }
      if (dancing && !drinking) {
        tilt = Math.sin(t * 7) * 0.12;
        bob = -Math.abs(Math.sin(t * 7)) * 14;
      }
      if (hop && hop.t < 0) {
        bob = 0;
        sy = 0.86; // crouching
      } else if (hop || jumpY < -2) {
        bob = 0;
        sy = 1.08;
      }
      // the jelly: a landing splats him and he wobbles back, a take-off stretches him,
      // and his tip trails when he moves
      const air = jumpY < -2;
      if (air && !wasAir) jel.impulse(1.6);
      wasAir = air;
      if (land > prevLand + 0.5) jel.impulse(-2.6);
      prevLand = land;
      const vx = prevX == null ? 0 : (x - prevX) / Math.max(dt, 1e-3);
      prevX = x;
      jel.step(dt, { rest: sy, vx: vx / P });
      sy = jel.sy;
      sx = jel.sx;

      // doing things alongside you: the prop's pose
      pose = stepProps(props, env.doing || null, dt, t, { bob, touch: env.doing ? env.doing.touch || 0 : 0, lvl: env.doing ? env.doing.bop || 0 : 0 });
      if (pose.k > 0 && !drinking && !(action && action.name === 'hop')) {
        bob *= 1 + (pose.bob - 1) * pose.k;
        tilt += (pose.lean || 0) * pose.k;
      }
      // music: a little bounce on each beat
      if (env.doing && env.doing.bop != null && !drinking) {
        const kick = props.beat.kick;
        bob -= kick * 9;
        sy += kick * 0.04;
        sx -= kick * 0.03;
      }
      gk += ((env.doing && env.doing.glasses ? 1 : 0) - gk) * ease(dt, 4);
      bk += ((env.doing && env.doing.beret ? 1 : 0) - bk) * ease(dt, 4);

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
      if (lookT <= 0 && act !== 'bubble' && act !== 'build') {
        lookTarget = Math.random() < 0.4 ? [0, 0] : [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 7];
        lookT = 1.5 + Math.random() * 3;
      }
      if (act === 'look') lookTarget = [0, 2];
      // Something in his world caught his eye (a fish swimming by, the turtle).
      if (env.lookAt && act !== 'bubble') lookTarget = env.lookAt;
      else if (wl && wl.lookUp && !act) lookTarget = [lookTarget[0] * 0.4, -8 * wl.lookUp];
      if (pose.look && pose.k > 0.3 && !drinking) lookTarget = pose.look;
      look[0] += (lookTarget[0] + facing * 7 - look[0]) * ease(dt, 8);
      look[1] += (lookTarget[1] - look[1]) * ease(dt, 8);

      // arm poses
      const umbrellaUp = raining && mood !== 'sleep' && mood !== 'gaming' && mood !== 'busy' && !drinking;
      let aL = 0.35 + Math.sin(t * 1.6) * 0.05;
      let aR = 0.35 + Math.sin(t * 1.6 + 1) * 0.05;
      let armsFront = false;
      if (mood === 'sleep') aL = aR = 0.12;
      if (mood === 'tired') aL = aR = 0.14;
      if (mood === 'stretch') aL = aR = 2.7 + Math.sin(t * 1.3) * 0.25;
      if (mood === 'hot') aR = 2.3 + Math.sin(t * 16) * 0.35; // fanning itself
      if (mood === 'gaming' || mood === 'busy') {
        aL = aR = -0.55 + Math.sin(t * (mood === 'busy' ? 20 : 9)) * 0.08;
        armsFront = true;
      }
      if (act === 'wave') aR = 2.5 + Math.sin(t * 10) * 0.4;
      if (dancing) {
        aL = 1.5 + Math.sin(t * 7) * 0.9;
        aR = 1.5 - Math.sin(t * 7) * 0.9;
      }
      if (act === 'yawn') aL = aR = 2.2 + Math.sin(action.t * 2) * 0.3;
      if (act === 'surprise') aL = aR = 2.0;
      if (act === 'flinch') {
        const k = Math.max(0, 1 - Math.max(0, action.t - 0.7) / 0.6);
        aL = aR = -0.2 + (2.05 + Math.sin(t * 34) * 0.12 - -0.2) * k;
      }
      if (act === 'sigh') aL = aR = -0.35;
      if (act === 'shiver') {
        // hugging himself, rubbing his arms warm
        aL = -0.95 + Math.sin(t * 17) * 0.22;
        aR = -0.95 - Math.sin(t * 17) * 0.22;
        armsFront = true;
      }
      if (env.hide && env.hide.k > 0.3 && !act) {
        // arms hugged in, shaking
        aL = aR = -0.75 + Math.sin(t * 31) * 0.06;
        armsFront = true;
      }
      if (act === 'build') aL = 1.0 + Math.sin(t * 10) * 0.35;
      if (hop) aL = aR = 1.0;
      if (umbrellaUp) aR = 2.75; // holding the umbrella
      if (wl && !act && !hop) {
        if (wl.arms) {
          if (wl.arms[0] != null) aL = wl.arms[0] + Math.sin(t * 1.6) * 0.06;
          if (wl.arms[1] != null) aR = wl.arms[1] + Math.sin(t * 1.6 + 1) * 0.06;
        }
        if (wl.hug) {
          // arms round himself; in the deep cold he rubs them warm
          const rub = wl.rub ? Math.sin(t * 15) * 0.2 : Math.sin(t * 30) * 0.05;
          aL = -0.95 + rub;
          aR = -0.95 - rub;
          armsFront = true;
        }
        if (wl.fan) aR = 2.2 + Math.sin(t * 9) * 0.3;
        if (wl.catch) aR = 2.6 + Math.sin(t * 1.3) * 0.22;
        if (wl.leaf) aR = wl.leafLow ? 2.45 : 2.75;
        if (wl.cover) {
          // hands clamped on his head against the downpour
          aL = 2.95 + Math.sin(t * 28) * 0.04;
          aR = 2.95 - Math.sin(t * 28) * 0.04;
        }
        if (wl.leafLow) aL = 2.35 + Math.sin(t * 30) * 0.04;
        if (wl.brace) aL += Math.sin(t * 14) * 0.1;
      }
      if (drinking) {
        aL = aR = -0.95;
        armsFront = true;
      } else if (pose.k > 0 && act !== 'wave' && !dancing) {
        const k = pose.k;
        if (pose.aL != null) aL += (pose.aL - aL) * k;
        if (pose.aR != null) aR += (pose.aR - aR) * k;
        if (pose.front && k > 0.5) armsFront = true;
      }
      const hideR = !drinking && pose.mouth === 'shh' && pose.k > 0.4;

      // Travelling: he sinks through a hatch in the floor and pops back up the same way.
      const awayWas = awayP;
      awayP = clamp(awayP + (visiting ? dt : -dt) / TRAVEL_SECS, 0, 1);
      const lift = -(awayP < 1 ? awayP * awayP * (3 - 2 * awayP) : 1) * 470;
      if (awayP > 0 && awayP < 1) {
        hatch = Math.min(1, hatch + dt * 4);
      } else hatch = Math.max(0, hatch - dt * 3);
      if (awayWas >= 1 && awayP < 1) {
        land = 1;
        fx.push({ k: 'pop', x, y: OY - 40, a: 1, v: 0 });
      }
      if (hatch > 0.01) drawHatch(g, x, OY, hatch);
      if (awayP > 0) {
        g.save();
        g.beginPath();
        g.rect(-1000, -1000, 3000, 1000 + OY + 6);
        g.clip();
      }

      // shadow (a world that draws its own on the ground asks for none here)
      if (!env.noShadow) {
        g.fillStyle = `rgba(0,0,0,${0.35 * (1 - Math.min(1, awayP * 3))})`;
        g.beginPath();
        g.ellipse(x, OY + 4, 80 * P * sx * (1 + jumpY / 300), 14, 0, 0, TAU);
        g.fill();
      }

      // ---- the pet ----
      g.save();
      g.translate(x, OY + bob + jumpY - lift);
      g.transform(1, 0, jel.lean, 1, 0, 0);
      g.rotate(tilt);
      g.scale(P * sx, P * sy);

      const base = mood === 'sleep' ? BODY.sleep : BODY.chill;
      let c0 = mix(base[0], BODY.hot[0], heat);
      let c1 = mix(base[1], BODY.hot[1], heat);
      let c2 = mix(base[2], BODY.hot[2], heat);
      if (WK.frost > 0.02) {
        // frosted over: paler and icier
        c0 = mix(c0, [235, 250, 255], WK.frost * 0.35);
        c1 = mix(c1, [170, 220, 245], WK.frost * 0.3);
        c2 = mix(c2, [120, 180, 225], WK.frost * 0.25);
      }
      const armC = rgb(mix(c1, c2, 0.35));
      MITT = mittK;
      ARM_LEN += ((wl && wl.reach && !act ? wl.reach : wl && wl.cover && !act ? 1.9 : 1) - ARM_LEN) * ease(dt, 6);
      if (!armsFront) {
        arm(g, -1, aL, armC);
        if (!hideR) arm(g, 1, aR, armC);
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
      // glass: a glow inside him like light through water, a bright rim, a sheen on the far side
      g.save();
      droplet(g);
      g.clip();
      const inner = g.createRadialGradient(8, -52, 6, 8, -60, 96);
      inner.addColorStop(0, 'rgba(200,250,255,0.42)');
      inner.addColorStop(1, 'rgba(200,250,255,0)');
      g.fillStyle = inner;
      g.fillRect(-100, -160, 200, 170);
      // the rim: light caught around his edge, strongest low and on the shadow side
      g.filter = 'blur(5px)';
      g.lineWidth = 14;
      const rim = g.createLinearGradient(-90, -230, 90, 0);
      rim.addColorStop(0, 'rgba(230,252,255,0.25)');
      rim.addColorStop(1, 'rgba(210,250,255,0.75)');
      g.strokeStyle = rim;
      droplet(g);
      g.stroke();
      g.filter = 'none';
      // a soft shade along his bottom so he sits round and heavy
      const bot = g.createLinearGradient(0, -40, 0, 0);
      bot.addColorStop(0, 'rgba(10,60,140,0)');
      bot.addColorStop(1, 'rgba(10,60,140,0.22)');
      g.fillStyle = bot;
      g.fillRect(-100, -40, 200, 40);
      // the far-side sheen: a long thin crescent
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, -96, 80, -0.15 * Math.PI, 0.18 * Math.PI);
      g.stroke();
      g.restore();
      // the window highlight: a bright glint with a soft bloom
      g.save();
      g.shadowColor = 'rgba(255,255,255,0.9)';
      g.shadowBlur = 12;
      g.fillStyle = 'rgba(255,255,255,0.82)';
      g.beginPath();
      g.ellipse(-44, -156, 13, 27, -0.45, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(-30, -118, 5, 0, TAU);
      g.fill();
      g.restore();
      if (WK.frost > 0.02) {
        g.save();
        droplet(g);
        g.clip();
        frostCoat(g, WK.frost, t, frostPts);
        g.restore();
      }
      // a screen's light on his face (laptop, phone) or a film's flicker
      if (!drinking && pose.k > 0.05 && (pose.eyes === 'screen' || pose.eyes === 'film')) {
        const film = pose.eyes === 'film';
        const f = film ? 0.5 + 0.5 * Math.sin(t * 1.7) * Math.sin(t * 4.3 + 1) : 0.85;
        const col = film ? `${Math.round(150 + 100 * f)},${Math.round(170 + 60 * f)},255` : '130,215,255';
        const gl = g.createRadialGradient(0, -20, 10, 0, -70, 150);
        gl.addColorStop(0, `rgba(${col},${0.32 * pose.k * (0.6 + 0.4 * f)})`);
        gl.addColorStop(1, `rgba(${col},0)`);
        g.save();
        droplet(g);
        g.clip();
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = gl;
        g.fillRect(-120, -260, 240, 270);
        g.restore();
      }
      // cheeks
      const blush = act === 'look' || act === 'wink' || partying ? 0.6 : 0.34;
      g.fillStyle = `rgba(255,110,150,${blush + heat * 0.2 + (env.chill || 0) * 0.3})`;
      g.beginPath();
      g.ellipse(-56, -78, 14, 8, 0, 0, TAU);
      g.ellipse(56, -78, 14, 8, 0, 0, TAU);
      g.fill();

      // eyes
      const ex = 33;
      const ey = -106;
      const sipping = drinking && t % 4 < 2.2;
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
      const shades = env.reef ? WK.glasses > 0.5 : sunny;
      const wEyes = wl && !act && !drinking ? wl.eyes : null;
      if (shades && mood !== 'sleep') {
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
      } else if (wEyes === 'squeeze') {
        // squeezed shut against the cold: > <
        g.lineWidth = 5.5;
        for (const sd of [-1, 1]) {
          const cx = sd * ex;
          g.beginPath();
          g.moveTo(cx - sd * 12, ey - 11);
          g.lineTo(cx + sd * 10, ey);
          g.lineTo(cx - sd * 12, ey + 11);
          g.stroke();
        }
      } else if (sipping || wEyes === 'happy' || (!drinking && (mood === 'stretch' || dancing || act === 'yawn' || (act === 'sigh' && action.t > 0.25 && action.t < 1.5) || act === 'shiver'))) {
        closedArc(-ex, ey, true);
        closedArc(ex, ey, true);
      } else if (mood === 'gaming' && !drinking) {
        g.fillStyle = '#ffd84a';
        g.lineWidth = 3;
        for (const s of [-1, 1]) {
          star(g, s * ex + look[0] * 0.3, ey, 18, Math.sin(t * 3) * 0.2);
          g.fill();
          g.stroke();
        }
      } else {
        const lid = mood === 'busy' ? 0.38 : mood === 'drowsy' ? 0.55 : mood === 'hot' ? 0.45 : mood === 'tired' ? 0.5 : wl && wl.lid && !act ? wl.lid : 0;
        const big = act === 'flinch' ? 1.4 : act === 'surprise' ? 1.25 : act === 'look' ? 1.12 : env.hide && env.hide.k > 0.3 ? 1.18 : wl && wl.big && !act ? wl.big : 1;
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
            const tl = mood === 'busy' ? s * 4 : mood === 'hot' ? -s * 3 : mood === 'tired' ? s * 6 : 0;
            g.moveTo(cx - 16, ly - tl);
            g.lineTo(cx + 16, ly + tl);
            g.stroke();
          }
        }
      }

      drawGlasses(g, gk, t, pose.eyes === 'screen');
      if (wl && wl.brows && !act && !drinking && !shades) brows(g, wl.brows, ex, ey, look);
      if (shades && WK.glasses > 0.5) {
        // a glint sliding across the lenses
        const gx = ((t * 0.5) % 2.2) - 0.6;
        if (gx > 0 && gx < 1) {
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = `rgba(255,255,255,${Math.sin(gx * Math.PI) * 0.9})`;
          g.beginPath();
          g.arc(ex + 8, ey - 8, 5 + Math.sin(gx * Math.PI) * 4, 0, TAU);
          g.fill();
          g.restore();
        }
      }

      // mouth
      g.strokeStyle = INK;
      g.fillStyle = INK;
      g.lineWidth = 5;
      const my = -72;
      const pm = !drinking && pose.k > 0.5 ? pose.mouth : null;
      if (pm === 'shh') {
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(-12, my + 2, 5, 5.5, 0, 0, TAU);
        g.stroke();
      } else if (pm === 'chew') {
        const c = Math.abs(Math.sin(t * 11));
        g.beginPath();
        g.ellipse(0, my - 2, 9 - c * 2, 3 + c * 5, 0, 0, TAU);
        g.fill();
      } else if (drinking) {
        g.beginPath();
        g.ellipse(0, my, sipping ? 5 : 7, sipping ? 5 : 6, 0, 0, TAU);
        g.fill();
      } else if (act === 'flinch' || (act === 'sigh' && action.t < 1.0)) {
        // a little round "o": shock, or blowing the breath out
        const o = act === 'flinch' ? 7.5 : 4 + Math.sin(Math.min(1, action.t / 0.9) * Math.PI) * 6;
        g.beginPath();
        g.ellipse(0, my, o * 0.8, o, 0, 0, TAU);
        g.fill();
      } else if (act === 'shiver') {
        // chattering teeth
        const ch = Math.abs(Math.sin(t * 30)) * 3;
        g.fillStyle = '#ffffff';
        roundRect(g, -15, my - 6 - ch, 30, 12 + ch * 2, 5);
        g.fill();
        g.lineWidth = 3.5;
        g.stroke();
        g.beginPath();
        g.moveTo(-15, my);
        for (let k = 0; k <= 6; k++) g.lineTo(-15 + k * 5, my + (k % 2 ? 3 : -3));
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = INK;
      } else if (env.hide && env.hide.k > 0.3) {
        // a wobbly, worried mouth
        g.lineWidth = 4.5;
        g.beginPath();
        for (let k = 0; k <= 8; k++) {
          const xx = -16 + k * 4;
          const yy = my + Math.sin(k * 1.6 + t * 22) * 2.2;
          k ? g.lineTo(xx, yy) : g.moveTo(xx, yy);
        }
        g.stroke();
      } else if (act === 'yawn' || act === 'surprise') {
        const o = act === 'yawn' ? 8 + Math.sin(Math.min(1, action.t / action.dur) * Math.PI) * 9 : 9;
        g.beginPath();
        g.ellipse(0, my, o * 0.8, o, 0, 0, TAU);
        g.fill();
      } else if (WK.mask > 0.5) {
        // behind the mask
      } else if (wl && wl.mouth && !act) {
        wxMouth(g, wl.mouth, my, t, look);
      } else if (mood === 'sleep' || mood === 'drowsy') {
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(0, my, 6, 4 + (mood === 'sleep' ? Math.sin(t * 0.9) * 1.5 : 0), 0, 0, TAU);
        g.stroke();
      } else if (mood === 'tired') {
        g.lineWidth = 4.5;
        g.beginPath();
        g.arc(0, my + 12, 13, 1.25 * Math.PI, 1.75 * Math.PI);
        g.stroke();
      } else if (mood === 'gaming' || mood === 'stretch' || dancing || act === 'wave' || act === 'wink' || act === 'build') {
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

      if (WK.mask > 0.02) {
        g.save();
        g.globalAlpha = Math.min(1, WK.mask * 1.4);
        faceMask(g, t);
        g.restore();
      }
      scarf(g, t, WK.scarf);
      // things held in front
      if (!drinking && props.shown) {
        drawProp(g, props, pose, t, dt);
      } else if (drinking) {
        g.save();
        g.translate(0, -34);
        g.beginPath();
        g.moveTo(-24, -32);
        g.lineTo(24, -32);
        g.lineTo(18, 26);
        g.quadraticCurveTo(0, 32, -18, 26);
        g.closePath();
        g.fillStyle = 'rgba(220,245,255,0.35)';
        g.fill();
        g.save();
        g.clip();
        const level = 1 - care.waterP * 0.85;
        const surf = 26 - 56 * level;
        g.fillStyle = 'rgba(90,190,255,0.85)';
        g.beginPath();
        g.moveTo(-30, surf);
        for (let i = 0; i <= 6; i++) g.lineTo(-30 + i * 10, surf + Math.sin(t * 4 + i) * 1.5);
        g.lineTo(30, 40);
        g.lineTo(-30, 40);
        g.closePath();
        g.fill();
        g.restore();
        g.strokeStyle = 'rgba(255,255,255,0.9)';
        g.lineWidth = 3;
        g.stroke();
        g.strokeStyle = '#ff6b8a';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(8, 16);
        g.lineTo(4, -32);
        g.lineTo(1, -38);
        g.stroke();
        g.restore();
      } else if (mood === 'gaming' && !props.shown) {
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
        if (!hideR) arm(g, 1, aR, armC);
      }
      if (!drinking && props.shown === 'brush' && pose.k > 0.3) drawBrush(g, handPos(1, aR), t);
      drawShh(g, pose, armC);
      drawPops(g, props, dt, heart);

      // hat: bedtime, a fresh unlock, the holiday, your chosen outfit, or a beanie when cold
      let hat = null;
      if (mood === 'sleep' || WK.cap > 0.5) hat = 'nightcap';
      else if (WK.straw > 0.5) hat = 'straw';
      else if (partying) hat = care.party.id;
      else if (holiday && holiday.hat) hat = holiday.hat;
      else if (care.outfit) hat = care.outfit;
      else if (cold) hat = 'beanie';
      if (!hat && props.shown === 'controller' && pose.k > 0.5) hat = 'headphones';
      // the hat: flies off when he startles, tumbles, and lands back on his head
      if (hatPop.on) {
        hatPop.vy += 2400 * dt;
        hatPop.y += hatPop.vy * dt;
        hatPop.rot += hatPop.vr * dt;
        if (hatPop.y >= 0 && hatPop.vy > 0) {
          hatPop.y = 0;
          hatPop.vy *= -0.28;
          hatPop.vr *= -0.4;
          hatPop.rot *= 0.4;
          if (Math.abs(hatPop.vy) < 60) Object.assign(hatPop, { vy: 0, rot: 0, on: false });
        }
      }
      // in the wind his hat streams downwind, tugging at his head
      const windHat = wl && wl.brace ? 0.22 + Math.sin(t * 7) * 0.06 + Math.sin(t * 2.3) * 0.05 : 0;
      if (windHat) {
        g.save();
        g.translate(0, -190);
        g.rotate(windHat);
        g.translate(0, 190);
      }
      if (hatPop.on || hatPop.y) {
        g.save();
        g.translate(0, -230 + hatPop.y);
        g.rotate(hatPop.rot * 0.12);
        g.translate(0, 230);
      }
      if (mittK > 0.02 && hat !== 'headphones') earmuffs(g, mittK, !hat);
      if (hat) drawHat(g, hat, t);
      else drawBeret(g, bk);
      if (hatPop.on || hatPop.y) g.restore();
      if (windHat) g.restore();
      // droplets thrown off by a startle, and the bubble of a big relieved sigh
      if (sighBubble >= 0 && act === 'sigh' && action.t >= sighBubble) {
        spray.push({ x: 4, y: my - 6, vx: 30, vy: -120, a: 1, r: 16, bubble: true });
        sighBubble = -1;
      }
      for (let k = spray.length - 1; k >= 0; k--) {
        const d = spray[k];
        if (d.bubble) {
          d.vy -= 40 * dt;
          d.x += (d.vx + Math.sin(t * 5) * 20) * dt;
          d.r += 6 * dt;
        } else {
          d.vx *= 1 - dt * 2.4; // water drag
          d.vy = d.vy * (1 - dt * 2.4) + 500 * dt;
          d.x += d.vx * dt;
        }
        d.y += d.vy * dt;
        d.a -= dt * (d.bubble ? 0.45 : 1.0);
        if (d.a <= 0) {
          spray.splice(k, 1);
          continue;
        }
        g.save();
        g.globalAlpha = Math.min(1, d.a);
        if (d.bubble) {
          g.strokeStyle = 'rgba(235,250,255,0.9)';
          g.lineWidth = 3;
          g.beginPath();
          g.arc(d.x, d.y, d.r, 0, TAU);
          g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.8)';
          g.beginPath();
          g.arc(d.x - d.r * 0.35, d.y - d.r * 0.35, d.r * 0.28, 0, TAU);
          g.fill();
        } else {
          // a teardrop pointing the way it flies
          g.translate(d.x, d.y);
          g.rotate(Math.atan2(d.vy, d.vx) + Math.PI / 2);
          g.fillStyle = '#5cc8ff';
          g.strokeStyle = 'rgba(255,255,255,0.9)';
          g.lineWidth = 2.5;
          g.beginPath();
          g.moveTo(0, d.r * 1.6);
          g.bezierCurveTo(d.r * 0.9, d.r * 0.4, d.r, -d.r * 0.6, 0, -d.r);
          g.bezierCurveTo(-d.r, -d.r * 0.6, -d.r * 0.9, d.r * 0.4, 0, d.r * 1.6);
          g.fill();
          g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.85)';
          g.beginPath();
          g.arc(-d.r * 0.3, -d.r * 0.2, d.r * 0.25, 0, TAU);
          g.fill();
        }
        g.restore();
      }

      // the weather kit in his hands
      if (WK.fan > 0.02) {
        g.save();
        g.globalAlpha = Math.min(1, WK.fan * 1.4);
        const [hx, hy] = handPos(1, aR);
        handFan(g, hx, hy, t);
        g.restore();
      }
      if (WK.shell > 0.02) {
        g.save();
        g.globalAlpha = Math.min(1, WK.shell * 1.4);
        shellShield(g, t, { hit: shellHit, duck });
        g.restore();
      }
      if (WK.leaf > 0.02) {
        g.save();
        g.globalAlpha = Math.min(1, WK.leaf * 1.4);
        const [hx, hy] = handPos(1, aR);
        const lf = leafUmbrella(g, hx, hy, t, { low: wl && wl.leafLow ? 1 : 0 });
        g.restore();
        // water running off the leaf's tips
        if (Math.random() < dt * (wl && wl.leafLow ? 6 : 2.5)) {
          const [tx, ty] = lf.tips[Math.random() < 0.5 ? 0 : 1];
          spray.push({ x: tx, y: ty, vx: (Math.random() - 0.5) * 30, vy: 40, a: 0.9, r: 5 });
        }
      }
      // umbrella in the raised right hand
      if (umbrellaUp) {
        const [hx, hy] = handPos(1, aR);
        const ux = hx - 40;
        const uy = -292;
        const ur = 84;
        g.strokeStyle = '#e2e8f0';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(hx, hy + 10);
        g.lineTo(ux, uy);
        g.stroke();
        g.fillStyle = '#ff5d73';
        g.beginPath();
        g.arc(ux, uy, ur, Math.PI, 0);
        for (let i = 0; i < 4; i++) {
          const x1 = ux + ur - (i * ur) / 2;
          g.quadraticCurveTo(x1 - ur / 4, uy - 14, x1 - ur / 2, uy);
        }
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(0,0,0,0.14)';
        g.beginPath();
        g.moveTo(ux, uy - ur);
        g.quadraticCurveTo(ux - 26, uy - 44, ux - ur / 2, uy);
        g.lineTo(ux, uy);
        g.closePath();
        g.fill();
      }
      g.restore();

      if (awayP > 0) g.restore();

      // ---- effects ----
      const headX = x;
      const headY = OY + bob + jumpY - 250 * P * sy;
      if (mood === 'sleep') {
        zTimer -= dt;
        if (zTimer <= 0) {
          fx.push({ k: 'z', x: headX + 70, y: headY + 40, a: 1, v: 20 + Math.random() * 10 });
          zTimer = 1.6;
        }
      }
      if (dancing) {
        noteTimer -= dt;
        if (noteTimer <= 0) {
          fx.push({ k: 'note', x: headX + (Math.random() < 0.5 ? -110 : 110), y: headY + 80, a: 1, v: 0 });
          noteTimer = 0.6;
        }
      }
      if (mood === 'hot' || mood === 'busy' || (wl && wl.sweat)) {
        sweatTimer -= dt;
        if (sweatTimer <= 0) {
          const side = Math.random() < 0.5 ? -1 : 1;
          sweat.push({ x: x + side * (62 + Math.random() * 16) * P, y: OY - 180 * P + Math.random() * 30, v: 0, a: 1 });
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
        teardrop(g, s.x, s.y, 1.5);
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
          heart(g, f.x + Math.sin(f.y / 12) * 4, f.y, 16);
        } else if (f.k === 'note') {
          f.y -= dt * 40;
          g.fillStyle = '#fff3a8';
          note(g, f.x + Math.sin(f.y / 10) * 5, f.y, 16);
        } else if (f.k === 'bang') {
          f.y -= dt * 8;
          text(g, '!', f.x, f.y, { size: 72, weight: 900, color: '#ffd84a', shadow: 10 });
        } else if (f.k === 'dust') {
          f.x += f.v * dt * 40;
          g.fillStyle = 'rgba(220,240,255,0.65)';
          g.beginPath();
          g.arc(f.x, f.y - 4, 12 * (1.6 - f.a), 0, TAU);
          g.fill();
        } else if (f.k === 'pop') {
          g.strokeStyle = 'rgba(230,250,255,0.95)';
          g.lineWidth = 3;
          g.lineCap = 'round';
          const r = 18 + (1 - f.a) * 28;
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
          const hx = headX + k * 44;
          const r2 = (t * 30 + k * 20) % 60;
          g.globalAlpha = 1 - r2 / 60;
          g.beginPath();
          for (let i = 0; i <= 10; i++) {
            const yy = headY - 30 - i * 4 - r2;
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
          const r = 150 * P + Math.sin(t * 2 + i) * 10;
          const s = 7 + Math.sin(t * 4 + i * 2) * 3;
          sparkle(g, x + Math.cos(a) * r, OY - 125 * P + Math.sin(a) * r * 0.7, Math.max(2, s));
        }
      }
      // confetti for parties, birthdays and New Year
      const rate = partying ? 45 : holiday && holiday.confetti ? 7 : 0;
      confettiAcc += rate * dt;
      while (confettiAcc >= 1 && confetti.length < 260) {
        confettiAcc -= 1;
        confetti.push({
          x: Math.random() * 640, y: -10, vx: (Math.random() - 0.5) * 40, vy: 70 + Math.random() * 70,
          rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9, c: CONFETTI[(Math.random() * CONFETTI.length) | 0],
          w: 7 + Math.random() * 5, h: 3.5 + Math.random() * 3,
        });
      }
      if (confettiAcc >= 1) confettiAcc = 0;
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.x += (c.vx + Math.sin(t * 3 + c.rot) * 20) * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
        if (c.y > 660) {
          confetti.splice(i, 1);
          continue;
        }
        const flip = Math.abs(Math.cos(c.rot * 1.7));
        g.save();
        g.translate(c.x, c.y);
        g.rotate(c.rot);
        g.fillStyle = c.c;
        g.fillRect(-c.w / 2, (-c.h / 2) * flip, c.w, c.h * flip + 0.5);
        g.restore();
      }

      // ---- speech: urgent lines stay up; otherwise he chats now and then ----
      const urgent = mood === 'sleep' ? null : urgentLine(env, mood, ds, care, drinking, partying);
      if (say) {
        say.left -= dt;
        if (say.left <= 0) {
          say = null;
          quiet = 14 + Math.random() * 22;
        }
      } else if (!urgent && mood !== 'sleep' && !(env.hide && env.hide.k > 0.2) && !(env.doing && (env.doing.quiet || env.doing.flow))) {
        quiet -= dt;
        if (quiet <= 0) speak(pick(chatter(env, mood, ds, care)), 6);
      }
      const msg = awayP > 0.05 ? '' : urgent || (say && mood !== 'sleep' ? say.text : '');
      if (env.speechOut) {
        // The desktop draws its own, bigger bubble; it just needs the words.
        if (msg) shownMsg = msg;
        bubbleA += ((msg ? 1 : 0) - bubbleA) * ease(dt, 6);
        env.speechOut.text = shownMsg;
        env.speechOut.alpha = bubbleA;
        env.speechOut.headY = OY + bob + jumpY - 300 * P;
      } else {
      if (msg && msg !== shownMsg) {
        shownMsg = msg;
        bubbleSide = x > 320 ? -1 : 1;
      }
      bubbleA += ((msg ? 1 : 0) - bubbleA) * ease(dt, 6);
      if (shownMsg) {
        const hatTop = OY + HAT_TOP[hat || 'none'] * P + jumpY * 0.3;
        const above = Math.min(hatTop, 290) - 14;
        const fits = above - bubbleHeight(g, shownMsg, 400) >= 94;
        if (umbrellaUp) {
          // talk from the left, clear of the umbrella in the right hand
          const right = Math.min(594, x - 52);
          drawBubble(g, shownMsg, bubbleA, x, 300, clamp(right - 90, 150, 232), -1, right);
        } else if (!fits) drawBubble(g, shownMsg, bubbleA, x, OY - 172 * P, 232, bubbleSide);
        else drawBubble(g, shownMsg, bubbleA, x, above, 400, 0);
      }
      }

      // ---- wellbeing and streak ----
      noteA += ((awayP >= 1 ? 1 : 0) - noteA) * ease(dt, 3);
      if (noteA > 0.01 && env.away && !env.away.silent) drawAwayNote(g, env.away, t, noteA);
      if (env.hud !== false && noteA < 0.99) drawHud(g, care, t, (mood === 'sleep' ? 0.55 : 1) * (1 - noteA));
    },
  };
  return self;
}
