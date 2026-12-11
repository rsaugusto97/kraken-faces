// Drives a 640×640 canvas: picks the face (or rotates through several), cross-fades
// between them, and feeds every face the same environment each frame.

import createLava from './faces/lava.js';
import createPorthole from './faces/porthole.js';
import createDay from './faces/day.js';
import createPet from './faces/pet.js';
import { sys, stepMonitor } from './monitor.js';
import { tickWeather } from './weather.js';
import { dayStatus } from './schedule.js';
import { createCare } from './care.js';
import { createCompanion } from './companion.js';
import { createCoolerLink } from './link.js';
import { reminder } from './ui.js';

const FACTORIES = { lava: createLava, porthole: createPorthole, day: createDay, pet: createPet };

export function createEngine(canvas, opts) {
  const { getSettings, kraken = false, timeOffset = () => 0, hub = null, applySettings } = opts;
  const g = canvas.getContext('2d', { alpha: false });
  const faces = {};
  const face = (id) => faces[id] || (faces[id] = FACTORIES[id]());
  // Drip's wellbeing, streaks and reminders. Only the cooler keeps score.
  const care = createCare({ persist: kraken });
  // Nudges: focus, breaks, meetings, weather heads-ups.
  const companion = createCompanion();
  // The Drip app, if it's running: one Drip shared with the desktop.
  const link = hub ? createCoolerLink(hub, { getSettings, applySettings }) : null;

  let current = null;
  let previous = null;
  let fade = 1;
  let rotateClock = 0;
  let t = 0;
  let last = performance.now();
  let lastFrame = 0;
  // Transition buffer so the outgoing face can be faded over the incoming one.
  const buf = document.createElement('canvas');
  buf.width = buf.height = 640;
  const bg = buf.getContext('2d', { alpha: false });

  function wantedFace(s) {
    if (s.rotate) {
      const list = s.rotateFaces.filter((f) => FACTORIES[f]);
      if (list.length) {
        const idx = Math.floor(rotateClock / Math.max(5, s.rotateSeconds)) % list.length;
        return list[idx];
      }
    }
    return FACTORIES[s.face] ? s.face : 'lava';
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    t += dt;
    rotateClock += dt;
    const settings = getSettings();
    stepMonitor(dt);
    tickWeather(settings);

    const want = wantedFace(settings);
    if (want !== current) {
      previous = current;
      current = want;
      fade = previous ? 0 : 1;
    }
    const date = new Date(Date.now() + timeOffset());
    const env = {
      settings, sys, dt, t, now: date, kraken,
      waitingForCam: kraken && !sys.live,
      dayStatus: dayStatus(settings.day, date),
    };
    env.companion = companion.step(env);
    env.care = care.step(env);
    if (link) {
      link.apply(env);
      if (env.sayNow) face('pet').say(env.sayNow, 6);
    }
    const moment = env.companion.moment;

    // Scale 640-unit drawing to the real canvas size, plus the user's "screen fit" zoom.
    const zoom = Math.min(1.2, Math.max(0.8, settings.zoom || 1));
    const scale = (canvas.width / 640) * zoom;
    const off = (canvas.width - 640 * scale) / 2;
    if (zoom < 1) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#000';
      g.fillRect(0, 0, canvas.width, canvas.height);
    }
    g.setTransform(scale, 0, 0, scale, off, off);
    face(current).render(g, env);

    if (fade < 1 && previous) {
      fade = Math.min(1, fade + dt / 0.8);
      bg.setTransform(1, 0, 0, 1, 0, 0);
      face(previous).render(bg, env);
      g.save();
      g.globalAlpha = 1 - fade;
      g.drawImage(buf, 0, 0, 640, 640);
      g.restore();
    }
    // Drip's nudges pop up on whichever face is showing.
    if (current !== 'pet') {
      if (env.care.water) reminder(g, 'Water time! Have a sip', t);
      else if (moment) reminder(g, moment.line, t);
    }
    lastFrame = performance.now();
  }

  // requestAnimationFrame, capped to the display's target FPS, with a timer fallback
  // in case the embedding browser throttles animation frames.
  const fps = () => Math.min(60, Math.max(10, (window.nzxt && window.nzxt.v1 && window.nzxt.v1.targetFps) || 30));
  let acc = 0;
  let prevRaf = performance.now();
  function raf(now) {
    acc += now - prevRaf;
    prevRaf = now;
    if (acc >= 1000 / fps() - 2) {
      acc = 0;
      frame(now);
    }
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);
  setInterval(() => {
    if (performance.now() - lastFrame > 500) frame(performance.now());
  }, 250);

  return {
    resetRotation() {
      rotateClock = 0;
    },
  };
}
