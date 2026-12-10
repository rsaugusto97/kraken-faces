// The cooler's side of the Drip app: forwards CAM's PC stats to the brain, and shows the
// Drip the brain describes (here or away on the desktop, his care and what he says).
// Without the app nothing changes: the cooler runs Drip on its own, as before.

import { OUTFITS } from './care.js';
import { ARRIVE_MS, presence } from './brain.js';

const KEYS = ['cpuTemp', 'cpuLoad', 'gpuTemp', 'gpuLoad', 'liquidTemp', 'ramPct', 'idleSeconds'];

export function createCoolerLink(hub, { getSettings, applySettings } = {}) {
  let world = null;
  let worldAt = 0;
  let monClock = 1;
  let lastSay = 0;
  let lvl = 0;
  let lvlAt = 0;
  hub.on('lvl', (m) => {
    lvl = m.v || 0;
    lvlAt = Date.now();
  });
  hub.on('world', (m) => {
    if (!world && m.say) lastSay = m.say.id; // don't repeat something said before we joined
    world = m;
    worldAt = Date.now();
  });
  hub.on('settings', (m) => {
    if (m.settings && applySettings) applySettings(m.settings);
  });
  hub.on('open', () => getSettings && hub.send({ t: 'settings', settings: getSettings() }));

  return {
    get live() {
      return !!world && Date.now() - worldAt < 5000;
    },
    /** Call after care.step. May set env.away and env.sayNow. */
    apply(env) {
      const { sys, dt } = env;
      monClock += dt;
      if (monClock >= 1 && hub.connected) {
        monClock = 0;
        const out = {};
        for (const k of KEYS) out[k] = sys[k];
        out.live = sys.live;
        hub.send({ t: 'mon', sys: out });
      }
      if (!this.live) return;
      const w = world;
      const c = w.care || {};
      Object.assign(env.care, {
        mood: c.mood ?? env.care.mood,
        tier: c.tier ?? env.care.tier,
        since: c.since ?? env.care.since,
        streak: c.streak ?? env.care.streak,
        best: c.best ?? env.care.best,
        water: !!c.water,
        glasses: c.glasses,
        goal: c.goal,
      });
      if (c.outfit !== undefined) env.care.outfit = c.outfit;
      if (env.care.party && !OUTFITS.some((o) => o.id === c.outfit)) env.care.party = null;
      env.companion = { ...env.companion, moment: w.moment || null };
      const { here } = presence(w, 'cooler');
      // what you're doing, his ask and moments, from the brain's mind
      if (here && w.doing) env.doing = { ...w.doing, bop: w.doing.music ? (Date.now() - lvlAt < 500 ? lvl : 0) : undefined };
      if (here) {
        env.ask = w.ask;
        env.mindMoment = w.mmoment;
      }
      if (!here) {
        const act = w.activity;
        env.away = {
          gone: true,
          note: w.away ? 'Waiting for you at home' : 'Home on your desktop',
          sub: act ? act.text : 'Back soon',
          line: w.moment ? w.moment.line : '',
        };
      }
      // Something to say on the cooler (like "Welcome back!"), once he's here.
      if (w.say && w.say.id !== lastSay) {
        if (w.say.where !== 'cooler') lastSay = w.say.id;
        else if (here && (!w.trip || Date.now() > w.trip.at + ARRIVE_MS + 1600)) {
          lastSay = w.say.id;
          env.sayNow = w.say.text;
        }
      }
    },
  };
}
