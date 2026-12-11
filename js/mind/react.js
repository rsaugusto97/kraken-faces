// How Drip reacts to what you're doing: what he does alongside you (the "doing" pose and
// prop), little one-off moments (a hello in the morning, welcome back, GG after a game,
// a record), and things he might mention when he feels chatty.

import { appName, LABELS } from './activity.js';

/** What Drip does alongside each activity. `quiet` = no chatter, no bubbles unless asked. */
export const DOING = {
  code: { prop: 'laptop', glasses: true, text: 'Coding with you' },
  write: { prop: 'notebook', text: 'Writing alongside you' },
  design: { prop: 'brush', beret: true, text: 'Making art too' },
  work: { prop: 'clipboard', text: 'Helping with the admin' },
  read: { prop: 'book', glasses: true, text: 'Reading too' },
  chat: { prop: 'phone', text: 'Texting his crab friend' },
  call: { prop: 'shh', quiet: true, text: 'Keeping quiet for your call' },
  game: { prop: 'controller', headset: true, text: 'Cheering you on' },
  watch: { prop: 'popcorn', quiet: true, text: 'Watching with you' },
  browse: { prop: null, text: 'Hanging out' },
  files: { prop: null, text: 'Hanging out' },
  idle: { prop: null, text: 'Waiting for you' },
  away: { prop: null, text: 'Off doing his own thing' },
};

const hm = (x) => {
  const mins = Math.round(x);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m} min`;
};
const fmtClock = (mins) => {
  const h = Math.floor(mins / 60) % 24;
  const m = Math.round(mins % 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];

export function createReactions({ memory }) {
  let greeted = ''; // the day he last said good morning
  let awayAt = 0;
  let gameStart = 0;
  let gameApp = '';
  let callStart = 0;
  const seenToday = new Set();
  let seenDay = '';
  const milestonesSaid = new Set();
  let lastArtist = '';
  let favSaidAt = -1e15;

  /** Total hours ever in a program, from memory. */
  const hoursIn = (exe) => Object.values(memory.data.days).reduce((a, d) => a + (d.apps[exe] || 0), 0) / 3600;
  const knownBefore = (exe, today) => Object.values(memory.data.days).some((d) => d.date !== today && d.apps[exe] > 120);

  return {
    /**
     * Called when what you're doing changes (and on media changes). Returns a moment
     * { id, line, mood?, secs } or null. `x` = { nowMs, kind, from, app, media, endedFocus, weatherLine, today, routine }.
     */
    moment(x) {
      const now = new Date(x.nowMs);
      const dayKey = x.today.date;
      if (seenDay !== dayKey) {
        seenDay = dayKey;
        seenToday.clear();
      }
      const out = [];
      const add = (id, line, p = 1, extra = {}) => out.push({ id, line, p, secs: 7, ...extra });

      // leaving and coming back
      if (x.kind === 'away' && x.from !== 'away') awayAt = x.nowMs;
      if (x.from === 'game' && x.kind !== 'game' && gameStart) {
        const mins = (x.nowMs - gameStart) / 60e3;
        if (mins >= 15) add('gg', pick([`GG! ${hm(mins)} of ${appName(gameApp)}`, `Good game! That was ${hm(mins)}`, `GG! Did we win?`]), 3, { mood: 'cheer' });
        gameStart = 0;
      }
      if (x.kind === 'game' && x.from !== 'game') {
        gameStart = x.nowMs;
        gameApp = x.app;
      }
      if (x.from === 'call' && x.kind !== 'call' && callStart) {
        const mins = (x.nowMs - callStart) / 60e3;
        if (mins >= 3) add('call-over', pick(['Phew, call’s over!', mins >= 45 ? `${hm(mins)} call… water?` : 'Call done! Back to it']), 2);
        callStart = 0;
      }
      if (x.kind === 'call' && x.from !== 'call') callStart = x.nowMs;

      if (x.from === 'away' && x.kind !== 'away') {
        const mins = awayAt ? (x.nowMs - awayAt) / 60e3 : 0;
        const first = greeted !== dayKey && x.today.first != null;
        if (first) {
          greeted = dayKey;
          const h = now.getHours();
          const hi = h < 12 ? 'Good morning!' : h < 17 ? 'Good afternoon!' : 'Evening!';
          const r = x.routine;
          let extra = '';
          if (r && r.days >= 5 && r.start != null && x.today.first != null) {
            const diff = x.today.first - r.start;
            if (diff <= -40) extra = ' Early start today!';
            else if (diff >= 60) extra = ' Slow morning? Me too';
          }
          add('hello', `${hi}${extra}${x.weatherLine ? ` ${x.weatherLine}` : ''}`, 5, { mood: 'wave', secs: 9 });
        } else if (mins >= 3) {
          const lunch = x.routine && x.routine.lunch;
          const clk = now.getHours() * 60 + now.getMinutes();
          if (mins >= 20 && lunch && Math.abs(clk - ((lunch.at + 240) % 1440) - lunch.mins) < 60) add('back', pick(['Welcome back! Good lunch?', 'Back from lunch! I had kelp']), 4, { mood: 'wave' });
          else if (mins >= 60) add('back', pick([`You’re back! ${hm(mins)}. I missed you`, `Welcome back! ${hm(mins)} away`]), 4, { mood: 'wave' });
          else add('back', pick([`Welcome back! ${hm(mins)} break`, 'Hi again!', 'There you are!']), 3, { mood: 'wave' });
        }
        awayAt = 0;
      }

      // focus stretch finished
      if (x.endedFocus && x.endedFocus.mins >= 45) {
        const f = x.endedFocus;
        const k = (LABELS[f.kind] || 'work').toLowerCase();
        if (f.record) add('record', `New record! ${hm(f.mins)} of ${k} in one go`, 4, { mood: 'cheer', secs: 9 });
        else add('focus-done', pick([`Nice! ${hm(f.mins)} of solid ${k}`, `${hm(f.mins)} heads-down. Proud of you`]), 2, { mood: 'cheer' });
      }

      // programs: new ones, favourites, milestones
      if (x.app && x.kind !== 'away' && x.kind !== 'idle' && !seenToday.has(x.app)) {
        seenToday.add(x.app);
        const name = appName(x.app);
        if (!knownBefore(x.app, dayKey) && Object.keys(memory.data.days).length >= 3 && !['files', 'browse'].includes(x.kind)) {
          add('new-app', pick([`Ooh, ${name}? That’s new!`, `${name}! What are we making?`]), 1.5, { mood: 'curious' });
        } else if (x.kind === 'game') {
          add('game-on', pick([`${name}! Let’s go!`, `Back to ${name}!`, `${name} time? I’ll cheer`]), 2, { mood: 'cheer' });
        }
        const h = hoursIn(x.app);
        for (const mark of [10, 50, 100, 250, 500, 1000]) {
          const key = `${x.app}:${mark}`;
          if (h >= mark && h < mark * 1.05 && !milestonesSaid.has(key)) {
            milestonesSaid.add(key);
            add('milestone', `${mark} hours in ${name} together!`, 3, { mood: 'cheer' });
          }
        }
      }

      // music: a new artist comes on, or a favourite
      if (x.media && x.media.playing && x.media.artist && x.media.artist !== lastArtist) {
        lastArtist = x.media.artist;
        const fav = memory.favourites(now, 14).artists[0];
        if (fav && fav.name === x.media.artist && fav.mins >= 60 && x.kind !== 'call' && x.nowMs - favSaidAt > 3 * 3600e3) {
          favSaidAt = x.nowMs;
          add('fav-artist', pick([`${x.media.artist}! Our favourite`, `Ooh, ${x.media.artist} again!`]), 1.2, { mood: 'dance' });
        }
      }

      if (!out.length) return null;
      out.sort((a, b) => b.p - a.p);
      return out[0];
    },

    /** Things he might say when he feels chatty, weighted, given what you're doing. */
    chatter(x) {
      const t = x.today;
      const out = [];
      const add = (line, w = 1) => out.push([line, w]);
      const k = x.kind;
      const mins = t.mins[k] || 0;
      if (k === 'code' && mins >= 60) add(pick([`${hm(mins)} of coding today!`, 'Bugs fear us', 'I believe in this code']), 1.2);
      if (k === 'code' && x.flow) add('Shh… you’re in the zone', 1.5);
      if (k === 'write' && mins >= 30) add(pick(['Words words words!', 'Good stuff, I can tell']), 1);
      if (k === 'design') add(pick(['Ooh, pretty', 'You’re so creative', 'Can I be in it?']), 1);
      if (k === 'read') add(pick(['Page-turner?', 'Reading is cosy']), 0.8);
      if (k === 'work') add(pick(['Inbox zero, here we come', 'Admin mode: activated']), 0.8);
      if (k === 'game' && x.gpu >= 85) add('Your graphics card is sweating!', 1);
      if (k === 'browse' && x.switches >= 15) add('So many tabs…', 1);
      if (x.music && x.media && x.media.artist) add(pick([`This ${x.media.artist} song slaps`, 'Good tune!', '*bops*']), 1.4);
      if (t.glasses >= 1) add(`${t.glasses} glass${t.glasses === 1 ? '' : 'es'} of water so far`, 0.6);
      const r = x.routine;
      if (r && r.lunch && r.days >= 5) {
        const clk = x.clock;
        const at = (r.lunch.at + 240) % 1440;
        if (at - clk > 0 && at - clk <= 30) add(`Lunch around ${fmtClock(at)}, like usual?`, 1.2);
      }
      if (t.focusMins >= 120) add(`${hm(t.focusMins)} of deep work today`, 0.8);
      return out;
    },

    /** What Drip is doing alongside you right now. */
    doing(kind, { flow, music, lvl, late } = {}) {
      const d = { ...(DOING[kind] || DOING.browse), kind };
      if (flow) d.flow = true; // a little "do not disturb" calm: no bubbles, slower bob
      if (music && !d.quiet) d.bop = lvl || 0; // bob to the music
      if (late) d.sleepy = true;
      return d;
    },
  };
}
