// Runs Drip's mind through a pretend week (2 s steps) and prints what he did and learned.
// node tools/mind-test.mjs [days] [verboseDay]
import { createMind } from '../js/mind/index.js';
import { createPersona } from '../js/mind/dayscript.js';

const DAYS = Number(process.argv[2] || 10);
const VERBOSE = process.argv[3] != null ? Number(process.argv[3]) : DAYS - 1;
let saved = null;
const mind = createMind({ store: { load: () => saved, save: (d) => (saved = d) } });
const person = createPersona({ seed: 11 });
const start = new Date(2026, 11, 7, 4, 0).getTime(); // Monday 4 AM
const STEP = 2000;
const fmt = (ms) => new Date(ms).toTimeString().slice(0, 8);
const log = [];
let pending = null;
const weather = { temp: -18, code: 0, line: '−18° and clear', note: 'Bundle up: −18° and windy out there' };
const counts = {};
for (let ms = start; ms < start + DAYS * 864e5; ms += STEP) {
  const day = Math.floor((ms - start) / 864e5);
  const v = day === VERBOSE;
  const { sys, media, what } = person.at(ms);
  mind.sys(sys);
  mind.media(media);
  const prevMoment = mind.moment;
  const prevKind = mind.state.kind;
  const prevAsk = mind.ask;
  const st = mind.step(ms, weather);
  if (v && st.kind !== prevKind) log.push(`${fmt(ms)}  ${st.label.padEnd(18)} ${st.appName}${st.music ? '  ♪ ' + st.media.artist : ''}`);
  if (mind.moment && mind.moment !== prevMoment && mind.moment.at === ms) {
    counts['moment:' + mind.moment.id] = (counts['moment:' + mind.moment.id] || 0) + 1;
    if (v) log.push(`${fmt(ms)}    💬 ${mind.moment.line}${mind.moment.recap ? ' ' + JSON.stringify(mind.moment.recap) : ''}`);
  }
  if (mind.note && mind.note.at === ms && v) log.push(`${fmt(ms)}    🧥 ${mind.note.text}`);
  const ask = mind.ask;
  if (ask && ask !== prevAsk) {
    counts['ask:' + ask.type] = (counts['ask:' + ask.type] || 0) + 1;
    if (v) log.push(`${fmt(ms)}    ❓ [${ask.type}] ${ask.text}`);
    pending = { ask, at: ms + 15000 + Math.random() * 40000 };
  }
  if (pending && ms >= pending.at) {
    if (mind.ask && mind.ask.id === pending.ask.id) {
      const res = person.respond(pending.ask, ms);
      if (res.drink) mind.drank(ms);
      else if (res.answer) mind.answer(res.answer, ms);
      if (v) log.push(`${fmt(ms)}      → ${JSON.stringify(res)}`);
    }
    pending = null;
  }
  if (person.drinksAlone(ms, what)) mind.drank(ms);
}
console.log(log.join('\n'));
const end = start + DAYS * 864e5 - 3600e3;
const s = mind.summary(end);
const clk = (dm) => (dm == null ? '-' : `${String(Math.floor(s.clockOf(Math.round(dm)) / 60)).padStart(2, '0')}:${String(s.clockOf(Math.round(dm)) % 60).padStart(2, '0')}`);
console.log('\nCOUNTS', counts);
const r = s.routine;
console.log('ROUTINE days', r.days, 'start', clk(r.start), '±', r.startSpread, 'end', clk(r.end), 'lunch', r.lunch && clk(r.lunch.at), r.lunch && r.lunch.mins, 'water', r.water, 'gap', r.waterGap, 'breaks', r.breaks, 'focus', r.focus);
console.log('USUAL', r.usual.map((k, h) => (k ? `${h}:${k}` : '')).filter(Boolean).join(' '));
console.log('BEDTIME', s.bedtime != null ? `${Math.floor(s.bedtime / 60)}:${String(s.bedtime % 60).padStart(2, '0')}` : null);
console.log('FAVS', JSON.stringify(s.favourites));
console.log('RECORDS', JSON.stringify(s.records));
console.log('HELP water by hour', JSON.stringify(saved.help.water?.hours.map((h, i) => (h[0] ? `${i}:${h.join('/')}` : '')).filter(Boolean)));
console.log('SIZE', (JSON.stringify(saved).length / 1024).toFixed(1), 'KB for', Object.keys(saved.days).length, 'days');
const titles = JSON.stringify(saved).match(/Visual Studio Code|GitHub - Google|Inbox|Digital Love/g);
console.log('TITLES STORED?', titles || 'none');
const last = Object.values(saved.days).at(-2);
console.log('TIMELINE', last.date, last.act.replace(/\./g, ' ').match(/.{1,48}/g).map((l, i) => `${String(4 + i * 4).padStart(2)}h ${l}`).join('\n         '));
