// Mockup driver for the water world v2: scripted beats so we can look at stills and clips
// before wiring it into the app. Params:
//   theme=lagoon|kelp  at=HH:MM  sky=clear|partly|rain|storm|snow|fog
//   script=idle|arrive|leave  to=garden|rock|bed|middle|board  from=<spot>
//   play=1 (real time)  cpu=0..1  garden=0..1  turtle=<secs until it comes by>

import { loadSettings } from '../settings.js';
import { createAquariumDesk as createV2 } from '../worlds/aquarium2.js';
import { createAquariumDesk as createV3 } from '../worlds/aquarium3.js';
import { createAquariumDesk as createV4 } from '../worlds/aquarium4.js';
import createPet from '../faces/pet.js';
import { createCare } from '../care.js';
import { useFakeWeather } from '../weather.js';
import { sys, setSys } from '../monitor.js';
import { dayStatus } from '../schedule.js';
import { book, wateringCan } from '../worlds/common.js';
import { clamp } from '../util.js';
import { createFx } from '../worlds/fx.js';
import { createJelly, createHopper } from '../motion.js';
import { DOING as ACTS } from '../mind/react.js';
const TOP = 200; // extra space above Drip in his sprite box
const ACT = new URLSearchParams(location.search).get('act');

const q = new URLSearchParams(location.search);
const theme = q.get('theme') || 'lagoon';
const script = q.get('script') || 'idle';
const to = q.get('to') || 'middle';
const from = q.get('from') || 'middle';
const DOING = { garden: 'garden', rock: 'read', bed: 'nap', middle: 'watch', board: 'watch', rug: 'watch', hatch: 'watch' };
useFakeWeather(q.get('sky') || 'partly', Number(q.get('temp')) || (q.get('sky') === 'snow' ? -3 : 16));
const at = (q.get('at') || '12:00').split(':').map(Number);
const base = new Date();
base.setUTCHours(at[0], at[1], 0, 0); // London, so UTC is local time
const settings = loadSettings();
settings.weather.lat = 51.5;
settings.weather.lon = -0.12;
settings.pet.world = 'aquarium';
setSys({ cpuLoad: Number(q.get('cpu') || 0.25), ramPct: 0.4 });

const canvas = document.getElementById('desk');
const g = canvas.getContext('2d', { alpha: false });
let fx = null;
if (q.get('fx')) {
  const glc = document.createElement('canvas');
  glc.id = 'fx';
  glc.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh';
  document.body.appendChild(glc);
  fx = createFx(glc);
}
const V3 = q.get('v') === '3' || q.get('v') === '4';
const world = (q.get('v') === '4' ? createV4 : V3 ? createV3 : createV2)({ theme, turtleAt: q.get('turtle') != null ? Number(q.get('turtle')) : 999, turtleDir: Number(q.get('tdir') || 1), turtleY: null, demoLife: q.get('life') === 'demo' });
const pet = createPet();
const care = createCare();
const box = document.createElement('canvas');
const bg = box.getContext('2d');
const home = { garden: Number(q.get('garden') || 0.6), watered: 0 };

const SPEED = Number(q.get('speed') || 1);
const jelly = createJelly();
let hopper = null;
let dripVx = 0;
let landHit = 0;
const TUBE = 1.25;
const POP = 0.9;
const HOP = 0.42;
let T = 0;
let L = null;
const D = { popScale() { return 0.3 + 0.7 * Math.min(1, clamp(this.flyP) / 0.4); }, x: 0, y: 0, phase: 'off', hop: null, squash: 0, facing: 1, doing: null, landed: false, flyP: 0 };
let started = false;

function startState() {
  const s = L.spots;
  if (script === 'idle') Object.assign(D, { x: s[to].x, y: s[to].y, phase: 'here', doing: DOING[to] });
  else if (script === 'roam') Object.assign(D, { x: s.middle.x, y: s.middle.y, phase: 'here', doing: 'watch', roamI: 0, stay: 1.2 });
  else if (script === 'arrive') Object.assign(D, { phase: 'tube' });
  else if (script === 'leave') Object.assign(D, { x: s[from].x, y: s[from].y, phase: 'walk', target: 'hatch' });
  started = true;
}

const easeIn = (p) => p * p;
const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

function stepDrip(dt) {
  const s = L.spots;
  const u = L.u;
  D.landed = false;
  D.squash = Math.max(0, D.squash - dt / 0.35);
  let travel = null;
  if (D.phase === 'tube') {
    D.tubeT = (D.tubeT || 0) + dt;
    const p = clamp(D.tubeT / TUBE);
    travel = { s: easeIn(p), speed: 0.4 + p };
    if (p >= 1) {
      D.phase = 'pop';
      D.flyP = 0;
      world.burst(L);
    }
  } else if (D.phase === 'pop') {
    // he drips out of the tap: swells, hangs, lets go, falls and lands with a squash
    D.flyP += dt / POP;
    const p = clamp(D.flyP);
    const a = L.mouth;
    const land = { x: a.x + 70 * u, y: s.hatch.y };
    if (V3) {
      // shoots out of the pipe's mouth to the left and lands on the sand
      const b = s.hatch;
      D.x = a.x + (b.x - a.x) * p;
      D.y = a.y + 60 * u + (b.y - a.y - 60 * u) * p - Math.sin(p * Math.PI) * 90 * u;
      D.facing = -1;
    } else if (p < 0.5) {
      D.x = a.x;
      D.y = a.y + 300 * L.scale * D.popScale() * 1.2;
    } else {
      const f = (p - 0.5) / 0.5;
      const y0 = a.y + 300 * L.scale * 1.2;
      D.x = a.x + (land.x - a.x) * f;
      D.y = y0 + (land.y - y0) * f * f;
    }
    if (!V3) D.facing = 1;
    if (p >= 1) {
      D.phase = 'walk';
      D.target = to;
      D.landed = true;
      landHit = 1;
      jelly.impulse(-4.2); // a big splat after the fall
    }
  } else if (D.phase === 'walk') {
    const spot = s[D.target];
    if (!hopper) hopper = createHopper({ height: 46 * u, secs: HOP });
    if (!hopper.busy) {
      const dx = spot.x - D.x;
      if (Math.abs(dx) < 2 && Math.abs(spot.y - D.y) < 2) {
        if (D.target === 'hatch' && script === 'leave') {
          D.phase = 'dive';
          D.flyP = 0;
        } else {
          D.phase = 'here';
          D.doing = DOING[D.target];
        }
      } else {
        const step = Math.min(Math.abs(dx), 110 * u);
        const tx = D.x + Math.sign(dx) * step;
        const ty = Math.abs(dx) <= 110 * u ? spot.y : D.y + (spot.y - D.y) * (step / Math.abs(dx || 1));
        hopper.hop(D.x, D.y, tx, ty);
        if (dx && Math.sign(dx) !== D.facing) jelly.nudge(-Math.sign(dx) * 1.2); // a turn swings his tip
        if (dx) D.facing = Math.sign(dx);
      }
    }
    if (hopper.busy) {
      const h = hopper.step(dt, D.x, D.y);
      D.x = h.x;
      D.y = h.y;
      D.hop = h.airborne || h.crouching ? h : null;
      D.rest = h.rest;
      dripVx = h.vx;
      if (h.events.includes('takeoff')) jelly.impulse(2.6);
      if (h.events.includes('land')) {
        jelly.impulse(-3.2);
        D.landed = true;
        landHit = 0.6;
      }
    }
  } else if (D.phase === 'dive') {
    D.flyP += dt / POP;
    const p = clamp(D.flyP);
    const a = s.hatch;
    const b = L.mouth;
    D.x = a.x + (b.x - a.x) * p;
    D.y = a.y + (b.y - a.y) * p - Math.sin(p * Math.PI) * 170 * u;
    D.facing = -1;
    if (p >= 1) {
      D.phase = 'up';
      D.tubeT = 0;
      world.burst(L);
    }
  } else if (D.phase === 'up') {
    D.tubeT += dt;
    const p = clamp(D.tubeT / TUBE);
    travel = { s: 1 - easeInOut(p), speed: 1 };
    if (p >= 1) D.phase = 'off';
  }
  if (script === 'roam' && D.phase === 'here') {
    D.stay -= dt;
    if (D.stay <= 0) {
      const route = ['rug', 'bed', 'rock', 'bed', 'middle', 'garden', 'board', 'middle'];
      D.roamI = (D.roamI + 1) % route.length;
      D.target = route[D.roamI];
      D.phase = 'walk';
      D.doing = null;
      D.stay = 1.6;
    }
  }
  return travel;
}

function frame(dt) {
  T += dt;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const now = new Date(base.getTime() + T * 1000 * SPEED);
  const env = { settings, sys, dt, t: T, now, kraken: false, dayStatus: dayStatus(settings.day, now) };
  env.care = care.step(env);
  env.home = home;
  L = world.layout(W, H, dpr);
  if (!started) startState();
  const travel = stepDrip(dt);
  const visible = D.phase === 'here' || D.phase === 'walk';
  const S = L.scale;
  const moving = D.phase === 'walk' && !!D.hop;
  env.travel = travel;
  env.drip = { x: D.x, y: D.y, headY: D.y - 150 * L.u, visible, moving, landed: D.landed, impact: landHit, vx: dripVx, airborne: !!(D.hop && D.hop.airborne), doing: D.doing };
  landHit = 0;
  if (D.doing === 'garden') home.garden = Math.min(1, home.garden + dt * 0.08);
  if (q.get('flash')) env.flash = Number(q.get('flash'));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  world.back(g, env, L);

  for (const ev of L.events) pet.act(ev);
  // room above his head for a hat when he stretches tall
  const px = Math.ceil(640 * S * dpr);
  const py = Math.ceil((640 + TOP) * S * dpr);
  if (box.width !== px || box.height !== py) {
    box.width = px;
    box.height = py;
  }
  bg.setTransform(1, 0, 0, 1, 0, 0);
  bg.clearRect(0, 0, px, py);
  bg.setTransform(S * dpr, 0, 0, S * dpr, 0, TOP * S * dpr);
  let lookAt = null;
  if (L.lookAt) {
    const k = 260 * L.u;
    lookAt = [clamp((L.lookAt.x - D.x) / k, -1, 1) * 11, clamp((L.lookAt.y - env.drip.headY) / k, -1, 1) * 7];
  }
  const speech = { text: '', alpha: 0, headY: 0 };
  const doing = ACT ? { ...ACTS[ACT], kind: ACT, touch: 0.9, bop: ACT === 'music' || new URLSearchParams(location.search).get('music') ? 0.25 + 0.25 * Math.max(0, Math.sin(T * 7.5)) ** 8 : undefined } : null;
  if (ACT === 'music') Object.assign(doing, { prop: null, text: 'Bopping' });
  pet.render(bg, { ...env, doing, noShadow: true, bare: true, hud: false, stay: true, indoors: false, forceMood: D.doing === 'nap' ? 'sleep' : null, speechOut: speech, lookAt });
  if (D.phase === 'pop' || D.phase === 'dive' || visible) {
    // squash and stretch: stretched in flight, squashed on landing
    let sx = 1;
    let sy = 1;
    let sc = 1;
    if (D.phase === 'pop') {
      const p = clamp(D.flyP);
      sc = D.popScale();
      if (V3) {
        const k = Math.sin(p * Math.PI);
        sx = 1 + 0.15 * k;
        sy = 1 - 0.1 * k;
      } else if (p < 0.5) {
        const wob = Math.sin(p * 40) * 0.04 * (1 - p * 2);
        sx = 1 - 0.12 - wob;
        sy = 1 + 0.2 + wob;
      } else {
        sx = 0.86;
        sy = 1.18;
      }
    } else if (D.phase === 'dive') {
      const p = clamp(D.flyP);
      const k = Math.sin(p * Math.PI);
      sx = 1 - 0.18 * k;
      sy = 1 + 0.25 * k;
      sc = 1 - 0.65 * Math.max(0, p * 2.2 - 1.2);
    } else {
      // walking about: the jelly springs do the squash, stretch and wobble
      jelly.step(dt, { rest: D.rest || 1, vx: dripVx / L.u });
      sx = jelly.sx;
      sy = jelly.sy;
    }
    D.rest = 1;
    dripVx *= 0.8;
    // shadow on the sand: stays on the ground, shrinks and fades as he rises
    const floorY = L.groundAt ? L.groundAt(D.x) + 10 * L.u : L.ground;
    const lift = Math.max(0, floorY - D.y);
    const k = clamp(1 - lift / (160 * L.u));
    if (visible && D.doing !== 'read' && D.doing !== 'nap') {
      g.fillStyle = `rgba(40,30,20,${0.3 * (0.35 + 0.65 * k)})`;
      g.beginPath();
      g.ellipse(D.x, floorY + 2 * L.u, 66 * L.u * sx * (0.55 + 0.45 * k), 11 * L.u * (0.55 + 0.45 * k), 0, 0, Math.PI * 2);
      g.fill();
    }
    g.save();
    g.translate(D.x, D.y);
    if (D.phase === 'here' || D.phase === 'walk') g.transform(1, 0, jelly.lean, 1, 0, 0); // his tip trails behind
    g.scale(sx * sc, sy * sc);
    g.drawImage(box, -320 * S, -(574 + TOP) * S, 640 * S, (640 + TOP) * S);
    g.restore();
  }
  if (D.phase === 'here' && D.doing === 'garden') {
    g.save();
    g.translate(D.x - D.facing * 70 * L.u, D.y - 80 * L.u);
    g.scale(-D.facing, 1);
    wateringCan(g, 0, 0, 1.1 * L.u, 0.45 + Math.sin(T * 2) * 0.12, T);
    g.restore();
  }
  if (D.phase === 'here' && D.doing === 'read') book(g, D.x, D.y - 70 * L.u, 0.9 * L.u, T);
  world.front(g, env, L);
  if (fx) fx.draw(canvas, { t: T, dark: L.o.dark, surf: L.surfaceY / L.H, floorY: L.floorY / L.H, storm: L.o.kind === 'storm' ? 1 : 0, ...(L.light ? { sunX: L.light.sunX, moon: L.light.moon, sunCol: L.light.sunCol } : {}) });
}

window.__mock = {
  advance(secs, fps = 30) {
    const n = Math.round(secs * fps);
    for (let i = 0; i < n; i++) frame(1 / fps);
    return { T, phase: D.phase, x: D.x };
  },
  get T() { return T; },
};

const fontReady = Promise.race([
  Promise.all(['400 20px Nunito', '800 20px Nunito', '900 20px Nunito'].map((f) => document.fonts.load(f))).catch(() => {}),
  new Promise((r) => setTimeout(r, 1500)),
]);
fontReady.then(() => {
  frame(1 / 30);
  window.__ready = true;
  if (q.get('play')) {
    let last = performance.now();
    const loop = (now) => {
      frame(Math.min(0.05, (now - last) / 1000));
      last = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
});
