// Drip's wellbeing, streaks, unlockable outfits, water reminders, snowman and holidays.
//
// Wellbeing drains while you use the PC and refills when you take a break. A break is
// a Break/Lunch block in your schedule, or time away from the PC: it was asleep, locked
// or idle (with the browser's idle detection when it's allowed, otherwise a quiet CPU).
// A day joins the streak when you never went much over two hours without a break, and
// streaks unlock outfits for good.
//
// Only the cooler (?kraken=1) keeps score; the settings preview shows the saved state.

import { isBreakLike } from './schedule.js';
import { describe, weather } from './weather.js';

const KEY = 'kraken-faces:drip';
export const DRAIN_MINS = 160; // full to empty with no break
export const RED = 0.25; // below this Drip is sad: two hours without a break
const REFILL = DRAIN_MINS / 10; // a 10-minute break fills him right up
const WATER_SECS = 90;
const PARTY_SECS = 30;

export const OUTFITS = [
  { id: 'flower', name: 'Flower', days: 1 },
  { id: 'bow', name: 'Bow', days: 3 },
  { id: 'headphones', name: 'Headphones', days: 5 },
  { id: 'tophat', name: 'Top hat', days: 7 },
  { id: 'crown', name: 'Crown', days: 10 },
  { id: 'wizard', name: 'Wizard hat', days: 14 },
  { id: 'pirate', name: 'Pirate hat', days: 21 },
  { id: 'halo', name: 'Halo', days: 30 },
];

export const tierOf = (m) => (m >= 0.6 ? 'happy' : m >= 0.4 ? 'okay' : m >= RED ? 'tired' : 'sad');
export const TIER_COLOR = { happy: '#4fe0a6', okay: '#ffd166', tired: '#ff9f5a', sad: '#ff5d73' };

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mmdd = (d) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseHM = (s) => {
  const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};
export function inWindow(mins, from, to) {
  if (from == null || to == null || from === to) return false;
  return from < to ? mins >= from && mins < to : mins >= from || mins < to;
}
export const isBedtime = (now, pet) =>
  inWindow(now.getHours() * 60 + now.getMinutes(), parseHM(pet.sleepFrom), parseHM(pet.sleepTo));

// ---- holidays ----

function easter(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

/** Today's celebration, if any: { id, hat, decor, confetti, bats, hello }. */
export function holidayOf(d, birthday) {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  if (birthday && birthday === mmdd(d)) return { id: 'birthday', hat: 'party', decor: 'cake', confetti: true, hello: 'Happy birthday!' };
  if (m === 12 && day === 31) return { id: 'newyear', hat: 'party', confetti: true, hello: d.getHours() >= 18 ? 'Almost midnight! Happy New Year’s Eve!' : 'Last day of the year!' };
  if (m === 1 && day === 1) return { id: 'newyear', hat: 'party', confetti: true, hello: 'Happy New Year!' };
  if (m === 2 && day === 14) return { id: 'valentine', hat: 'hearts', decor: 'hearts', hello: 'Happy Valentine’s Day!' };
  const today = new Date(d.getFullYear(), m - 1, day);
  const fromEaster = Math.round((today - easter(d.getFullYear())) / 864e5);
  if (fromEaster >= -2 && fromEaster <= 1) return { id: 'easter', hat: 'bunny', decor: 'egg', hello: 'Happy Easter!' };
  if (m === 10 && day >= 25) return { id: 'halloween', hat: 'witch', decor: 'pumpkin', bats: day === 31, hello: day === 31 ? 'Happy Halloween! Boo!' : 'Spooky season…' };
  if (m === 12) {
    const hello = day === 24 || day === 25 ? 'Merry Christmas!' : day < 24 ? `${25 - day} days till Christmas!` : null;
    return { id: 'christmas', hat: 'santa', decor: day <= 26 ? 'tree' : null, hello };
  }
  return null;
}

// Fake dates for the settings page's "Try it" buttons.
function demoHoliday(key, now) {
  const y = now.getFullYear();
  const at = { newyear: new Date(y, 0, 1, 12), valentine: new Date(y, 1, 14, 12), easter: easter(y), halloween: new Date(y, 9, 31, 12), christmas: new Date(y, 11, 25, 12) }[key];
  if (key === 'birthday') return holidayOf(now, mmdd(now));
  return at ? holidayOf(at, '') : null;
}

// ---- saved state ----

const FRESH = { v: 1, day: '', since: 0, duty: 0, red: 0, streak: 0, best: 0, good: 0, seen: 0, water: 0, snow: 0, saved: 0, due: false, glasses: 0 };

export function readCare(key = KEY) {
  try {
    const raw = JSON.parse(localStorage.getItem(key));
    if (!raw || typeof raw !== 'object') return null;
    const out = { ...FRESH };
    for (const k of Object.keys(FRESH)) if (typeof raw[k] === typeof FRESH[k]) out[k] = raw[k];
    return out;
  } catch {
    return null;
  }
}

export const unlockedBy = (best) => OUTFITS.filter((o) => best >= o.days);

/** What to wear: the chosen outfit if it's unlocked (or always, in the preview), else the newest. */
function chooseOutfit(want, best, preview) {
  if (want === 'none') return null;
  const have = unlockedBy(best);
  if (want && want !== 'auto' && (preview || have.some((o) => o.id === want))) return want;
  return have.length ? have[have.length - 1].id : null;
}

// Browser idle detection (Chromium). Only works where the permission was granted, which
// can't be asked for on the cooler itself; the settings page has a button for it.
function watchIdle(idle) {
  if (!('IdleDetector' in window)) return;
  const attempt = async () => {
    if (idle.ok) return;
    try {
      const d = new window.IdleDetector();
      const read = () => {
        idle.away = d.userState === 'idle' || d.screenState === 'locked';
      };
      d.addEventListener('change', read);
      await d.start({ threshold: 3 * 60 * 1000 });
      idle.ok = true;
      read();
    } catch {
      /* not allowed here */
    }
  };
  attempt();
  setInterval(attempt, 60 * 1000);
}

/**
 * persist: keep score in localStorage (the cooler on its own, or the Drip app's brain).
 * confirm: water reminders stay up until you say you drank (the Drip app: tray, hotkey or a
 *   click on Drip), and glasses count towards a daily goal. Otherwise they show for 90 s.
 * key: storage key, so the app's brain doesn't share a score with the cooler page.
 */
export function createCare({ persist = false, confirm = false, key = KEY } = {}) {
  const s = readCare(key) || { ...FRESH };
  let lastWall = persist && s.saved ? s.saved : Date.now(); // time the PC was off counts as a break
  let saveClock = 0;
  let waterLeft = 0;
  let partyLeft = PARTY_SECS;
  let demoKey = null;
  let demoSnow = 0;
  const idle = { ok: false, away: false };
  if (persist) {
    watchIdle(idle);
    window.addEventListener('pagehide', () => save());
  }

  function save() {
    if (!persist) return;
    s.saved = Date.now();
    try {
      localStorage.setItem(key, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }

  function rollover(today) {
    if (s.day && s.day !== today) {
      // Days with under an hour at the PC don't count either way.
      if (s.duty >= 60) {
        if (s.red <= 10) {
          s.streak += 1;
          s.good += 1;
          s.best = Math.max(s.best, s.streak);
        } else s.streak = 0;
      }
      s.duty = 0;
      s.red = 0;
      s.glasses = 0;
      save();
    }
    s.day = today;
  }

  return {
    step(env) {
      const { settings, sys, dt, now } = env;
      const pet = settings.pet;
      const demo = settings._demo || null;
      if (demo !== demoKey) {
        demoKey = demo;
        demoSnow = 0;
        waterLeft = 0;
      }
      const w = weather.data;
      const wd = w ? describe(w.code) : null;
      const snowing = demo === 'snow' || (!demo && wd && wd.kind === 'snow');
      let away = false;

      if (persist) {
        const wall = Date.now();
        const gapMin = (wall - lastWall) / 60000;
        lastWall = wall;
        rollover(ymd(now));
        const ds = env.dayStatus;
        const scheduledBreak = ds.state === 'during' && isBreakLike(ds.current.label);
        // The Drip app knows exactly when you last touched the keyboard or mouse.
        const app = env.app;
        if (app) away = gapMin > 3 || app.away;
        else away = gapMin > 3 || sys.stale || (idle.ok ? idle.away : sys.idleSeconds > 8 * 60);
        const resting = scheduledBreak || away || isBedtime(now, pet);
        const mins = gapMin > 3 ? gapMin : dt / 60;
        if (resting) s.since = Math.max(0, s.since - mins * REFILL);
        else {
          s.since = Math.min(DRAIN_MINS * 1.5, s.since + mins);
          s.duty += mins;
          if (1 - s.since / DRAIN_MINS < RED) s.red += mins;
          s.water += mins;
        }
        const every = Number(pet.water) || 0;
        if (every <= 0) {
          s.water = 0;
          s.due = false;
        } else if (s.water >= every && !resting && !s.due) {
          s.water = 0;
          if (confirm) s.due = true;
          else waterLeft = WATER_SECS;
        }
        // The snowman grows while it snows and melts once it's above freezing.
        if (snowing) s.snow = Math.min(1, s.snow + dt / (20 * 60));
        else if (w && w.temp > 2) s.snow = Math.max(0, s.snow - dt / (30 * 60));
        saveClock += dt;
        if (saveClock > 20) {
          saveClock = 0;
          save();
        }
      }
      waterLeft = Math.max(0, waterLeft - dt);
      if (demo === 'snow') demoSnow = Math.min(1, demoSnow + dt / 14);

      const since = demo === 'tired' ? DRAIN_MINS * 0.85 : s.since;
      const mood = Math.max(0, 1 - since / DRAIN_MINS);
      const best = demo === 'unlock' ? Math.max(s.best, 7) : s.best;
      // An outfit unlocked but not yet celebrated (only the cooler throws parties).
      let party = null;
      if (persist) party = OUTFITS.filter((o) => o.days <= s.best && o.days > s.seen).pop() || null;
      if (demo === 'unlock') party = OUTFITS.find((o) => o.id === 'tophat');
      const holiday = demo ? demoHoliday(demo, now) : holidayOf(now, pet.birthday);
      return {
        mood,
        tier: tierOf(mood),
        since,
        streak: demo === 'unlock' ? 7 : s.streak,
        best,
        outfit: party ? party.id : chooseOutfit(pet.outfit, best, !persist),
        water: demo === 'water' || waterLeft > 0 || (confirm && s.due),
        glasses: s.glasses,
        goal: Number(pet.waterGoal) || 8,
        waterP: demo === 'water' ? ((env.t / 12) % 1) : 1 - waterLeft / WATER_SECS,
        snowing,
        snowman: demo === 'snow' ? demoSnow : demo ? 0 : s.snow,
        holiday,
        party,
        away,
        sensing: idle.ok ? 'idle' : 'cpu',
        /** You drank some water: clears the reminder and counts a glass. */
        drank() {
          s.glasses += 1;
          s.due = false;
          s.water = 0;
          waterLeft = 0;
          save();
        },
        /** Count down the unlock party while it's on screen; done once it's been seen. */
        partied(dt2) {
          if (!persist || !party) return;
          partyLeft -= dt2;
          if (partyLeft <= 0) {
            s.seen = s.best;
            partyLeft = PARTY_SECS;
            save();
          }
        },
      };
    },
  };
}
