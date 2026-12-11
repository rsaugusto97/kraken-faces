// Drip's mind: puts the senses, memory, help and reactions together. The brain (brain.js)
// feeds it what the app senses, once a second, and asks it what Drip should be doing.
//
// It runs on any clock, so the day simulator can play a whole day in a couple of minutes.

import { createActivity, appName, LABELS, QUIET_KINDS } from './activity.js';
import { createMemory, dayMins, clockOf } from './memory.js';
import { createHelp } from './help.js';
import { createReactions } from './react.js';

export { LABELS, appName };

/** The file the memory is kept in: the app's own storage, or this browser's for previews. */
export function localStore(key = 'drip:memory') {
  return {
    load: () => {
      try {
        return JSON.parse(localStorage.getItem(key) || 'null');
      } catch {
        return null;
      }
    },
    save: (data) => localStorage.setItem(key, JSON.stringify(data)),
  };
}

export function createMind({ store = localStore(), getHelpSettings = () => ({}), getSettings = () => ({}) } = {}) {
  const memory = createMemory({ load: store.load, save: store.save });
  const activity = createActivity({ labels: () => memory.labels() });
  const help = createHelp({ memory, getSettings: () => ({ ...getHelpSettings(), sleepFrom: getSettings()?.pet?.sleepFrom }) });
  const react = createReactions({ memory });

  let sys = null;
  let media = null;
  let lvl = 0;
  let lvlAt = 0;
  let lastT = null;
  let state = { kind: 'idle', label: LABELS.idle, doing: react.doing('idle') };
  let moment = null; // { id, line, mood, until }
  let ask = null;
  let note = null;
  let recapAt = 0;
  let lastMomentAt = 0;
  let mediaChanged = false;

  const mind = {
    memory,
    activity,
    help,
    get state() {
      return state;
    },
    get moment() {
      return moment;
    },
    get ask() {
      return help.current;
    },
    get note() {
      return note;
    },

    // ---- senses ----
    sys(m) {
      sys = m;
    },
    media(m) {
      if (!media || m.artist !== media.artist || m.playing !== media.playing) mediaChanged = true;
      media = m;
    },
    lvl(v, nowMs) {
      lvl = v;
      lvlAt = nowMs;
    },

    // ---- you ----
    drank(nowMs) {
      help.drank(nowMs);
      return memory.drank(new Date(nowMs));
    },
    answer(how, nowMs) {
      return help.answer(how, nowMs);
    },

    /**
     * Think. Call about once a second with the current time (ms) and the weather, if
     * known: { temp, code, line ("−18° and clear"), note (what to bring when you head out) }.
     */
    step(nowMs, weather = null) {
      const now = new Date(nowMs);
      const t = nowMs / 1000;
      const dt = lastT == null ? 1 : Math.max(0, Math.min(5, t - lastT));
      lastT = t;

      const r = activity.feed(sys, media, t);
      const cur = activity.now;
      const artist = media && media.playing && cur.music ? media.artist || null : null;
      memory.tick({ kind: cur.kind, app: cur.app, artist, at: now, dt });

      // a focus stretch that just ended goes to memory (records) and to the reactions
      let ended = activity.takeEndedFocus();
      if (ended) {
        const res = memory.focusEnded(ended, now);
        ended = { ...ended, record: !!(res && res.record && res.prev != null) };
      }

      const today = memory.today(now);
      const routine = memory.routine(now);
      const flow = activity.inFlow(t);
      const focusMins = activity.focusMins(t);
      const focusKind = activity.focus ? Object.entries(activity.focus.kinds).sort((a, b) => b[1] - a[1])[0]?.[0] : null;

      // ---- moments ----
      if (moment && nowMs > moment.until) moment = null;
      if (r.changed || ended || mediaChanged) {
        const m = react.moment({
          nowMs,
          kind: cur.kind,
          from: r.from,
          app: cur.app,
          media: mediaChanged ? media : null,
          endedFocus: ended,
          weatherLine: weather && weather.line ? `${weather.line} out there.` : '',
          today,
          routine,
        });
        // calls and films: hold everything but the "welcome back" kind of moments
        if (m && !(QUIET_KINDS.has(cur.kind) && cur.kind !== 'game')) moment = { ...m, at: nowMs, until: nowMs + m.secs * 1000 };
        else if (m && m.id === 'game-on') moment = { ...m, at: nowMs, until: nowMs + m.secs * 1000 };
      }
      mediaChanged = false;
      if (moment) lastMomentAt = moment.at;

      // the day's recap: when you head off for the night (locking up near your usual end)
      // (and again later if you came back for more)
      if (r.changed && cur.kind === 'away' && nowMs - recapAt > 60 * 60e3) {
        const dm = dayMins(now);
        const end = routine.days >= 3 && routine.end != null ? routine.end - 45 : dayMins(new Date(new Date(nowMs).setHours(22, 0)));
        if (dm >= end) {
          recapAt = nowMs;
          const rc = memory.recap(now);
          moment = { id: 'recap', recap: rc, line: 'Here’s our day!', at: nowMs, until: nowMs + 15 * 60e3, mood: 'happy' };
        }
      }

      // ---- help ----
      const h = help.step({
        nowMs,
        kind: cur.kind,
        changed: r.changed,
        from: r.from,
        focusMins,
        focusKind,
        inFlow: flow,
        sys,
        weather,
        glasses: today.glasses,
        dayActiveMins: today.first != null ? dayMins(now) - today.first : 0,
        endedFocus: ended,
        momentAt: moment ? moment.at : lastMomentAt,
      });
      if (h.note) note = { ...h.note, at: nowMs, until: nowMs + 20 * 60e3 };
      if (note && (nowMs > note.until || cur.kind !== 'away')) note = null;
      ask = help.current;

      // ---- what Drip's doing ----
      const bed = memory.bedtime(now);
      const clock = now.getHours() * 60 + now.getMinutes();
      const past = bed != null ? ((clock - bed + 1440 + 720) % 1440) - 720 : null; // minutes past bedtime
      const late = past != null ? past >= 0 && past < 6 * 60 : now.getHours() >= 23 || now.getHours() < 5;
      const music = !!(media && media.playing && cur.music);
      const loud = nowMs - lvlAt < 1000 ? lvl : 0;
      state = {
        kind: cur.kind,
        label: LABELS[cur.kind],
        app: cur.app,
        appName: cur.app ? appName(cur.app) : '',
        since: cur.since,
        cam: !!cur.cam,
        full: !!cur.full,
        focusMins,
        focusKind,
        flow,
        music,
        media: music ? { title: media.title, artist: media.artist } : null,
        lvl: loud,
        late,
        doing: react.doing(cur.kind, { flow, music, lvl: loud, late }),
        touch: activity.touch,
        switches: activity.switchRate,
        glasses: today.glasses,
      };
      return state;
    },

    /** Lines he might say now, weighted: [[line, weight], ...]. */
    chatter(nowMs) {
      if (!state || (state.doing && state.doing.quiet) || state.flow) return [];
      const now = new Date(nowMs);
      return react.chatter({
        kind: state.kind,
        flow: state.flow,
        music: state.music,
        media: state.media,
        gpu: sys ? sys.gpu || 0 : 0,
        switches: state.switches,
        today: memory.today(now),
        routine: memory.routine(now),
        clock: now.getHours() * 60 + now.getMinutes(),
      });
    },

    /** Everything he knows, for the "What Drip remembers" page. */
    summary(nowMs) {
      const now = new Date(nowMs);
      return {
        today: memory.today(now),
        routine: memory.routine(now),
        bedtime: memory.bedtime(now),
        favourites: memory.favourites(now),
        records: memory.data.records,
        recap: memory.recap(now),
        days: Object.keys(memory.data.days).length,
        since: memory.data.since,
        clockOf,
      };
    },
  };
  return mind;
}
