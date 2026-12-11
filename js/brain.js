// Drip's brain, run by the desktop page inside the Drip app. It decides where Drip is
// (the cooler or his desktop home), what he's up to there, and keeps score (care.js).
// Every half second it tells the hub, so the cooler shows the same Drip.
//
// Life rules:
// - No cooler (CAM isn't showing the page): he lives on the desktop.
// - With a cooler, he keeps you company on it while you work, game or present, and goes
//   home to the desktop when you step away (3+ min), when you show the desktop, and on
//   little errands every 25–45 minutes. When you're back he comes to say hi.
// - "Home" set to the desktop in settings flips it: he stays home unless you're busy in
//   something full-screen, then he watches from the cooler.
// - The tray (or a click on him) can call him over or send him back.

import { createCare } from './care.js';
import { createCompanion } from './companion.js';
import { fmtDuration, tempStr } from './util.js';
import { createMind, localStore } from './mind/index.js';
import { QUIET_KINDS } from './mind/activity.js';
import { describe, weather } from './weather.js';
import { weatherTells } from './weatherwise.js';
import { nowLine } from './companion.js';
import { servedByApp } from './hub.js';

export const ARRIVE_MS = 1900; // the trip: 1.6 s down the hatch, a moment in the pipes, then up
const ERRAND_MIN = 25;
const ERRAND_MAX = 45;
const COOLER_TIMEOUT = 10000;
const HOME_KEY = 'drip:home';

/** What he does at home, by world. `spot` is where in the room it happens. */
export const ACTIVITIES = {
  aquarium: [
    { id: 'garden', spot: 'garden', text: 'Watering the garden', errand: true },
    { id: 'read', spot: 'rock', text: 'Reading on his rock' },
    { id: 'nap', spot: 'bed', text: 'Napping in his shell', sleep: true },
    { id: 'fish', spot: 'middle', text: 'Playing with the fish' },
    { id: 'board', spot: 'board', text: 'Checking the notice board' },
  ],
  room: [
    { id: 'garden', spot: 'plant', text: 'Watering his plant', errand: true },
    { id: 'read', spot: 'desk', text: 'Reading at his desk' },
    { id: 'nap', spot: 'bed', text: 'Napping', sleep: true },
    { id: 'window', spot: 'window', text: 'Watching the weather' },
    { id: 'dance', spot: 'rug', text: 'Dancing on the rug' },
  ],
};

const rand = (a, b) => a + Math.random() * (b - a);

export function createBrain(hub, { getSettings, applySettings } = {}) {
  const care = createCare({ persist: true, confirm: true, key: 'drip:brain' });
  // Drip's mind: what you're doing, what he remembers, how he helps. Kept in this
  // page's storage and, in the app, mirrored to a file you can open or delete.
  const mind = createMind({ store: memoryStore(), getHelpSettings: () => (getSettings ? { ...getSettings().help, goal: getSettings().pet.waterGoal || 8 } : {}), getSettings });
  loadMemoryFile(mind);
  let mindClock = 1;
  let media = null;
  let lvl = 0;
  let lvlAt = 0;
  const companion = createCompanion();
  let home = { garden: 0.35, watered: '' };
  try {
    home = { ...home, ...JSON.parse(localStorage.getItem(HOME_KEY) || '{}') };
  } catch {
    /* ignore */
  }
  const saveHome = () => {
    try {
      localStorage.setItem(HOME_KEY, JSON.stringify(home));
    } catch {
      /* ignore */
    }
  };

  let sys = null; // from the app
  let sysAt = 0;
  let mon = null; // from the cooler
  let monAt = 0;
  let where = 'desk';
  let trip = null; // { from, to, at }
  let lastTrip = 0;
  let summon = null; // { to, until }
  let errand = null; // { until }
  let errandAt = Date.now() + rand(ERRAND_MIN, ERRAND_MAX) * 60e3;
  let activity = null; // { id, until }
  let awaySince = 0;
  let wasAway = false;
  let say = null; // { id, text, where }
  let tells = [];
  let weatherNews = null; // { tell, at }: the peek panel pops up for a moment
  let peekReq = 0; // bumped by the tray's "Peek at the weather"
  let told = {};
  try {
    told = JSON.parse(localStorage.getItem('drip:told') || '{}') || {};
  } catch {
    told = {};
  }
  let sayN = 0;
  let sendClock = 0;
  let lastCare = null;
  let drankFlash = 0;

  const speak = (text, at = where) => {
    say = { id: ++sayN, text, where: at };
  };

  hub.on('sys', (m) => {
    sys = m;
    sysAt = Date.now();
  });
  hub.on('media', (m) => {
    media = m;
    mind.media(m);
  });
  hub.on('lvl', (m) => {
    lvl = m.v || 0;
    lvlAt = Date.now();
    mind.lvl(lvl, lvlAt);
  });
  hub.on('mon', (m) => {
    mon = m.sys || null;
    monAt = Date.now();
  });
  hub.on('do', (m) => brain.command(m.what));
  // the "What Drip remembers" page: show it everything, and do what you ask
  hub.on('mind', (m) => {
    const mem = mind.memory;
    if (m.op === 'label' && m.exe) mem.setLabel(m.exe, m.kind || null);
    else if (m.op === 'forget' && m.exe) mem.forgetApp(m.exe);
    else if (m.op === 'unforget' && m.exe) {
      mem.data.forgotten = mem.data.forgotten.filter((x) => x !== m.exe);
      mem.flush();
    } else if (m.op === 'erase') mem.erase();
    hub.send({ t: 'mindData', data: mem.export(), at: Date.now() });
  });
  hub.on('settings', (m) => {
    if (m.settings && applySettings) applySettings(m.settings);
  });
  hub.on('open', () => hub.send({ t: 'settings', settings: getSettings() }));

  function pickActivity(world, prefer) {
    const list = ACTIVITIES[world] || ACTIVITIES.aquarium;
    const choice = (prefer && list.find((a) => a.id === prefer)) || list[Math.floor(Math.random() * list.length)];
    return { ...choice, until: Date.now() + rand(50, 110) * 1000 };
  }

  function go(to, reason) {
    if (to === where) return;
    trip = { from: where, to, at: Date.now(), reason };
    where = to;
    lastTrip = Date.now();
  }

  const brain = {
    get where() {
      return where;
    },
    get trip() {
      return trip;
    },
    get activity() {
      return activity;
    },
    get home() {
      return home;
    },
    /** Live stats from the cooler (CAM), if it's on. */
    get mon() {
      return Date.now() - monAt < COOLER_TIMEOUT ? mon : null;
    },
    /** Send the current settings to the cooler and the settings page. */
    shareSettings() {
      hub.send({ t: 'settings', settings: getSettings() });
    },
    get coolerOn() {
      return Date.now() - monAt < COOLER_TIMEOUT;
    },
    get sys() {
      return Date.now() - sysAt < 10000 ? sys : null;
    },
    /** What the weather means today, loudest first (weatherwise.js). */
    get tells() {
      return tells;
    },
    get weatherNews() {
      return weatherNews;
    },
    /** Counts requests to toggle the weather peek (tray, hotkey). */
    get peekReq() {
      return peekReq;
    },
    get say() {
      return say;
    },
    get lastCare() {
      return lastCare;
    },
    get drankFlash() {
      return drankFlash;
    },
    mind,
    /**
     * What Drip does alongside you on a surface ('desk' or 'cooler'), for the pet's env:
     * the prop and pose, plus how busy your hands are and the music's level right now.
     */
    doingOn(surface) {
      const st = mind.state;
      if (!st || !st.doing || where !== surface) return null;
      if (surface === 'desk' && (errand || st.kind === 'away' || st.kind === 'idle')) return null;
      return { ...st.doing, touch: st.touch, bop: st.music ? (Date.now() - lvlAt < 500 ? lvl : 0) : undefined };
    },
    command(what) {
      if (what === 'water') {
        mind.drank(Date.now());
        if (lastCare) lastCare.drank();
        drankFlash = 1;
        speak(lastCare && lastCare.glasses + 1 >= lastCare.goal ? 'Cheers! That’s your goal for today!' : 'Cheers! *gulp*');
      } else if (what === 'call') {
        summon = { to: 'desk', until: Date.now() + 15 * 60e3 };
      } else if (what === 'home') {
        summon = { to: 'cooler', until: Date.now() + 15 * 60e3 };
      } else if (what === 'snooze' || what === 'dismiss' || what === 'done') {
        // your answer to an ask (water, a break, bedtime)
        mind.answer({ snooze: 'snoozed', dismiss: 'ignored', done: 'done' }[what], Date.now());
      } else if (what === 'weather') {
        peekReq++;
      } else if (what === 'poke') {
        speak(['Hehe! That tickles', 'Blub!', 'Hi there!', 'Need anything?'][Math.floor(Math.random() * 4)]);
      }
    },

    /** Call once a frame with the desktop's env. Returns this frame's care and nudge. */
    step(env) {
      const { settings, now, dt } = env;
      const pet = settings.pet;
      const s = brain.sys;
      const nowMs = Date.now();
      const idle = s ? s.idle || 0 : 0;
      const away = s ? idle >= 180 || s.state === 'away' : false;
      mindClock += dt;
      let thought = false;
      if (mindClock >= 1) {
        mindClock = 0;
        thought = true;
        if (s) mind.sys(s);
        mind.step(nowMs, weatherNow(settings));
      }
      const doingKind = mind.state ? mind.state.kind : null;
      // in a call, a game or a film he keeps you company quietly on the cooler
      const busy = (s ? s.state === 'busy' || s.state === 'fullscreen' || s.state === 'presenting' : false) || QUIET_KINDS.has(doingKind);
      // the weather's loudest news: he tells you once (again after 4 hours if it still holds)
      if (thought) {
        tells = weatherTells(weather.data, nowMs, settings);
        const top = tells[0];
        if (top && top.level >= 2 && !busy && !away && !(mind.state && mind.state.flow)) {
          const key = `${top.id}:${top.short}`;
          if (!told[key] || nowMs - told[key] > 4 * 3600e3) {
            told[key] = nowMs;
            for (const k of Object.keys(told)) if (nowMs - told[k] > 24 * 3600e3) delete told[k];
            try {
              localStorage.setItem('drip:told', JSON.stringify(told));
            } catch {
              /* ignore */
            }
            speak(top.line);
            weatherNews = { tell: top, at: nowMs };
          }
        }
      }
      env.app = { away, idle, busy };
      env.companion = companion.step(env);
      const c = care.step(env);
      lastCare = c;
      drankFlash = Math.max(0, drankFlash - dt / 2);

      // ---- where should he be? ----
      if (summon && nowMs > summon.until) summon = null;
      if (errand && nowMs > errand.until) errand = null;
      if (!errand && nowMs >= errandAt && !busy && !away) {
        errand = { until: nowMs + rand(90, 150) * 1000 };
        errandAt = nowMs + rand(ERRAND_MIN, ERRAND_MAX) * 60e3;
        activity = pickActivity(pet.world, Math.random() < 0.6 ? 'garden' : null);
      }
      let want;
      if (!brain.coolerOn) want = 'desk';
      else if (summon) want = summon.to;
      // you're looking at the desktop: he stays (or comes) to keep you company there
      else if (s && s.desktop) want = 'desk';
      else if (pet.home === 'desk') want = busy ? 'cooler' : 'desk';
      else if (busy) want = 'cooler';
      else if (away || (s && s.desktop) || errand) want = 'desk';
      else want = 'cooler';
      // Don't ping-pong: at least 8 s between trips (except when you call him).
      if (want !== where && (nowMs - lastTrip > 8000 || summon)) go(want);

      // Welcome back after a proper break.
      if (away && !wasAway) awaySince = nowMs - idle * 1000;
      if (!away && wasAway) {
        const mins = (nowMs - awaySince) / 60000;
        if (mins >= 3) speak(`Welcome back! ${fmtDuration(mins)} break`, 'cooler');
      }
      wasAway = away;

      // ---- what's he doing at home? ----
      if (where === 'desk') {
        if (!activity || nowMs > activity.until) activity = pickActivity(pet.world);
        if (away && idle > 15 * 60) activity = { ...pickActivity(pet.world, 'nap'), until: nowMs + 60e3 };
        if (activity.id === 'garden') {
          const today = now.toDateString();
          if (home.watered !== today) {
            home.watered = today;
            home.garden = Math.min(1, home.garden + 0.08);
            saveHome();
          }
        }
      }

      // ---- tell everyone ----
      sendClock += dt;
      if (sendClock >= 0.5) {
        sendClock = 0;
        hub.send({
          t: 'world',
          where,
          cooler: brain.coolerOn,
          trip,
          activity: activity && where === 'desk' ? { id: activity.id, text: activity.text } : null,
          away,
          care: {
            mood: c.mood,
            tier: c.tier,
            since: c.since,
            streak: c.streak,
            best: c.best,
            outfit: c.outfit,
            water: c.water,
            glasses: c.glasses,
            goal: c.goal,
          },
          moment: env.companion.moment,
          say,
          // the mind: what you're up to (never titles), his ask, and a moment to act out
          doing: mind.state && mind.state.doing ? { ...mind.state.doing, touch: mind.state.touch, music: mind.state.music } : null,
          ask: mind.ask ? { id: mind.ask.id, type: mind.ask.type, text: mind.ask.text, soft: !!mind.ask.soft } : null,
          mmoment: mind.moment ? { id: mind.moment.id, at: mind.moment.at, line: mind.moment.line, mood: mind.moment.mood, recap: mind.moment.recap || null } : null,
          note: mind.note ? mind.note.text : null,
          at: nowMs,
        });
      }
      env.doing = brain.doingOn('desk');
      env.ask = mind.ask;
      env.mindMoment = mind.moment;
      env.mindChatter = mind.chatter(nowMs);
      return { care: c, say };
    },
  };
  return brain;
}

/** What the mind needs to know about the weather: the temperature, a line, and what to bring. */
function weatherNow(settings) {
  const w = weather.data;
  if (!w) return null;
  const d = describe(w.code);
  const u = settings.units;
  let note = null;
  const top = weatherTells(w, Date.now(), settings)[0];
  if (top && top.level >= 1) note = top.line;
  else if (w.temp <= -15) note = `Bundle up: ${tempStr(w.temp, u)} out there`;
  else if (d.kind === 'snow') note = `Snowing out! ${tempStr(w.temp, u)}. Boots and a hat`;
  else if (d.kind === 'rain' || d.kind === 'storm') note = 'Take an umbrella, it’s wet out';
  else if (w.temp >= 28) note = `Hot one: ${tempStr(w.temp, u)}. Take water`;
  return { temp: w.temp, code: w.code, line: nowLine(w, u), note };
}

/** Memory lives in this page's storage, mirrored to the app's file so it survives a reinstall. */
function memoryStore() {
  const local = localStore('drip:memory');
  let pending = null;
  return {
    load: local.load,
    save(data) {
      data.saved = Date.now();
      local.save(data);
      if (!servedByApp()) return;
      clearTimeout(pending);
      pending = setTimeout(() => {
        fetch('/memory', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).catch(() => {});
      }, 2000);
    },
  };
}

/** On start, pick up the file if it's newer than this page's copy (say, after clearing the cache). */
function loadMemoryFile(mind) {
  if (!servedByApp()) return;
  fetch('/memory')
    .then((r) => (r.ok ? r.json() : null))
    .then((file) => {
      if (file && file.v === 1 && (file.saved || 0) > (mind.memory.data.saved || 0)) mind.memory.replace(file);
    })
    .catch(() => {});
}

/** How a surface sees Drip in a world snapshot: here, gone, or still in the pipes. */
export function presence(world, surface, nowMs = Date.now()) {
  if (!world) return { here: true };
  const arriving = world.trip && world.trip.to === surface && nowMs < world.trip.at + ARRIVE_MS;
  return { here: world.where === surface && !arriving };
}
