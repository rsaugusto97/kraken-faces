// What Drip remembers about your days. It all lives in one small file on your PC (the
// app keeps it next to its settings); you can look at it, forget a program, or wipe it.
//
// Kept: what kind of thing you did in each 5 minutes of the day, minutes per program
// (by .exe name), when you drank water and took breaks, your focus stretches, how you
// answered his nudges, and the artists you listen to most. Never kept: window titles,
// page names, song titles, or anything you typed.
//
// A "day" runs from 4 AM to 4 AM, so a late night counts as part of the evening before.

import { KINDS, FOCUS_KINDS } from './activity.js';

export const DAY_START = 4 * 60; // 4 AM
const SLOT = 5; // minutes
const SLOTS = (24 * 60) / SLOT;
const KEEP_DAYS = 120;
const LETTER = Object.fromEntries(KINDS.map((k, i) => [k, 'abcdefghijklmnopqrstuvwxyz'[i]]));
const KIND_OF = Object.fromEntries(Object.entries(LETTER).map(([k, l]) => [l, k]));
const EMPTY = '.';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Minutes since 4 AM of the day `d` belongs to (0..1439). */
export const dayMins = (d) => (d.getHours() * 60 + d.getMinutes() - DAY_START + 1440) % 1440;
/** The day `d` belongs to, as YYYY-MM-DD. */
export const dayKey = (d) => ymd(new Date(d.getTime() - DAY_START * 60e3));
/** dayMins -> "h:mm AM" style clock minutes (0..1439 since midnight). */
export const clockOf = (dm) => (dm + DAY_START) % 1440;

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const spread = (xs) => {
  // middle half: how regular a routine is (minutes)
  if (xs.length < 4) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length * 0.75)] - s[Math.floor(s.length * 0.25)];
};

function newDay(key, date) {
  return {
    date: key,
    dow: date.getDay(), // day of the week it started on
    first: null, // first active minute (dayMins)
    last: null, // last active minute
    act: EMPTY.repeat(SLOTS), // one letter per 5 minutes
    secs: {}, // kind -> seconds
    apps: {}, // exe -> seconds
    music: {}, // artist -> seconds
    water: [], // dayMins of each glass
    breaks: [], // [start, mins] of each time away 5+ min
    focus: [], // [start, mins, kind, switches]
    nudges: {}, // type -> { shown, done, snoozed, ignored }
  };
}

export function createMemory({ load = () => null, save = () => {}, saveEvery = 60 } = {}) {
  let data = null;
  try {
    data = load();
  } catch {
    data = null;
  }
  if (!data || data.v !== 1) data = { v: 1, days: {}, labels: {}, forgotten: [], records: {}, help: {}, since: null };

  let slotAcc = null; // { slot, secs: {kind: s} } for the current 5 minutes
  let awayFrom = null; // dayMins when the current time away began
  let dirty = 0;
  let lastNow = null;

  const dayOf = (d) => {
    const key = dayKey(d);
    if (!data.days[key]) {
      data.days[key] = newDay(key, d);
      prune();
    }
    return data.days[key];
  };
  const prune = () => {
    const keys = Object.keys(data.days).sort();
    while (keys.length > KEEP_DAYS) delete data.days[keys.shift()];
  };
  const touch = (force) => {
    dirty++;
    if (force || dirty >= saveEvery) flush();
  };
  const flush = () => {
    dirty = 0;
    try {
      save(data);
    } catch {
      /* the next save will try again */
    }
  };

  /** Past days (oldest first), not counting today, optionally only the last `n`. */
  const past = (now, n = 28) => {
    const today = dayKey(now);
    return Object.keys(data.days)
      .filter((k) => k < today)
      .sort()
      .slice(-n)
      .map((k) => data.days[k]);
  };
  const isWeekend = (dow) => dow === 0 || dow === 6;
  const sameKindOfDay = (days, now) => {
    const we = isWeekend(new Date(now.getTime() - DAY_START * 60e3).getDay());
    const alike = days.filter((d) => isWeekend(d.dow) === we);
    return alike.length >= 3 ? alike : days;
  };

  function routineOf(now) {
      const days = sameKindOfDay(past(now).filter((d) => d.first != null && d.secs && (d.last - d.first) > 60), now);
      const firsts = days.map((d) => d.first);
      const lasts = days.map((d) => d.last).filter((x) => x != null);
      // lunch: the longest break that starts between 11:00 and 14:30
      const lunches = days
        .map((d) => d.breaks.filter(([s, m]) => clockOf(s) >= 660 && clockOf(s) <= 870 && m >= 15).sort((a, b) => b[1] - a[1])[0])
        .filter(Boolean);
      // what you usually do each hour (by clock hour)
      const byHour = Array.from({ length: 24 }, () => ({}));
      for (const d of days) {
        for (let s = 0; s < SLOTS; s++) {
          const k = KIND_OF[d.act[s]];
          if (!k || k === 'away' || k === 'idle') continue;
          const hr = Math.floor(clockOf(s * SLOT) / 60);
          byHour[hr][k] = (byHour[hr][k] || 0) + 1;
        }
      }
      const usual = byHour.map((h) => {
        const e = Object.entries(h).sort((a, b) => b[1] - a[1])[0];
        // "usual" = at least a third of those days
        return e && e[1] / 12 >= Math.max(2, days.length / 3) ? e[0] : null;
      });
      const water = days.map((d) => d.water.length);
      const gaps = days.flatMap((d) => d.water.slice(1).map((m, i) => m - d.water[i])).filter((g) => g > 10 && g < 300);
      return {
        days: days.length,
        start: median(firsts), // dayMins
        startSpread: spread(firsts),
        end: median(lasts),
        endSpread: spread(lasts),
        lunch: lunches.length >= 3 ? { at: median(lunches.map((l) => l[0])), mins: median(lunches.map((l) => l[1])) } : null,
        usual, // per clock hour
        water: median(water),
        waterGap: median(gaps), // minutes between glasses on a good day
        breaks: median(days.map((d) => d.breaks.length)),
        focus: median(days.map((d) => d.focus.reduce((a, f) => a + f[1], 0))),
      };
    }

  let routineCache = null;
  const mem = {
    get data() {
      return data;
    },

    /**
     * Call about once a second. `s` = { kind, app, artist, at: Date, dt (s) }.
     * Records what's happening and notices breaks.
     */
    tick({ kind, app, artist, at, dt = 1 }) {
      if (!data.since) data.since = dayKey(at);
      const d = dayOf(at);
      const dm = dayMins(at);
      const present = kind !== 'away';
      const active = present && kind !== 'idle';
      // a new day starting while you're away: close the old one's break at its end
      if (lastNow && dayKey(lastNow) !== dayKey(at) && awayFrom != null) awayFrom = 0;
      lastNow = at;

      if (active) {
        if (d.first == null) d.first = dm;
        d.last = dm;
      }
      d.secs[kind] = (d.secs[kind] || 0) + dt;
      if (present && app && !data.forgotten.includes(app)) {
        d.apps[app] = (d.apps[app] || 0) + dt;
        // keep the list short: drop the least-used when it grows
        const names = Object.keys(d.apps);
        if (names.length > 60) {
          names.sort((a, b) => d.apps[a] - d.apps[b]);
          delete d.apps[names[0]];
        }
      }
      if (artist && present) {
        d.music[artist] = (d.music[artist] || 0) + dt;
        const names = Object.keys(d.music);
        if (names.length > 30) {
          names.sort((a, b) => d.music[a] - d.music[b]);
          delete d.music[names[0]];
        }
      }

      // the 5-minute timeline: whatever filled most of it
      const slot = Math.floor(dm / SLOT);
      if (!slotAcc || slotAcc.slot !== slot || slotAcc.key !== d.date) slotAcc = { slot, key: d.date, secs: {} };
      slotAcc.secs[kind] = (slotAcc.secs[kind] || 0) + dt;
      const top = Object.entries(slotAcc.secs).sort((a, b) => b[1] - a[1])[0][0];
      d.act = d.act.slice(0, slot) + LETTER[top] + d.act.slice(slot + 1);

      // breaks: away for 5+ minutes
      if (!present && awayFrom == null) awayFrom = dm;
      if (present && awayFrom != null) {
        const mins = (dm - awayFrom + 1440) % 1440;
        if (mins >= 5 && d.first != null && mins < 600) d.breaks.push([awayFrom, mins]);
        awayFrom = null;
      }
      touch(false);
    },

    /** A focus stretch ended: { mins, kind, switches } (from activity.takeEndedFocus). */
    focusEnded(f, at) {
      if (!f || f.mins < 10) return null;
      const d = dayOf(at);
      const start = Math.max(0, Math.round(dayMins(at) - f.mins));
      d.focus.push([start, Math.round(f.mins), f.kind, f.switches]);
      const r = data.records.focus;
      const record = !r || f.mins > r.mins;
      if (record) data.records.focus = { mins: Math.round(f.mins), kind: f.kind, date: d.date };
      touch(true);
      return { record, prev: r ? r.mins : null };
    },

    /** You had a glass. Returns today's count. */
    drank(at) {
      const d = dayOf(at);
      d.water.push(dayMins(at));
      const r = data.records.water;
      if (!r || d.water.length > r.n) data.records.water = { n: d.water.length, date: d.date };
      touch(true);
      return d.water.length;
    },

    /** How a nudge went: 'shown', 'done', 'snoozed' or 'ignored'. */
    nudge(type, how, at) {
      const d = dayOf(at);
      const n = d.nudges[type] || (d.nudges[type] = { shown: 0, done: 0, snoozed: 0, ignored: 0 });
      n[how] = (n[how] || 0) + 1;
      const h = (data.help[type] || (data.help[type] = { hours: Array.from({ length: 24 }, () => [0, 0, 0, 0]) }));
      const i = { shown: 0, done: 1, snoozed: 2, ignored: 3 }[how];
      h.hours[at.getHours()][i]++;
      touch(how !== 'shown');
    },

    // ---- what he's learned ----

    /** Your usual day, from the last four weeks (weekdays and weekends apart, once there's enough). */
    routine(now) {
      // only past days count, so it's worked out once a day
      const key = dayKey(now);
      if (routineCache && routineCache.key === key) return routineCache.r;
      const r = routineOf(now);
      routineCache = { key, r };
      return r;
    },

    /** Your bedtime as he's learned it (clock minutes), or null until he's seen a week. */
    bedtime(now) {
      const r = mem.routine(now);
      if (r.days < 5 || r.end == null) return null;
      return clockOf(Math.round(r.end));
    },

    /** Favourite things over the last two weeks. */
    favourites(now, n = 14) {
      const days = past(now, n).concat([data.days[dayKey(now)]].filter(Boolean));
      const add = (into, obj) => {
        for (const [k, v] of Object.entries(obj || {})) into[k] = (into[k] || 0) + v;
      };
      const apps = {};
      const music = {};
      const kinds = {};
      for (const d of days) {
        add(apps, d.apps);
        add(music, d.music);
        add(kinds, d.secs);
      }
      delete kinds.away;
      delete kinds.idle;
      const top = (o, k = 5) =>
        Object.entries(o)
          .sort((a, b) => b[1] - a[1])
          .slice(0, k)
          .map(([name, s]) => ({ name, mins: Math.round(s / 60) }));
      return { apps: top(apps, 8), artists: top(music), kinds: top(kinds, 6) };
    },

    /** Today so far. */
    today(now) {
      const d = data.days[dayKey(now)] || newDay(dayKey(now), now);
      const mins = Object.fromEntries(Object.entries(d.secs).map(([k, s]) => [k, s / 60]));
      const focusDone = d.focus.reduce((a, f) => a + f[1], 0);
      return { ...d, mins, focusMins: focusDone, glasses: d.water.length, longest: d.focus.reduce((a, f) => Math.max(a, f[1]), 0) };
    },

    /** How today compares with a usual day: a few plain facts for the recap. */
    compare(now) {
      const t = mem.today(now);
      const r = mem.routine(now);
      const out = [];
      if (r.days < 3) return out;
      if (t.first != null && r.start != null) {
        const diff = t.first - r.start;
        if (Math.abs(diff) >= 30) out.push({ id: 'start', diff, text: diff < 0 ? `Early start: ${Math.round(-diff)} min before your usual` : `Later start than usual (${Math.round(diff)} min)` });
      }
      if (r.focus && t.focusMins >= r.focus * 1.4 && t.focusMins >= 60) out.push({ id: 'focus', text: 'More deep work than a usual day' });
      if (r.breaks != null && t.breaks.length < r.breaks - 1) out.push({ id: 'breaks', text: 'Fewer breaks than usual' });
      if (r.water && t.glasses > r.water) out.push({ id: 'water', text: 'More water than usual' });
      return out;
    },

    /** A short end-of-day recap. */
    recap(now) {
      const t = mem.today(now);
      const kinds = Object.entries(t.mins)
        .filter(([k, m]) => k !== 'away' && k !== 'idle' && m >= 10)
        .sort((a, b) => b[1] - a[1]);
      const fav = Object.entries(t.apps).sort((a, b) => b[1] - a[1])[0];
      const artist = Object.entries(t.music).sort((a, b) => b[1] - a[1])[0];
      const rec = data.records.focus;
      return {
        kinds: kinds.map(([k, m]) => ({ kind: k, mins: Math.round(m) })),
        glasses: t.glasses,
        breaks: t.breaks.length,
        longest: Math.round(t.longest),
        longestIsRecord: !!(rec && rec.date === t.date && t.longest >= rec.mins),
        app: fav ? fav[0] : null,
        artist: artist && artist[1] >= 600 ? artist[0] : null,
        compare: mem.compare(now),
      };
    },

    /** How well a nudge lands at this hour, 0..1 (0.5 when unknown), and how often it's snoozed overall. */
    helpStats(type, hour) {
      const h = data.help[type];
      if (!h) return { accept: 0.5, snooze: 0, n: 0 };
      const near = [hour - 1, hour, hour + 1].map((x) => h.hours[(x + 24) % 24]);
      const [shown, done, snoozed, ignored] = near.reduce((a, r) => a.map((v, i) => v + r[i]), [0, 0, 0, 0]);
      const all = h.hours.reduce((a, r) => a.map((v, i) => v + r[i]), [0, 0, 0, 0]);
      const answered = done + snoozed + ignored;
      return {
        accept: answered >= 3 ? done / answered : 0.5,
        snooze: all[0] >= 5 ? (all[2] + all[3]) / all[0] : 0,
        n: shown,
      };
    },

    // ---- your controls ----
    labels: () => data.labels,
    setLabel(exe, kind) {
      if (kind) data.labels[exe] = kind;
      else delete data.labels[exe];
      touch(true);
    },
    /** Forget a program: drop it from every day and stop counting it. */
    forgetApp(exe) {
      for (const d of Object.values(data.days)) delete d.apps[exe];
      if (!data.forgotten.includes(exe)) data.forgotten.push(exe);
      touch(true);
    },
    /** Forget everything. */
    erase() {
      if (typeof fetch === 'function' && typeof location !== 'undefined') fetch('/memory', { method: 'DELETE' }).catch(() => {});
      data = { v: 1, days: {}, labels: data.labels, forgotten: [], records: {}, help: {}, since: null };
      slotAcc = null;
      awayFrom = null;
      routineCache = null;
      touch(true);
    },
    export: () => JSON.parse(JSON.stringify(data)),
    /** Swap in a saved copy (from the app's file). */
    replace(next) {
      if (!next || next.v !== 1) return;
      data = next;
      slotAcc = null;
      routineCache = null;
    },
    flush,
    KIND_OF,
    LETTER,
    isFocusKind: (k) => FOCUS_KINDS.has(k),
  };
  return mem;
}
