// Drip's desktop home: the Drip app shows this page behind your desktop icons.
// It runs Drip's brain (brain.js) and draws his world (worlds/*) with Drip in it,
// walking between the spots of his room and doing things there.

import createPet from './faces/pet.js';
import { createBrain, presence } from './brain.js';
import { sys, stepMonitor, setSys } from './monitor.js';
import { tickWeather, weather } from './weather.js';
import { dayStatus } from './schedule.js';
import { nowLine, outlookLine } from './companion.js';
import { clamp, fmtDuration, fmtMins } from './util.js';
import { TIER_COLOR } from './care.js';
import { createAquariumDesk } from './worlds/aquarium.js';
import { createRoomDesk } from './worlds/room.js';
import { book, noticeBoard, speechBubble, wateringCan } from './worlds/common.js';

const WORLDS = { aquarium: createAquariumDesk, room: createRoomDesk };
const HOP_SECS = 0.42;

/**
 * Start the desktop on a canvas. `getSettings` returns current settings; `applySettings`
 * is called with newer settings from the hub. `size()` returns { W, H } in CSS pixels.
 */
export function startDesk(canvas, { hub, getSettings, applySettings, size, timeOffset = () => 0 }) {
  const g = canvas.getContext('2d', { alpha: false });
  const brain = createBrain(hub, { getSettings, applySettings });
  const pet = createPet();
  const worlds = {};
  const worldOf = (id) => worlds[id] || (worlds[id] = (WORLDS[id] || WORLDS.aquarium)());

  const box = document.createElement('canvas');
  const bg = box.getContext('2d');
  const drip = { x: null, y: null, hop: null, facing: 1, said: 0 };
  const speech = { text: '', alpha: 0, headY: 0 };
  let t = 0;
  let last = performance.now();
  let L = null;
  let lastHit = null;

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    t += dt;
    const settings = getSettings();
    const { W, H, dpr } = size();
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    tickWeather(settings);
    // PC stats: from the cooler (CAM) when it's on, else what the app measures.
    const mon = brain.mon;
    const s = brain.sys;
    if (mon) setSys(mon);
    else if (s && s.cpu != null) setSys({ cpuLoad: s.cpu / 100, ramPct: s.ram != null ? s.ram / 100 : null });
    stepMonitor(dt);

    const date = new Date(Date.now() + timeOffset());
    const env = { settings, sys, dt, t, now: date, kraken: false, dayStatus: dayStatus(settings.day, date) };
    const { care } = brain.step(env);
    env.care = care;
    env.home = brain.home;

    const world = worldOf(settings.pet.world);
    L = world.layout(W, H, dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    world.back(g, env, L);

    // ---- where is Drip in the room? ----
    const snapshot = { where: brain.where, trip: brain.trip };
    const { here } = presence(snapshot, 'desk');
    const act = brain.activity;
    const hatch = L.spots.hatch;
    // Once he's down the hatch, he'll come back up at the pipe.
    if (drip.x == null || (!here && (!brain.trip || Date.now() - brain.trip.at > 1700))) {
      drip.x = hatch.x;
      drip.y = hatch.y;
      drip.hop = null;
    }
    // keeping you company (no cooler): front and centre, doing what you do
    const spot = here && env.doing ? L.spots.middle : here && act ? L.spots[act.spot] || L.spots.middle : null;
    const arrived = spot && Math.abs(drip.x - spot.x) < 2 && Math.abs(drip.y - spot.y) < 2;
    if (here && spot && !arrived && !drip.hop) {
      const dx = spot.x - drip.x;
      const step = Math.min(Math.abs(dx), 110 * L.u);
      const tx = drip.x + Math.sign(dx) * step;
      const ty = Math.abs(dx) <= 110 * L.u ? spot.y : drip.y + (spot.y - drip.y) * (step / Math.abs(dx));
      drip.hop = { fx: drip.x, fy: drip.y, tx, ty, p: 0 };
      if (dx) drip.facing = Math.sign(dx);
    }
    let jump = 0;
    if (drip.hop) {
      const h = drip.hop;
      h.p = Math.min(1, h.p + dt / HOP_SECS);
      drip.x = h.fx + (h.tx - h.fx) * h.p;
      drip.y = h.fy + (h.ty - h.fy) * h.p;
      jump = Math.sin(h.p * Math.PI) * 46 * L.u;
      if (h.p >= 1) drip.hop = null;
    }
    const doing = here && arrived && act && !env.doing ? act.id : null;

    // ---- draw Drip (the same Drip as the cooler's, without his tank) ----
    const S = L.scale;
    const px = Math.ceil(640 * S * dpr);
    if (box.width !== px) box.width = box.height = px;
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.clearRect(0, 0, px, px);
    bg.setTransform(S * dpr, 0, 0, S * dpr, 0, 0);
    const petEnv = {
      ...env,
      bare: true,
      hud: false,
      stay: true,
      indoors: !!world.indoors,
      forceMood: doing === 'nap' ? 'sleep' : null,
      away: here ? null : { gone: true, silent: true },
      speechOut: speech,
      companion: env.companion,
    };
    if (brain.say && brain.say.where !== 'cooler' && brain.say.id !== drip.said) {
      drip.said = brain.say.id;
      if (here) pet.say(brain.say.text, 5);
    }
    pet.render(bg, petEnv);
    const bx = drip.x - 320 * S;
    const by = drip.y - jump - 574 * S;
    // props in front of / beside him
    g.drawImage(box, bx, by, 640 * S, 640 * S);
    if (doing === 'garden') {
      g.save();
      g.translate(drip.x - drip.facing * 70 * L.u, drip.y - 80 * L.u);
      g.scale(-drip.facing, 1);
      wateringCan(g, 0, 0, 1.1 * L.u, 0.45 + Math.sin(t * 2) * 0.12, t);
      g.restore();
    }
    if (doing === 'read') book(g, drip.x, drip.y - 70 * L.u, 0.9 * L.u, t);
    lastHit = here ? { x: drip.x, y: drip.y - 110 * L.u, r: 120 * L.u } : null;

    world.front(g, env, L);

    // ---- notice board ----
    const ds = env.dayStatus;
    const u = settings.units;
    const info = {
      heart: TIER_COLOR[care.tier] || '#4fe0a6',
      weatherNow: weather.data ? `${settings.weather.place ? `${settings.weather.place.split(',')[0]}: ` : ''}${nowLine(weather.data, u)}` : '',
      weatherNext: weather.data ? outlookLine(weather.data, date, settings) : '',
      today: ds.state === 'during' ? `${ds.current.label}: ${fmtDuration(ds.left)} left` : ds.state === 'after' ? 'Done for today' : ds.state === 'before' ? `Starts at ${fmtMins(ds.dayStart, settings.clock24)}` : 'Day off',
      next: env.companion.next ? `${fmtMins(minsOf(env.companion.next.at), settings.clock24)}  ${env.companion.next.line.split(/[.!]/)[0]}` : '',
    };
    noticeBoard(g, L.board.x, L.board.y, L.board.w, env, info, world.boardStyle);

    // ---- speech, at a readable size ----
    const headY = by + speech.headY * S;
    speechBubble(g, speech.text, drip.x, headY, speech.alpha, L.u * 1.1, W);
    if (here && care.water && !speech.alpha) speechBubble(g, 'Water time! Click me when you’ve had a sip', drip.x, headY, 1, L.u * 1.1, W);
  }

  function minsOf(ms) {
    const d = new Date(ms);
    return d.getHours() * 60 + d.getMinutes();
  }

  // Clicks reach the wallpaper only where Windows passes them on; the tray and the
  // hotkey always work. Clicking Drip logs a glass of water when one's due.
  canvas.addEventListener('click', (e) => {
    if (!lastHit) return;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (Math.hypot(x - lastHit.x, y - lastHit.y) > lastHit.r) return;
    brain.command(brain.lastCare && brain.lastCare.water ? 'water' : 'poke');
  });

  let lastFrame = 0;
  const fps = () => clamp(Number(getSettings().pet.deskFps) || 30, 10, 60);
  let acc = 0;
  let prev = performance.now();
  function raf(now) {
    acc += now - prev;
    prev = now;
    if (acc >= 1000 / fps() - 2) {
      acc = 0;
      frame(now);
      lastFrame = performance.now();
    }
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);
  // Keep living if the window is hidden and animation frames stop (the brain must run).
  setInterval(() => {
    if (performance.now() - lastFrame > 900) {
      frame(performance.now());
      lastFrame = performance.now();
    }
  }, 500);

  return { brain };
}
