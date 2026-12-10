// memory.html: what Drip has learned about your days, and your controls over it.
// In the app it talks to the brain over the hub; opened on its own it shows a made-up
// fortnight so the page can be previewed.

import { connectHub, servedByApp } from './hub.js';
import { createMemory, clockOf } from './mind/memory.js';
import { KINDS, LABELS, appKind, appName } from './mind/activity.js';
import { loadSettings, saveSettings } from './settings.js';
import { miniDrip } from './ui.js';

const COLORS = {
  code: '#5ab4ff', write: '#9ad0ff', design: '#c9a2ff', work: '#7ee0c0', read: '#ffe08a', chat: '#ff9fc4', call: '#ff6b8a',
  game: '#ffb14a', watch: '#e86bff', browse: '#8ea3bd', files: '#5d6f88', idle: '#2b3a50', away: '#0f2236',
};
const CHOICES = ['code', 'write', 'design', 'work', 'read', 'chat', 'call', 'game', 'watch', 'browse', 'files'];
const $ = (id) => document.getElementById(id);
const hm = (x) => {
  const m = Math.round(x);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`;
};
const clock = (mins) => {
  if (mins == null) return '—';
  const m = Math.round(mins) % 1440;
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let data = null;
let hub = null;
const live = servedByApp() && !new URLSearchParams(location.search).has('demo');
let now = new Date();

function send(msg) {
  if (live && hub) hub.send(msg);
  else {
    // preview: apply it here
    const mem = createMemory({ load: () => data });
    if (msg.op === 'label') mem.setLabel(msg.exe, msg.kind || null);
    if (msg.op === 'forget') mem.forgetApp(msg.exe);
    if (msg.op === 'unforget') mem.data.forgotten = mem.data.forgotten.filter((x) => x !== msg.exe);
    if (msg.op === 'erase') mem.erase();
    data = mem.data;
    render();
  }
}

function render() {
  if (!data) return;
  const mem = createMemory({ load: () => data });
  const days = Object.keys(data.days).length;
  const r = mem.routine(now);
  const fav = mem.favourites(now);
  const since = data.since ? new Date(data.since + 'T12:00').toLocaleDateString('en-CA', { month: 'long', day: 'numeric' }) : null;
  $('lead').innerHTML = `${since ? `Since ${since}, ${days} day${days === 1 ? '' : 's'}. ` : ''}Everything stays on this PC. He keeps which kind of thing you were doing, which programs, and when you drank water and took breaks. He never keeps window titles, web pages, song names or anything you type.`;

  // ---- timeline: the last 14 days ----
  const tl = $('tl');
  const keys = Object.keys(data.days).sort().slice(-14);
  const W = tl.clientWidth;
  const rowH = 20;
  const H = keys.length * rowH + 26;
  tl.style.height = `${H}px`;
  tl.width = W * 2;
  tl.height = H * 2;
  const g = tl.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  const left = 64;
  const span = W - left - 6;
  g.font = '800 12px Nunito';
  keys.forEach((k, i) => {
    const d = data.days[k];
    const y = i * rowH;
    const date = new Date(k + 'T12:00');
    g.fillStyle = '#9fb3cc';
    g.fillText(date.toLocaleDateString('en-CA', { weekday: 'short', day: 'numeric' }), 0, y + 14);
    g.fillStyle = 'rgba(255,255,255,0.03)';
    g.fillRect(left, y + 2, span, rowH - 4);
    for (let s = 0; s < 288; s++) {
      const kind = mem.KIND_OF[d.act[s]];
      if (!kind || kind === 'away') continue;
      g.fillStyle = COLORS[kind];
      g.fillRect(left + (s / 288) * span, y + 3, span / 288 + 0.5, rowH - 6);
    }
    for (const m of d.water) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(left + (m / 1440) * span, y + rowH / 2, 2.6, 0, Math.PI * 2);
      g.fill();
    }
  });
  g.fillStyle = '#9fb3cc';
  for (let h = 4; h <= 28; h += 2) {
    const x = left + ((h - 4) / 24) * span;
    g.fillText(h % 24 === 12 ? 'noon' : h % 24 === 0 ? '12a' : `${((h % 24) + 11) % 12 + 1}${h % 24 >= 12 ? 'p' : 'a'}`, x - 8, H - 6);
  }
  $('legend').innerHTML = KINDS.filter((k) => k !== 'away' && k !== 'files').map((k) => `<span><i style="background:${COLORS[k]}"></i>${LABELS[k]}</span>`).join('') + '<span><i style="background:#fff;border-radius:50%"></i>A glass of water</span>';

  // ---- usual day ----
  const st = (v, label) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`;
  $('usual').innerHTML = [
    st(r.start != null ? clock(clockOf(r.start)) : '—', `You usually start${r.startSpread != null ? ` (give or take ${Math.round(r.startSpread / 2)} min)` : ''}`),
    st(r.lunch ? clock(clockOf(r.lunch.at)) : '—', r.lunch ? `Lunch, for about ${Math.round(r.lunch.mins)} min` : 'Lunch (not sure yet)'),
    st(r.end != null ? clock(clockOf(r.end)) : '—', 'Bedtime, so he winds you down then'),
    st(r.water != null ? `${r.water} glasses` : '—', r.waterGap ? `A day, about every ${Math.round(r.waterGap)} min` : 'Water a day'),
    st(r.breaks != null ? `${r.breaks}` : '—', 'Breaks on a usual day'),
    st(r.focus != null ? hm(r.focus) : '—', 'Deep work on a usual day'),
  ].join('');
  const usual = r.usual.map((k, h) => (k ? [h, k] : null)).filter(Boolean);
  const runs = [];
  for (const [h, k] of usual) {
    const lastRun = runs[runs.length - 1];
    if (lastRun && lastRun.k === k && lastRun.to === h) lastRun.to = h + 1;
    else runs.push({ k, from: h, to: h + 1 });
  }
  $('usualNote').textContent = r.days
    ? `From ${r.days} similar day${r.days === 1 ? '' : 's'}. Usually: ${runs.map((x) => `${LABELS[x.k].toLowerCase()} ${clock(x.from * 60).replace(':00', '')}–${clock((x.to % 24) * 60).replace(':00', '')}`).join(', ') || 'still learning'}.`
    : 'He needs a few days to learn your rhythm.';

  // ---- favourites and records ----
  const li = (a, b) => `<div><span>${a}</span><span>${b}</span></div>`;
  $('favs').innerHTML = [
    ...fav.apps.slice(0, 5).map((a) => li(esc(appName(a.name)), hm(a.mins))),
    ...fav.artists.slice(0, 3).map((a) => li(`♪ ${esc(a.name)}`, hm(a.mins))),
  ].join('') || '<div><span>Nothing yet</span><span></span></div>';
  const rec = data.records || {};
  $('records').innerHTML = [
    li('Longest focus stretch', rec.focus ? `${hm(rec.focus.mins)} · ${new Date(rec.focus.date + 'T12:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}` : '—'),
    li('Most water in a day', rec.water ? `${rec.water.n} glasses · ${new Date(rec.water.date + 'T12:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}` : '—'),
    li('Earliest start', bestOf(data, (d) => d.first, Math.min)),
    li('Latest night', bestOf(data, (d) => d.last, Math.max)),
  ].join('');

  // ---- programs ----
  const totals = {};
  for (const k of Object.keys(data.days).sort().slice(-14)) for (const [exe, s] of Object.entries(data.days[k].apps)) totals[exe] = (totals[exe] || 0) + s;
  const labels = data.labels || {};
  $('apps').innerHTML = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([exe, s]) => {
      const builtIn = appKind(exe);
      const def = builtIn === 'browser' ? 'browse' : builtIn === 'music' ? 'files' : builtIn;
      const cur = labels[exe] || '';
      const opts = [`<option value="">${def ? `${LABELS[def]} (automatic)` : 'Automatic'}</option>`, ...CHOICES.map((k) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${LABELS[k]}</option>`)].join('');
      return `<tr><td>${esc(appName(exe))}<small>${esc(exe)}</small></td><td class="n">${hm(s / 60)}</td><td><select data-exe="${esc(exe)}">${opts}</select></td><td><button data-forget="${esc(exe)}">Forget</button></td></tr>`;
    })
    .join('');
  const gone = data.forgotten || [];
  $('forgotten').innerHTML = gone.length
    ? `Not counted: ${gone.map((x) => `${esc(appName(x))} <button data-unforget="${esc(x)}">Count again</button>`).join(' ')}`
    : 'Pick what a program counts as if he gets it wrong, and he’ll treat it that way from now on (a browser is judged by the page you’re on).';
}

function bestOf(d, f, pick) {
  const vals = Object.values(d.days).map(f).filter((x) => x != null);
  return vals.length ? clock(clockOf(pick(...vals))) : '—';
}

// ---- how he helps (settings) ----
let settings = loadSettings();
function renderHelp() {
  const h = settings.help;
  const sw = (key, title, sub) => `<div class="row"><div>${title}<small>${sub}</small></div><label class="switch"><input type="checkbox" data-help="${key}" ${h[key] ? 'checked' : ''}><span></span></label></div>`;
  $('help').innerHTML = [
    sw('water', 'Water reminders', 'At a natural pause, spaced to your own rhythm.'),
    `<div class="row"><div>Daily water goal<small>Glasses a day.</small></div><input type="number" min="1" max="20" id="goal" value="${settings.pet.waterGoal}"></div>`,
    sw('breaks', 'Break reminders', `After about ${h.breakAfter} minutes of focus without a break.`),
    `<div class="row"><div>Break after<small>Minutes of focus.</small></div><input type="number" min="30" max="240" step="5" id="breakAfter" value="${h.breakAfter}"></div>`,
    sw('eyes', 'Rest your eyes (20-20-20)', 'Every 20 minutes, look at something far away for 20 seconds.'),
    sw('windDown', 'Wind down at bedtime', 'Half an hour before the bedtime he’s learned, and once more if you’re up late.'),
    sw('leaving', 'Heads-up as you head out', 'What it’s like outside when you lock the PC at lunch or the end of the day.'),
    `<div class="row"><div>Quiet hours<small>No reminders at all in this window.</small></div><div><input type="time" id="qf" value="${h.quietFrom}"> to <input type="time" id="qt" value="${h.quietTo}"></div></div>`,
  ].join('');
}
function saveHelp() {
  saveSettings(settings);
  if (live && hub) hub.send({ t: 'settings', settings });
}
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.help) settings.help[el.dataset.help] = el.checked;
  else if (el.id === 'goal') settings.pet.waterGoal = Math.max(1, Math.min(20, Number(el.value) || 8));
  else if (el.id === 'breakAfter') settings.help.breakAfter = Math.max(30, Math.min(240, Number(el.value) || 90));
  else if (el.id === 'qf') settings.help.quietFrom = el.value;
  else if (el.id === 'qt') settings.help.quietTo = el.value;
  else if (el.dataset.exe) return send({ t: 'mind', op: 'label', exe: el.dataset.exe, kind: el.value || null });
  else return;
  saveHelp();
  renderHelp();
});
let armed = 0;
document.addEventListener('click', (e) => {
  const el = e.target;
  if (el.dataset.forget) send({ t: 'mind', op: 'forget', exe: el.dataset.forget });
  if (el.dataset.unforget) send({ t: 'mind', op: 'unforget', exe: el.dataset.unforget });
  if (el.id === 'erase') {
    // two clicks, so it can't happen by accident
    if (Date.now() - armed < 4000) {
      send({ t: 'mind', op: 'erase' });
      armed = 0;
      el.classList.remove('armed');
      el.textContent = 'Forget everything';
    } else {
      armed = Date.now();
      el.classList.add('armed');
      el.textContent = 'Click again to erase';
      setTimeout(() => {
        el.classList.remove('armed');
        el.textContent = 'Forget everything';
      }, 4000);
    }
  }
});

// ---- Drip's face in the corner ----
function face() {
  const c = $('face');
  const g = c.getContext('2d');
  const t = performance.now() / 1000;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  try {
    miniDrip(g, 88, 104 + Math.sin(t * 1.6) * 4, 3.1);
  } catch {
    /* no face, no problem */
  }
  requestAnimationFrame(face);
}

async function start() {
  renderHelp();
  if (live) {
    hub = connectHub();
    hub.on('mindData', (m) => {
      data = m.data;
      now = new Date(m.at || Date.now());
      render();
    });
    hub.on('open', () => hub.send({ t: 'mind', op: 'get' }));
    try {
      const r = await fetch('/memory');
      if (r.ok && !data) {
        data = await r.json();
        render();
      }
    } catch {
      /* the brain will answer */
    }
  } else {
    // preview: a pretend fortnight
    const { createMind } = await import('./mind/index.js');
    const { createPersona } = await import('./mind/dayscript.js');
    let saved = null;
    const mind = createMind({ store: { load: () => saved, save: (d) => (saved = d) } });
    const person = createPersona({ seed: 11 });
    const start = new Date(2026, 11, 7, 4, 0).getTime();
    const end = start + 12 * 864e5 + 15 * 3600e3;
    for (let ms = start; ms < end; ms += 3000) {
      const { sys, media, what } = person.at(ms);
      mind.sys(sys);
      mind.media(media);
      mind.step(ms);
      if (mind.ask && Math.random() < 0.02) {
        const r = person.respond(mind.ask, ms);
        if (r.drink) mind.drank(ms);
        else if (r.answer) mind.answer(r.answer, ms);
      }
      if (person.drinksAlone(ms, what)) mind.drank(ms);
    }
    mind.memory.setLabel('discord.exe', 'chat');
    data = mind.memory.export();
    now = new Date(end);
    render();
  }
  window.__ready = true;
}
document.fonts.load('900 20px Nunito').finally(() => {
  start();
  face();
});
addEventListener('resize', render);
