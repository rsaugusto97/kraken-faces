// The day simulator: a pretend person's day played fast through Drip's real mind and real
// cooler face, to check every reaction and ask. Params:
//   speed=N (sim seconds per real second, default 480)  start=HH:MM (default 08:00)
//   hist=N days of history first (default 10)  day=0..6 (0 = Monday)  seed=N

import { loadSettings } from '../settings.js';
import createPet from '../faces/pet.js';
import { createCare } from '../care.js';
import { createCompanion } from '../companion.js';
import { useFakeWeather } from '../weather.js';
import { sys, setSys } from '../monitor.js';
import { dayStatus } from '../schedule.js';
import { createMind } from '../mind/index.js';
import { createPersona } from '../mind/dayscript.js';
import { KINDS, LABELS } from '../mind/activity.js';

const q = new URLSearchParams(location.search);
const SPEED = Number(q.get('speed') || 480);
const HIST = Number(q.get('hist') ?? 10);
const [sh, sm] = (q.get('start') || '08:00').split(':').map(Number);
useFakeWeather(q.get('sky') || 'clear', Number(q.get('temp') || -18));
const settings = loadSettings();
settings.pet.world = 'aquarium';
settings.pet.sleepFrom = '';
settings.pet.sleepTo = '';

const COLORS = {
  code: '#5ab4ff', write: '#9ad0ff', design: '#c9a2ff', work: '#7ee0c0', read: '#ffe08a', chat: '#ff9fc4', call: '#ff6b8a',
  game: '#ffb14a', watch: '#e86bff', browse: '#8ea3bd', files: '#5d6f88', idle: '#2b3a50', away: '#0f2236',
};

let saved = null;
const mind = createMind({ store: { load: () => saved, save: (d) => (saved = d) } });
const person = createPersona({ seed: Number(q.get('seed') || 11) });
// day 0 = a Monday, a fortnight before the one we watch
const monday = new Date(2026, 11, 7, 4, 0).getTime();
const day = Number(q.get('day') || HIST % 7);
const today = monday + day * 864e5;
let sim = monday + (day - HIST) * 864e5;
const STEP = 2000;
let pending = null;
const feed = [];
const fmt = (ms) => {
  const d = new Date(ms);
  return `${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
};
const weather = { temp: -18, code: 0, line: '−18° and clear', note: 'Bundle up: −18° out there' };
let lastWhat = '';

function tick(ms, log) {
  const { sys: s, media, what } = person.at(ms);
  lastWhat = what;
  mind.sys(s);
  mind.media(media);
  const pm = mind.moment;
  const pa = mind.ask;
  const pn = mind.note;
  mind.step(ms, weather);
  if (!log) {
    // history: answer asks quickly, quietly
    if (mind.ask && mind.ask !== pa) pending = { ask: mind.ask, at: ms + 30e3 };
  } else {
    if (mind.moment && mind.moment !== pm) feed.unshift(['moment', ms, mind.moment.recap ? `${mind.moment.line} ${recapText(mind.moment.recap)}` : mind.moment.line]);
    if (mind.ask && mind.ask !== pa) {
      feed.unshift(['ask', ms, `Asks: ${mind.ask.text}`]);
      pending = { ask: mind.ask, at: ms + (20 + Math.random() * 50) * 1000 };
    }
    if (mind.note && mind.note !== pn) feed.unshift(['note', ms, `As you head out: ${mind.note.text}`]);
  }
  if (pending && ms >= pending.at) {
    if (mind.ask && mind.ask.id === pending.ask.id) {
      const r = person.respond(pending.ask, ms);
      if (r.drink) mind.drank(ms);
      else if (r.answer) mind.answer(r.answer, ms);
      if (log) feed.unshift(['ans', ms, r.drink ? 'You: *drinks a glass*' : r.away ? `You: take a ${Math.round(r.away)} min break` : r.answer === 'snoozed' ? 'You: later…' : r.answer === 'ignored' ? 'You: (wave it off)' : 'You: ok']);
    }
    pending = null;
  }
  if (person.drinksAlone(ms, what)) mind.drank(ms);
  if (feed.length > 40) feed.length = 40;
}
const hm = (x) => {
  const m = Math.round(x);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`;
};
function recapText(r) {
  const top = r.kinds.slice(0, 3).map((k) => `${hm(k.mins)} ${LABELS[k.kind].toLowerCase()}`).join(', ');
  return `(${top}; ${r.glasses} glasses, ${r.breaks} breaks, longest stretch ${hm(r.longest)})`;
}

// play the history fast, then the day up to the start time
const startAt = new Date(today);
startAt.setHours(sh, sm, 0, 0);
for (; sim < startAt.getTime(); sim += STEP) tick(sim, false);
feed.length = 0;

// ---- drawing ----
const pet = createPet();
const care = createCare();
const companion = createCompanion();
const cooler = document.getElementById('cooler');
const cg = cooler.getContext('2d');
const tl = document.getElementById('tl');
const $ = (id) => document.getElementById(id);
$('legend').innerHTML = KINDS.filter((k) => k !== 'files').map((k) => `<span><i style="background:${COLORS[k]}"></i>${LABELS[k]}</span>`).join('');
let t = 0;
let last = performance.now();
let acc = 0;
let started = false;

function drawTimeline() {
  const W = tl.clientWidth;
  const H = tl.clientHeight;
  if (tl.width !== W * 2) {
    tl.width = W * 2;
    tl.height = H * 2;
  }
  const g = tl.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, W, H);
  const days = Object.values(mind.memory.data.days).slice(-8);
  const rowH = (H - 16) / Math.max(days.length, 1);
  days.forEach((d, i) => {
    const y = i * rowH;
    for (let s = 0; s < 288; s++) {
      const k = mind.memory.KIND_OF[d.act[s]];
      if (!k) continue;
      g.fillStyle = COLORS[k];
      g.fillRect((s / 288) * W, y + 1, W / 288 + 0.6, rowH - 3);
    }
    for (const m of d.water) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc((m / 1440) * W, y + rowH / 2, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  });
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.font = '700 11px Nunito';
  for (let h = 4; h <= 28; h += 4) g.fillText(`${((h % 24) + 11) % 12 + 1}${h % 24 >= 12 ? 'p' : 'a'}`, ((h - 4) / 24) * W - 8, H - 2);
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  t += dt;
  acc += dt * SPEED * 1000;
  while (acc >= STEP) {
    acc -= STEP;
    sim += STEP;
    tick(sim, true);
  }
  const date = new Date(sim);
  const st = mind.state;
  setSys({ cpuLoad: 0.2, ramPct: 0.45, idleSeconds: 0 });
  const env = { settings, sys, dt, t, now: date, kraken: true, dayStatus: dayStatus(settings.day, date) };
  env.companion = { ...companion.step(env), moment: null };
  env.care = care.step(env);
  env.doing = st.kind === 'away' || st.kind === 'idle' ? null : { ...st.doing, touch: st.touch, bop: st.music ? 0.2 + 0.3 * Math.max(0, Math.sin(t * 7.4)) ** 6 : undefined };
  env.ask = mind.ask;
  env.mindMoment = mind.moment && !mind.moment.recap ? mind.moment : null;
  env.mindChatter = mind.chatter(sim);
  if (st.kind === 'away') env.away = { gone: true, note: 'Waiting for you at home', sub: 'Pottering about', line: mind.note ? mind.note.text : '' };
  cg.setTransform(1, 0, 0, 1, 0, 0);
  pet.render(cg, env);

  $('clock').textContent = fmt(sim);
  $('you').textContent = `${date.toLocaleDateString('en-CA', { weekday: 'long' })} · ${SPEED}× speed`;
  $('kind').textContent = st.label;
  $('kindsub').innerHTML = [st.appName && st.kind !== 'away' ? `in <b>${st.appName}</b>` : '', st.music && st.media ? `♪ ${st.media.artist}` : '', st.focusMins >= 1 ? `focused ${hm(st.focusMins)}${st.flow ? ' · <b>in flow</b>' : ''}` : ''].filter(Boolean).join(' · ') || '&nbsp;';
  $('drip').textContent = st.kind === 'away' ? 'At home on the reef' : st.doing.text;
  $('dripsub').innerHTML = `${st.glasses} glass${st.glasses === 1 ? '' : 'es'} today${mind.ask ? ` · <span class="ask">asking: ${mind.ask.type}</span>` : ''}`;
  $('feed').innerHTML = feed.slice(0, 9).map(([c, ms, text]) => `<div class="${c}"><span>${fmt(ms)}</span>${text}</div>`).join('');
  if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) {
    drawTimeline();
    const s = mind.summary(sim);
    const r = s.routine;
    const clk = (dm) => (dm == null ? '—' : fmt(new Date(2026, 0, 1, 4, 0).getTime() + dm * 60e3));
    const fav = s.favourites;
    $('learned').innerHTML = [
      `Usual start <b>${clk(r.start)}</b> · lunch <b>${r.lunch ? clk(r.lunch.at) : '—'}</b> for ${r.lunch ? Math.round(r.lunch.mins) : '—'} min · bedtime <b>${clk(r.end)}</b> <span style="opacity:.6">(from ${r.days} similar days)</span>`,
      `Favourites: <b>${fav.apps.slice(0, 4).map((a) => a.name.replace('.exe', '')).join(', ')}</b> · music: <b>${fav.artists.slice(0, 3).map((a) => a.name).join(', ')}</b>`,
      `Records: longest focus <b>${s.records.focus ? hm(s.records.focus.mins) : '—'}</b> · most water <b>${s.records.water ? s.records.water.n : '—'}</b> glasses · water every ~<b>${r.waterGap ? Math.round(r.waterGap) : '—'}</b> min on a good day`,
    ].join('<br>');
  }
  if (!started) {
    started = true;
    window.__ready = true;
  }
  requestAnimationFrame(frame);
}
window.__mock = {
  advance(secs) {
    // jump the simulation ahead quickly (for screenshots)
    const until = sim + secs * 1000;
    while (sim < until) {
      sim += STEP;
      tick(sim, true);
    }
    return { at: fmt(sim), kind: mind.state.kind };
  },
};
document.fonts.load('900 20px Nunito').finally(() => requestAnimationFrame(frame));
