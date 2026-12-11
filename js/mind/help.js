// How Drip helps: water, breaks, resting your eyes, winding down at night and a heads-up
// as you head out. The point is to help without nagging, so:
//
// - He waits for a natural pause: you switched tasks, finished a stretch of work, came
//   back to the keyboard, or a game ended. Only when something is well overdue does he
//   ask in the middle of things, and never in a call, a game, a film or a presentation.
// - At most one ask at a time, ten minutes apart, three an hour.
// - He learns: hours where you always wave him off get skipped, a lot of snoozing spaces
//   his asks out, and water follows your own rhythm once he's seen it.
// - You can answer (done), snooze (20 min) or wave it off. Stepping away answers a
//   break by itself, and a resting-eyes ask finishes on its own.

import { QUIET_KINDS, LABELS } from './activity.js';
import { clockOf, dayMins } from './memory.js';

export const HELP_DEFAULTS = {
  water: true,
  breaks: true,
  eyes: false, // the 20-20-20 rule: every 20 min look 20 ft away for 20 s
  windDown: true,
  leaving: true,
  goal: 8, // glasses
  breakAfter: 90, // minutes of focus
  quietFrom: '', // "HH:MM": no asks at all in this window (besides wind-down)
  quietTo: '',
};

const MIN = 60e3;
const pick = (xs, last) => {
  const opts = xs.length > 1 ? xs.filter((x) => x !== last) : xs;
  return opts[Math.floor(Math.random() * opts.length)];
};
const hm = (x) => {
  const mins = Math.round(x);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m} min`;
};
const parseHM = (s) => {
  const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};
const inWindow = (x, a, b) => a != null && b != null && a !== b && (a < b ? x >= a && x < b : x >= a || x < b);

const LINES = {
  water: {
    pause: ['Sip break? I brought you water', 'Good moment for some water!', 'Quick glass of water? *slosh*', 'Refill time! You and me both'],
    overdue: ['It’s been a while since your last glass…', 'Psst. Water. You’ve earned it', 'Your glass misses you'],
    hot: ['Warm one today. Extra water?', 'Hot out! Keep that glass full'],
    first: ['Morning glass of water to start?'],
  },
  break: {
    first: (k, m) => [`${hm(m)} of ${k}. Stretch with me?`, `${hm(m)} straight! Time to get up for a bit?`, `That’s ${hm(m)} of ${k}. Walk around for a minute?`],
    again: (k, m) => [`Still at it: ${hm(m)} now. A real break?`, `${hm(m)}… even I need a stretch`, `Your back called. It says ${hm(m)} is plenty`],
  },
  eyes: ['Eyes off the screen: look far away for 20 seconds', 'Look out the window with me? 20 seconds', 'Blink break! Find something far away'],
  windDown: {
    soon: (b) => [`Nearly ${b}, your usual bedtime. Start wrapping up?`, `It’s getting close to ${b}. Wind down soon?`],
    late: ['Past your bedtime… I’m yawning already', 'It’s late! Save your work and sleep?', 'Tomorrow-you says thanks for going to bed'],
  },
};

export function createHelp({ memory, getSettings = () => ({}) }) {
  let current = null; // the ask on screen: { id, type, text, at, where, ... }
  let n = 0;
  let lastAt = 0; // when the last ask went up
  let recent = []; // times of asks this hour
  const snoozed = {}; // type -> until (ms)
  const ignoredRun = {}; // type -> asks waved off in a row
  const lastLine = {};
  let lastGlassAt = null; // ms
  let breakAsked = { at: 0, count: 0 };
  let eyesAt = 0;
  let windDownDone = { soon: '', late: '' };
  let awayStart = 0;
  let pause = null; // { at, why } a natural pause just happened
  let leftNote = null;

  const s = () => ({ ...HELP_DEFAULTS, ...(getSettings() || {}) });

  function line(type, sub, ...args) {
    let xs = LINES[type];
    if (sub) xs = xs[sub];
    if (typeof xs === 'function') xs = xs(...args);
    const key = type + (sub || '');
    const l = pick(xs, lastLine[key]);
    lastLine[key] = l;
    return l;
  }

  function raise(type, text, nowMs, extra = {}) {
    current = { id: ++n, type, text, at: nowMs, ...extra };
    lastAt = nowMs;
    recent.push(nowMs);
    memory.nudge(type, 'shown', new Date(nowMs));
    return current;
  }

  function close(how, nowMs) {
    if (!current) return null;
    const c = current;
    memory.nudge(c.type, how, new Date(nowMs));
    if (how === 'snoozed') snoozed[c.type] = nowMs + 20 * MIN;
    // waved off again and again: back off further each time (30, 60, 90 min), reset when one lands
    ignoredRun[c.type] = how === 'ignored' ? (ignoredRun[c.type] || 0) + 1 : 0;
    if (how === 'ignored') snoozed[c.type] = nowMs + 30 * Math.min(3, ignoredRun[c.type]) * MIN;
    current = null;
    return { ...c, how };
  }

  /** Water interval in minutes: your own rhythm, spread over what's left of your day, nudged by snoozes and heat. */
  function waterEvery(nowMs, glasses, routine, weather) {
    const st = s();
    const now = new Date(nowMs);
    const left = Math.max(1, st.goal - glasses);
    const end = routine.end != null ? routine.end : dayMins(new Date(new Date(nowMs).setHours(22, 0, 0, 0)));
    const minsLeft = Math.max(60, end - dayMins(now));
    let every = minsLeft / left;
    if (routine.waterGap) every = (every + routine.waterGap) / 2;
    const stats = memory.helpStats('water', now.getHours());
    every *= 1 + Math.min(0.5, stats.snooze * 0.6);
    if (weather && weather.temp >= 26) every *= 0.8;
    return Math.max(35, Math.min(120, every));
  }

  const help = {
    get current() {
      return current;
    },
    get lastGlassAt() {
      return lastGlassAt;
    },

    /** You answered: 'done', 'snoozed' or 'ignored'. */
    answer(how, nowMs) {
      return close(how, nowMs);
    },

    /** You had a glass (from the tray, the hotkey or clicking him). Answers a water ask. */
    drank(nowMs) {
      lastGlassAt = nowMs;
      if (current && current.type === 'water') close('done', nowMs);
    },

    /**
     * Call every second or so. `x` = { nowMs, kind, changed, from, focusMins, inFlow, sys, weather, glasses, endedFocus }.
     * Returns { ask (new ask or null), closed (an ask that just finished, or null), note (a one-off heads-up) }.
     */
    step(x) {
      const st = s();
      const { nowMs, kind } = x;
      const now = new Date(nowMs);
      const clock = now.getHours() * 60 + now.getMinutes();
      const routine = memory.routine(now);
      let closed = null;
      let note = null;
      recent = recent.filter((t) => nowMs - t < 60 * MIN);

      // ---- pauses and breaks ----
      if (x.changed) {
        if (kind === 'away') awayStart = nowMs;
        const wasBusy = QUIET_KINDS.has(x.from);
        if (x.from === 'away' || x.from === 'idle') pause = { at: nowMs, why: 'back' };
        else if (x.from === 'game' && kind !== 'game') pause = { at: nowMs, why: 'game-over' };
        else if (x.from === 'call') pause = { at: nowMs, why: 'call-over' };
        else if (!wasBusy && kind !== 'away' && kind !== 'idle') pause = { at: nowMs, why: 'switch' };
      }
      if (x.endedFocus) pause = { at: nowMs, why: 'focus-done' };
      if (pause && nowMs - pause.at > 3 * MIN) pause = null;

      // the ask on screen: answered by what you do, or it times out
      if (current) {
        const age = nowMs - current.at;
        if (current.type === 'break' && kind === 'away') closed = close('done', nowMs);
        else if (current.type === 'eyes' && age > 25e3) closed = close('done', nowMs);
        else if (current.type === 'windDown' && kind === 'away') closed = close('done', nowMs);
        else if (QUIET_KINDS.has(kind) && current.type !== 'windDown') {
          // you got pulled into a call or a game: put it away and bring it back later
          current = null;
        } else if (age > 3 * MIN) closed = close('ignored', nowMs);
      }

      // heads-up as you head out (locking the PC): what it's like outside
      // Only when you're likely heading out, not just to the kitchen: around your usual lunch,
      // late afternoon (or after your usual day), or the first time you lock up in the morning.
      const lunch = routine.lunch ? clockOf(routine.lunch.at) : 12 * 60 + 15;
      const outing = Math.abs(clock - lunch) <= 45 || (clock >= 16 * 60 && clock < 21 * 60) || (clock < 10 * 60 && !leftNote);
      if (st.leaving && outing && x.changed && kind === 'away' && x.sys && x.sys.state === 'away' && x.weather && x.weather.note) {
        if ((!leftNote || nowMs - leftNote > 3 * 60 * MIN) && clock >= 6 * 60 && clock < 21 * 60) {
          leftNote = nowMs;
          note = { type: 'leaving', text: x.weather.note };
        }
      }

      if (current || kind === 'away' || kind === 'idle') return { ask: null, closed, note };
      const quiet = QUIET_KINDS.has(kind) || (x.sys && (x.sys.state === 'presenting' || x.sys.state === 'fullscreen'));
      const muted = inWindow(clock, parseHM(st.quietFrom), parseHM(st.quietTo));
      const spaced = nowMs - lastAt >= 10 * MIN && recent.length < 3 && !(x.momentAt && nowMs - x.momentAt < 60e3);
      const ok = (type) => !(snoozed[type] > nowMs);
      const atPause = !!pause;
      // an hour where you nearly always wave this one off: only ask if it's well overdue
      const shy = (type) => {
        const h = memory.helpStats(type, now.getHours());
        return h.n >= 4 && h.accept < 0.2;
      };

      // ---- wind down: your usual bedtime (learned), or the one in settings ----
      const learned = memory.bedtime(now);
      const set = parseHM(getSettings()?.sleepFrom);
      const bed = learned != null ? learned : set;
      if (st.windDown && bed != null && kind !== 'call' && (atPause || !quiet)) {
        const today = now.toDateString();
        const rel = ((clock - bed + 1440 + 720) % 1440) - 720; // minutes past bedtime, -720..720
        const say = (Math.round(bed / 15) * 15) % 1440; // "11:30", not "11:28"
        const fmt = `${((Math.floor(say / 60) + 11) % 12) + 1}:${String(say % 60).padStart(2, '0')} ${say >= 720 ? 'PM' : 'AM'}`;
        if (rel >= -30 && rel < 0 && windDownDone.soon !== today && nowMs - lastAt >= 5 * MIN) {
          windDownDone.soon = today;
          return { ask: raise('windDown', line('windDown', 'soon', fmt), nowMs, { soft: true }), closed, note };
        }
        if (rel >= 45 && rel < 240 && windDownDone.late !== today && nowMs - lastAt >= 5 * MIN) {
          windDownDone.late = today;
          return { ask: raise('windDown', line('windDown', 'late'), nowMs, { soft: true }), closed, note };
        }
      }
      if (quiet || muted || !spaced) return { ask: null, closed, note };

      // ---- breaks: after ~90 min of focus with no real break ----
      if (st.breaks && ok('break')) {
        const after = st.breakAfter * (1 + Math.min(0.3, memory.helpStats('break', now.getHours()).snooze * 0.4));
        // stepping away ends a focus stretch, so this counts from the last real break
        const focusMins = x.focusMins;
        if (focusMins < 1) breakAsked = { at: 0, count: 0 };
        const due = focusMins >= after + breakAsked.count * 25;
        // in flow, hold off up to 20 more minutes for a pause
        const wait = x.inFlow && !atPause && focusMins < after + 20 + breakAsked.count * 25;
        if (due && !wait && !(shy('break') && focusMins < after + 30)) {
          const k = (LABELS[x.focusKind] || 'work').toLowerCase();
          const ask = raise('break', line('break', breakAsked.count ? 'again' : 'first', k, focusMins), nowMs, { mins: focusMins });
          breakAsked.count++;
          breakAsked.at = nowMs;
          return { ask, closed, note };
        }
      }

      // ---- water: at a pause, or when well overdue ----
      if (st.water && ok('water') && x.glasses < st.goal + 2) {
        const every = waterEvery(nowMs, x.glasses, routine, x.weather);
        const since = lastGlassAt ? (nowMs - lastGlassAt) / MIN : null;
        const first = (since == null || since > 10 * 60) && x.dayActiveMins >= 20;
        const due = first || (since != null && since >= every);
        const overdue = since != null && since >= every + 45;
        // an hour where you nearly always wave water off: wait for a later, better hour
        const holdOff = shy('water') && !(since != null && since >= every * 2);
        if (due && !holdOff && (atPause || overdue)) {
          const sub = first ? 'first' : overdue && !atPause ? 'overdue' : x.weather && x.weather.temp >= 26 ? 'hot' : 'pause';
          return { ask: raise('water', line('water', sub), nowMs, { every: Math.round(every) }), closed, note };
        }
      }

      // ---- eyes: 20-20-20, only if you turned it on ----
      if (st.eyes && ok('eyes') && x.focusMins >= 20 && nowMs - eyesAt >= 20 * MIN) {
        eyesAt = nowMs;
        return { ask: raise('eyes', line('eyes'), nowMs, { soft: true, secs: 20 }), closed, note };
      }

      return { ask: null, closed, note };
    },
  };
  return help;
}
