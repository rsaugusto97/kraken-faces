// Cooler mockup: the same reef as the desktop, a close-up on the round 640 px screen.
//   at=HH:MM  sky=clear|rain|snow…  act=code|read|game…  doing=nap|garden  fx=1
import { loadSettings } from '../settings.js';
import { createAquariumDesk } from '../worlds/aquarium4.js';
import createPet from '../faces/pet.js';
import { createCare } from '../care.js';
import { useFakeWeather } from '../weather.js';
import { sys, setSys } from '../monitor.js';
import { dayStatus } from '../schedule.js';
import { createWalker } from '../worlds/walker.js';
import { createFx } from '../worlds/fx.js';
import { DOING } from '../mind/react.js';
import { clamp } from '../util.js';

const q = new URLSearchParams(location.search);
useFakeWeather(q.get('sky') || 'partly', q.has('temp') ? Number(q.get('temp')) : 4, q.has('wind') ? { wind: Number(q.get('wind')) } : {});
const at = (q.get('at') || '12:00').split(':').map(Number);
const base = new Date();
base.setUTCHours(at[0], at[1], 0, 0);
const settings = loadSettings();
settings.weather.lat = 51.5;
settings.weather.lon = -0.12;
setSys({ cpuLoad: 0.25, ramPct: 0.4 });
const ACT = q.get('act');
const SPOT = q.get('spot') || (q.get('doing') === 'nap' ? 'bed' : 'middle');

const SIZE = 640;
const DPR = 2;
const canvas = document.getElementById('c');
canvas.width = SIZE * DPR;
canvas.height = SIZE * DPR;
const g = canvas.getContext('2d', { alpha: false });
let fx = null;
if (q.get('fx')) {
  const glc = document.createElement('canvas');
  glc.style.cssText = 'position:absolute;inset:0;width:640px;height:640px';
  canvas.after(glc);
  fx = createFx(glc);
}
const world = createAquariumDesk({ compact: true, demoLife: q.get('life') === 'demo' });
const pet = createPet();
const care = createCare();
const walker = createWalker();
const box = document.createElement('canvas');
const bg = box.getContext('2d');
const TOP = 200;
let T = 0;
let placed = false;

function frame(dt) {
  T += dt;
  const now = new Date(base.getTime() + T * 1000);
  const env = { settings, sys, dt, t: T, now, kraken: true, dayStatus: dayStatus(settings.day, now) };
  env.care = care.step(env);
  const L = world.layout(SIZE, SIZE, DPR);
  if (!placed) {
    walker.place(L, SPOT);
    placed = true;
  }
  env.travel = walker.step(dt, L, world, { want: 'here', spot: SPOT });
  const D = walker.D;
  const doing = q.get('doing') || null;
  env.drip = { ...walker.info(L), doing };
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  world.back(g, env, L);
  for (const ev of L.events) pet.act(ev);
  const S = L.scale;
  const px = Math.ceil(640 * S * DPR);
  const py = Math.ceil((640 + TOP) * S * DPR);
  if (box.width !== px || box.height !== py) {
    box.width = px;
    box.height = py;
  }
  bg.setTransform(1, 0, 0, 1, 0, 0);
  bg.clearRect(0, 0, px, py);
  bg.setTransform(S * DPR, 0, 0, S * DPR, 0, TOP * S * DPR);
  let lookAt = null;
  if (L.lookAt) {
    const k = 260 * L.u;
    lookAt = [clamp((L.lookAt.x - D.x) / k, -1, 1) * 11, clamp((L.lookAt.y - env.drip.headY) / k, -1, 1) * 7];
  }
  const act = ACT ? { ...DOING[ACT], kind: ACT, touch: 0.9 } : null;
  const speech = { text: '', alpha: 0, headY: 0 };
  pet.render(bg, { ...env, doing: act, bare: true, hud: false, stay: true, noShadow: true, indoors: false, underwater: true, lookAt, speechOut: speech, forceMood: doing === 'nap' ? 'sleep' : null });
  walker.draw(g, box, L, dt, { top: TOP, noShadow: doing === 'nap' });
  world.front(g, env, L);
  if (fx) fx.draw(canvas, { t: T, dark: L.o.dark, surf: L.surfaceY / L.H, floorY: L.floorY / L.H, storm: L.gloom ?? 0, ...(L.light ? { sunX: L.light.sunX, moon: L.light.moon, sunCol: L.light.sunCol } : {}) });
}

let last = performance.now();
function loop(now) {
  frame(Math.min(0.1, (now - last) / 1000));
  last = now;
  requestAnimationFrame(loop);
}
window.__mock = {
  advance(secs, fps = 30) {
    for (let i = 0; i < secs * fps; i++) frame(1 / fps);
    return { phase: walker.D.phase };
  },
};
document.fonts.load('900 20px Nunito').finally(() => {
  frame(0.016);
  window.__ready = true;
  if (!q.get('still')) requestAnimationFrame(loop);
});
