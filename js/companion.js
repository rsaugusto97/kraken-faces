// Drip's day as a companion: the nudges he gives (water, focus, breaks, meetings,
// weather heads-ups) and when he gives them.
//
// Everything here comes from the clock, your schedule and the forecast, so the cooler
// on its own and the Drip app's brain come to the same plan.

import { blockKind, dayStatus } from './schedule.js';
import { describe, weather } from './weather.js';
import { fmtDuration, fmtMins, tempStr } from './util.js';

export const VISIT_SECS = 75;

const parseHM = (s) => {
  const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};
const wet = (code) => {
  const k = describe(code).kind;
  return k === 'rain' || k === 'storm' || k === 'snow';
};
const minsOfMs = (ms, midnight) => (ms - midnight) / 60000;

// Lower number wins when two nudges land at the same time.
const PRIORITY = { meeting: 0, break: 1, focus: 2, weather: 3, morning: 4, done: 4, checkin: 5, water: 5 };
// These can wait a minute or two if something more important is on.
const MOVABLE = new Set(['water', 'weather', 'morning', 'done', 'checkin']);

// ---- weather words ----

/** The next change worth mentioning in the coming 12 hours: rain starting or stopping. */
export function nextChange(w, fromMs) {
  if (!w || !w.hours) return null;
  const hours = w.hours.filter((h) => h.t + 3600e3 > fromMs).slice(0, 13);
  if (hours.length < 2) return null;
  const startWet = wet(hours[0].code) || hours[0].pop >= 70;
  for (let i = 1; i < hours.length; i++) {
    const h = hours[i];
    const isWet = wet(h.code) || h.pop >= 70;
    if (isWet !== startWet) {
      const d = describe(h.code);
      const what = isWet ? (d.kind === 'snow' ? 'Snow' : d.kind === 'storm' ? 'Storms' : 'Rain') : 'Dry';
      return { t: h.t, wet: isWet, what, kind: d.kind };
    }
  }
  return null;
}

/** "4° and light rain" */
export function nowLine(w, units) {
  if (!w) return '';
  return `${tempStr(w.temp, units)} and ${describe(w.code).text.toLowerCase()}`;
}

/** Short outlook for the desktop card: "Rain from 3:00 PM", "Dry from 5:00 PM", or the high and low. */
export function outlookLine(w, now, settings) {
  if (!w) return '';
  const { units, clock24 } = settings;
  const ch = nextChange(w, now.getTime());
  if (ch) {
    const at = fmtMins(new Date(ch.t).getHours() * 60, clock24);
    return ch.wet ? `${ch.what} from ${at}` : `Drying up by ${at}`;
  }
  if (w.hi != null) return `High ${tempStr(w.hi, units)}, low ${tempStr(w.lo, units)}`;
  return '';
}

function hourAt(w, ms) {
  if (!w || !w.hours) return null;
  let best = null;
  for (const h of w.hours) if (h.t <= ms) best = h;
  return best;
}

function morningLine(w, settings, dayStartMs) {
  const { units, clock24 } = settings;
  let line = 'Morning! Let’s have a good day';
  if (!w) return line;
  if (w.hi != null) line = `Morning! High of ${tempStr(w.hi, units)} today`;
  const ch = nextChange(w, dayStartMs);
  if (ch && ch.wet && ch.t - dayStartMs < 14 * 3600e3) line += `, ${ch.what.toLowerCase()} from ${fmtMins(new Date(ch.t).getHours() * 60, clock24)}`;
  return line;
}

function eveningLine(w, settings, endMs) {
  const { units } = settings;
  const h = hourAt(w, endMs);
  if (!h) return 'Nearly done for the day. Wrap up and save your work';
  const d = describe(h.code);
  let line = `Wrapping up soon. ${tempStr(h.temp, units)} and ${d.text.toLowerCase()} out there`;
  if (wet(h.code) || h.pop >= 60) line += d.kind === 'snow' ? '. Boots on!' : '. Take an umbrella!';
  else if (h.temp != null && h.temp <= 2) line += '. Wrap up warm!';
  return line;
}

// ---- the plan ----

/** Today's nudges, sorted: [{ id, kind, at, end, line }] with at/end in ms. Water is care.js's job. */
export function planDay(settings, now, w) {
  const pet = settings.pet;
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const at = (mins) => midnight + mins * 60000;
  const raw = [];
  const add = (kind, mins, line, secs = VISIT_SECS) => {
    if (!line || mins < 0 || mins >= 1440) return;
    raw.push({ id: `${kind}@${Math.round(mins)}`, kind, at: at(mins), end: at(mins) + secs * 1000, line });
  };
  const ds = dayStatus(settings.day, now);
  const workday = ds.state === 'before' || ds.state === 'during' || ds.state === 'after';
  const h24 = settings.clock24;

  if (pet.nudges && workday) {
    add('morning', ds.dayStart - 2, morningLine(w, settings, at(ds.dayStart)), 60);
    ds.blocks.forEach((b, i) => {
      const kind = blockKind(b.label);
      const len = b.end - b.start;
      const prev = ds.blocks[i - 1];
      if (kind === 'focus') {
        add('focus', b.start, `${b.label} till ${fmtMins(b.end, h24)}. Pick one thing and go!`);
        if (len >= 75) add('checkin', b.start + Math.round(len / 2), `Halfway through ${b.label}. Still on the thing?`, 45);
      } else if (kind === 'break') {
        add('break', b.start, `${b.label}! Stand up, stretch, look out a window`);
      } else if (kind === 'meal') {
        add('break', b.start, `${b.label} time! Step away from the screen`);
      } else if (kind === 'meeting' && !(prev && blockKind(prev.label) === 'meeting' && prev.end === b.start)) {
        const warn = Math.max(1, ds.warn || 5);
        add('meeting', b.start - warn, `${b.label} in ${fmtDuration(warn)}. Grab some water first?`, Math.min(warn * 60, 120));
      }
    });
    add('done', ds.dayEnd - 10, eveningLine(w, settings, at(ds.dayEnd)), 60);
  }

  // Rain, snow or storms on the way during the hours you're up: a heads-up 30 min before.
  const wake = parseHM(pet.sleepTo) ?? 7 * 60;
  const sleep = parseHM(pet.sleepFrom) ?? 23 * 60;
  const awake = (m) => (wake < sleep ? m >= wake && m < sleep : m >= wake || m < sleep);
  if (pet.nudges && w && w.hours) {
    let wasWet = null;
    let count = 0;
    for (const h of w.hours) {
      const m = minsOfMs(h.t, midnight);
      const isWet = wet(h.code) || h.pop >= 70;
      if (m >= 0 && m < 1440 && wasWet === false && isWet && awake(m) && count < 3) {
        const d = describe(h.code);
        const what = d.kind === 'snow' ? 'Snow' : d.kind === 'storm' ? 'A storm' : 'Rain';
        const tip = d.kind === 'snow' ? 'Snowman weather!' : 'Got an umbrella?';
        add('weather', m - 30, `${what} coming around ${fmtMins(m, h24)}. ${tip}`, 60);
        count++;
      }
      wasWet = isWet;
    }
  }

  // Resolve clashes: the more important nudge keeps its slot, movable ones wait their turn.
  raw.sort((a, b) => a.at - b.at || PRIORITY[a.kind] - PRIORITY[b.kind]);
  const out = [];
  for (const m of raw) {
    const prev = out[out.length - 1];
    if (prev && m.at < prev.end) {
      const pm = PRIORITY[m.kind] ?? 9;
      const pp = PRIORITY[prev.kind] ?? 9;
      if (pm < pp && !MOVABLE.has(m.kind)) {
        prev.end = m.at; // cut the less important one short
        if (prev.end - prev.at < 20e3) out.pop();
      } else if (MOVABLE.has(m.kind)) {
        const len = m.end - m.at;
        m.at = prev.end;
        m.end = m.at + len;
      } else continue;
    }
    out.push(m);
  }
  return out;
}

/** Caches today's plan and reports the nudge that's on now (and the next one). */
export function createCompanion() {
  let plan = [];
  let planKey = '';
  const dismissed = new Set();
  let demoStart = 0;
  let demoKey = null;

  return {
    step(env) {
      const { settings, now } = env;
      const demo = settings._demo || null;
      const key = [now.toDateString(), now.getHours(), Math.floor(now.getMinutes() / 10), settings.updated, weather.fetchedAt].join('|');
      if (key !== planKey) {
        planKey = key;
        plan = planDay(settings, now, weather.data);
      }
      const ms = now.getTime();
      let moment = plan.find((m) => ms >= m.at && ms < m.end && !dismissed.has(m.id)) || null;
      // The settings page's "Try it: visit" button: a fake nudge, on a loop.
      if (demo !== demoKey) {
        demoKey = demo;
        demoStart = ms;
      }
      if (demo === 'focus') {
        const p = ((ms - demoStart) / 1000) % 24;
        moment = p < 16 ? { id: 'demo-focus', kind: 'focus', at: ms - p * 1000, end: ms + (16 - p) * 1000, line: 'Focus till 12:30. Pick one thing and go!' } : null;
      } else if (demo) moment = null;
      const next = plan.find((m) => m.at > ms) || null;
      return {
        moment,
        next,
        plan,
        progress: moment ? Math.min(1, (ms - moment.at) / (moment.end - moment.at)) : 0,
        dismiss() {
          if (moment) dismissed.add(moment.id);
          if (dismissed.size > 200) dismissed.clear();
        },
      };
    },
  };
}
