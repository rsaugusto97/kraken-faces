// A pretend person's days, for testing Drip's mind without waiting a week: what's in front
// at each moment, calls, music, idle time, full-screen games, and how they answer his asks.
// Used by the day simulator page (mockups-day.html) and the test script (tools/mind-test.mjs).

const H = 60;
function rng(seed) {
  let s = (Math.imul(seed >>> 0 || 1, 2654435761) ^ 0x9e3779b9) >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 4; i++) next();
  return next;
}

const SONGS = [
  ['Daft Punk', 'Digital Love'], ['Daft Punk', 'Something About Us'], ['Tame Impala', 'Let It Happen'], ['Khruangbin', 'Maria También'],
  ['Daft Punk', 'Veridis Quo'], ['Bonobo', 'Kerala'], ['Tame Impala', 'The Less I Know the Better'], ['Fred again..', 'Delilah'],
];

/** One day's plan: [from, to, what] in clock minutes (can run past 24*60 into the night). */
function planDay(date, r) {
  const dow = date.getDay();
  const weekend = dow === 0 || dow === 6;
  const j = (n) => Math.round((r() - 0.5) * 2 * n);
  const p = [];
  const push = (from, to, what) => {
    if (to > from) p.push([from, to, what]);
  };
  if (!weekend) {
    const start = 8 * H + 45 + j(20);
    const lunch = 12 * H + 20 + j(15);
    const lunchLen = 40 + j(10);
    push(start, start + 20, 'mail');
    const callDay = r() < 0.6;
    const call = 10 * H + 30 + j(10);
    if (callDay) {
      push(start + 20, call, 'code');
      push(call, call + 25 + j(5), 'call');
      push(call + 30, lunch, 'code');
    } else push(start + 20, lunch, 'code');
    // lunch: away
    push(lunch + lunchLen, 15 * H + 30 + j(20), 'code');
    push(15 * H + 30 + j(20), 15 * H + 50, 'youtube');
    push(15 * H + 50, 17 * H + 30 + j(20), r() < 0.3 ? 'design' : 'code');
    push(19 * H + 30 + j(15), 20 * H, 'chat');
    const gameEnd = 22 * H + 30 + j(25);
    if (r() < 0.75) push(20 * H, gameEnd, 'game');
    else push(20 * H, gameEnd, 'youtube');
    push(gameEnd + 5, 23 * H + 20 + j(20), 'youtube');
  } else {
    const start = 10 * H + j(30);
    push(start, start + 40, 'browse');
    push(start + 40, 13 * H, 'code');
    push(14 * H + j(20), 18 * H + j(30), 'game');
    push(19 * H + 30, 21 * H, 'youtube');
    push(21 * H, 24 * H + 15 + j(30), 'game');
  }
  return p;
}

const WHAT = {
  mail: (r) => (r() < 0.5 ? { app: 'olk.exe', title: 'Inbox - Outlook' } : { app: 'chrome.exe', title: 'Inbox (3) - Gmail - Google Chrome' }),
  code: (r) => {
    const x = r();
    if (x < 0.62) return { app: 'code.exe', title: 'brain.js - kraken-faces - Visual Studio Code' };
    if (x < 0.8) return { app: 'windowsterminal.exe', title: 'cargo check' };
    if (x < 0.95) return { app: 'chrome.exe', title: 'Pull request #2 · rsaugusto97/kraken-faces · GitHub - Google Chrome' };
    return { app: 'chrome.exe', title: 'reddit - Google Chrome' };
  },
  design: (r) => (r() < 0.8 ? { app: 'figma.exe', title: 'Drip – Figma' } : { app: 'blender.exe', title: 'Blender' }),
  youtube: () => ({ app: 'chrome.exe', title: 'Some video - YouTube - Google Chrome', state: 'fullscreen', watch: true }),
  chat: (r) => (r() < 0.7 ? { app: 'discord.exe', title: 'Discord' } : { app: 'chrome.exe', title: 'reddit - Google Chrome' }),
  browse: () => ({ app: 'chrome.exe', title: 'Weather - Google Chrome' }),
  call: () => ({ app: 'ms-teams.exe', title: 'Meeting | Microsoft Teams', mic: ['ms-teams'], cam: ['ms-teams'] }),
  game: () => ({ app: 'eldenring.exe', title: 'ELDEN RING', state: 'fullscreen', gpu: 92, mic: ['discord.exe'] }),
};

/**
 * A person. `at(ms)` gives what the app would sense then; `respond(ask, ms)` is how they
 * answer one of Drip's asks (they ignore water before 10 AM, mostly drink later, take
 * most breaks, and go to bed when told only sometimes).
 */
export function createPersona({ seed = 7 } = {}) {
  const r = rng(seed);
  const plans = {};
  const extraAway = []; // [fromMs, toMs] breaks they took because Drip asked
  let songI = 0;
  let songAt = 0;
  let idleSince = 0;
  let nextPauseAt = 0;
  let segApp = null;

  const planFor = (ms) => {
    // the plan of the day that started at 4 AM before `ms`
    const d = new Date(ms - 4 * 3600e3);
    const key = d.toDateString();
    if (!plans[key]) {
      const base = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      plans[key] = { base, blocks: planDay(d, rng(seed * 1000 + d.getDate() + d.getMonth() * 31)) };
    }
    return plans[key];
  };

  return {
    /** What's on at `ms`, as the app's sys message, plus now-playing. */
    at(ms) {
      const { base, blocks } = planFor(ms);
      const min = (ms - base) / 60e3;
      const block = blocks.find(([a, b]) => min >= a && min < b);
      const away = !block || extraAway.some(([a, b]) => ms >= a && ms < b);
      if (away) {
        idleSince = idleSince || ms;
        return { sys: { t: 'sys', idle: Math.round((ms - idleSince) / 1000), state: 'away', desktop: false, app: '', title: '', mic: [], cam: [], cpu: 3, gpu: 0, ram: 30 }, media: { t: 'media', playing: false }, what: 'away' };
      }
      const what = block[2];
      // a new program now and then within the block
      if (!segApp || segApp.what !== what || ms >= segApp.until) segApp = { what, until: ms + (2 + r() * 10) * 60e3, ...WHAT[what](r) };
      // hands off the keyboard for a bit now and then (reading, thinking)
      if (ms >= nextPauseAt) {
        nextPauseAt = ms + (4 + r() * 16) * 60e3;
        idleSince = ms - 1000 + (r() < 0.25 ? 0 : 1e12); // 1 in 4 of these is a pause of a minute or two
      }
      let idle = idleSince < ms && ms - idleSince < (60 + r() * 60) * 1000 ? Math.round((ms - idleSince) / 1000) : Math.floor(r() * 3);
      if (idle < 3) idleSince = 0;
      if (segApp.watch) idle = Math.round(((ms - base) / 1000) % 900); // hands off while watching
      // music while coding and designing
      const music = what === 'code' || what === 'design' || what === 'mail';
      if (music && ms - songAt > 3.5 * 60e3) {
        songAt = ms;
        songI = (songI + 1 + Math.floor(r() * 3)) % SONGS.length;
      }
      const [artist, title] = SONGS[songI];
      return {
        sys: {
          t: 'sys', idle, state: segApp.state || 'ok', desktop: false, app: segApp.app, title: segApp.title,
          mic: segApp.mic || [], cam: segApp.cam || [], cpu: 12 + Math.round(r() * 20), gpu: segApp.gpu || Math.round(r() * 8), ram: 46,
        },
        media: music ? { t: 'media', playing: true, artist, title, app: 'spotify.exe' } : { t: 'media', playing: false },
        what,
      };
    },
    /** How they answer an ask: { drink } or { away: mins } or { answer: 'snoozed' | 'ignored' }. */
    respond(ask, ms) {
      const h = new Date(ms).getHours();
      if (ask.type === 'water') {
        if (h < 10) return r() < 0.8 ? { answer: 'ignored' } : { drink: true };
        return r() < 0.8 ? { drink: true } : { answer: 'snoozed' };
      }
      if (ask.type === 'break') {
        if (r() < 0.7) {
          const mins = 5 + r() * 6;
          extraAway.push([ms + 20e3, ms + 20e3 + mins * 60e3]);
          return { away: mins };
        }
        return { answer: 'snoozed' };
      }
      if (ask.type === 'eyes') return {};
      if (ask.type === 'windDown') return r() < 0.5 ? { answer: 'done' } : { answer: 'ignored' };
      return {};
    },
    /** They drink on their own sometimes too. */
    drinksAlone(ms, what) {
      return what !== 'away' && r() < 1 / (150 * 60); // about one glass every 2.5 hours, per second
    },
  };
}
