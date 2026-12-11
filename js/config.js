// Settings page: binds the form to the settings object, saves on every change,
// and runs a live preview with fake (or pinned) PC data.

import { FACES, displayLink, loadSettings, normalize, onSettingsChanged, saveSettings, storeSettings } from './settings.js';
import { connectHub, servedByApp, HUB_PORT } from './hub.js';
import { demoPins, startDemo } from './monitor.js';
import { createEngine } from './engine.js';
import { PALETTES } from './faces/lava.js';
import { searchPlaces } from './weather.js';
import { fmtClock } from './util.js';
import { OUTFITS, readCare, unlockedBy } from './care.js';

const $ = (id) => document.getElementById(id);
const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
function setPath(obj, path, v) {
  const ks = path.split('.');
  const last = ks.pop();
  ks.reduce((o, k) => o[k], obj)[last] = v;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function initConfig() {
  $('config').hidden = false;
  let s = loadSettings();
  let previewFace = s.face;
  let offsetHours = 0;
  let petDemo = null; // preview-only: snow, water, holidays, …
  const inApp = servedByApp();
  const hub = inApp ? connectHub() : null;

  // ---- build dynamic controls ----
  $('faceGrid').innerHTML = FACES.map(
    (f) => `<label class="face-card"><input type="radio" name="face" value="${f.id}" data-bind="face" />
      <span class="inner"><strong>${esc(f.name)}</strong><small>${esc(f.blurb)}</small></span></label>`,
  ).join('');
  $('rotateFaces').innerHTML = FACES.map(
    (f) => `<label class="chip"><input type="checkbox" data-list="rotateFaces" value="${f.id}" /><span>${esc(f.name)}</span></label>`,
  ).join('');
  const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
  $('dayChips').innerHTML = DAYS.map(
    ([v, n]) => `<label class="chip"><input type="checkbox" data-list="day.days" data-num value="${v}" /><span>${n}</span></label>`,
  ).join('');
  $('paletteSelect').innerHTML = Object.entries(PALETTES)
    .map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`)
    .join('');
  $('previewTabs').innerHTML = FACES.map(
    (f) => `<button type="button" role="tab" data-face="${f.id}">${esc({ lava: 'Lava', porthole: 'Weather', day: 'Day', pet: 'Pet' }[f.id])}</button>`,
  ).join('');

  // ---- preview ----
  createEngine($('preview'), {
    getSettings: () => ({ ...s, face: previewFace, rotate: false, _demo: previewFace === 'pet' ? petDemo : null }),
    timeOffset: () => offsetHours * 3600 * 1000,
  });
  const setPreview = (id) => {
    previewFace = id;
    document.querySelectorAll('#previewTabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.face === id)));
  };
  $('previewTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-face]');
    if (b) setPreview(b.dataset.face);
  });
  document.querySelectorAll('.card[data-face]').forEach((card) => {
    card.addEventListener('focusin', () => setPreview(card.dataset.face));
  });
  setPreview(previewFace);

  // ---- form <-> settings ----
  function refresh() {
    document.querySelectorAll('[data-bind]').forEach((el) => {
      const v = getPath(s, el.dataset.bind);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.type === 'radio') el.checked = String(v) === el.value;
      else if (document.activeElement !== el) el.value = v ?? '';
    });
    document.querySelectorAll('[data-list]').forEach((el) => {
      const list = getPath(s, el.dataset.list) || [];
      const val = 'num' in el.dataset ? Number(el.value) : el.value;
      el.checked = list.includes(val);
    });
    const range = s.lava.ranges[s.lava.sensor];
    if (document.activeElement !== $('rangeLo')) $('rangeLo').value = range[0];
    if (document.activeElement !== $('rangeHi')) $('rangeHi').value = range[1];
    $('rotateOpts').classList.toggle('off', !s.rotate);
    if (document.activeElement !== $('zoomRange')) $('zoomRange').value = Math.round((s.zoom || 1) * 100);
    $('zoomOut').textContent = `${Math.round((s.zoom || 1) * 100)}%`;
    $('placeNow').textContent = s.weather.lat != null ? s.weather.place || `${s.weather.lat.toFixed(2)}, ${s.weather.lon.toFixed(2)}` : 'Not set';
    $('camLink').value = inApp ? `http://127.0.0.1:${HUB_PORT}/` : displayLink(s);
    refreshPet();
  }

  // ---- Drip: outfits, streak, birthday ----
  function refreshPet() {
    const care = readCare(); // only there when this page shares storage with the cooler (inside CAM)
    const best = care ? care.best : 0;
    const have = new Set(unlockedBy(best).map((o) => o.id));
    const opts = [['auto', 'Newest unlocked'], ['none', 'No hat'],
      ...OUTFITS.map((o) => [o.id, have.has(o.id) ? o.name : `${o.name} · unlocks at a ${o.days}-day streak`])];
    const sel = $('outfitSelect');
    const html = opts.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
    if (sel.dataset.html !== html) {
      sel.innerHTML = html;
      sel.dataset.html = html;
    }
    sel.value = s.pet.outfit;
    if (care && (care.best || care.duty)) {
      const next = OUTFITS.find((o) => o.days > best);
      $('dripStatus').innerHTML = `Streak: <strong>${care.streak} day${care.streak === 1 ? '' : 's'}</strong> · best ${best}` +
        (next ? ` · next outfit: ${esc(next.name)} at ${next.days} days` : ' · every outfit unlocked!');
    } else {
      $('dripStatus').textContent = 'Drip keeps your streak on the cooler. Open these settings from CAM to see it here. Locked outfits still show in the preview.';
    }
    if (document.activeElement !== $('petBirthday')) $('petBirthday').value = s.pet.birthday ? `2000-${s.pet.birthday}` : '';
  }
  $('petBirthday').addEventListener('change', () => {
    const v = $('petBirthday').value;
    s.pet.birthday = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.slice(5) : '';
    commit();
  });
  $('clearBirthday').addEventListener('click', () => {
    s.pet.birthday = '';
    commit();
  });
  const DEMOS = [['', 'Normal'], ['tired', 'Needs a break'], ['water', 'Water time'], ['unlock', 'New outfit'], ['snow', 'Snow day'],
    ['birthday', 'Birthday'], ['newyear', 'New Year'], ['valentine', 'Valentine’s'], ['easter', 'Easter'], ['halloween', 'Halloween'], ['christmas', 'Christmas']];
  $('petDemos').innerHTML = DEMOS.map(([k, n]) => `<button type="button" class="demo" data-demo="${k}" aria-pressed="${k === ''}">${esc(n)}</button>`).join('');
  $('petDemos').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-demo]');
    if (!b) return;
    petDemo = b.dataset.demo || null;
    document.querySelectorAll('#petDemos button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    setPreview('pet');
  });
  // Browser idle detection lets Drip see real breaks; it needs a click to allow.
  if ('IdleDetector' in window) {
    $('idleRow').hidden = false;
    $('idleBtn').addEventListener('click', async () => {
      try {
        const r = await window.IdleDetector.requestPermission();
        $('idleOut').textContent = r === 'granted' ? 'Allowed.' : 'Not allowed. Drip will guess from your PC instead.';
      } catch {
        $('idleOut').textContent = 'Not available here. Drip will guess from your PC instead.';
      }
    });
  }

  // The Drip app: settings go to Drip's brain and the cooler through its hub.
  if (hub) {
    $('appNoApp').hidden = true;
    $('appYes').hidden = false;
    hub.on('settings', (m) => {
      const n = m.settings && normalize(m.settings);
      if (n && n.updated > s.updated) {
        Object.assign(s, n);
        storeSettings(s);
        refresh();
      }
    });
    hub.on('world', (m) => {
      const c = m.care || {};
      const where = m.where === 'cooler' ? 'on your cooler' : `on your desktop${m.activity ? `, ${m.activity.text.toLowerCase()}` : ''}`;
      $('appStatus').textContent = `Drip is ${where}. Water today: ${c.glasses ?? 0} of ${c.goal ?? 8}.`;
    });
  }

  function commit() {
    saveSettings(s);
    if (hub) hub.send({ t: 'settings', settings: s });
    refresh();
  }

  document.querySelectorAll('[data-bind]').forEach((el) => {
    const path = el.dataset.bind;
    const handler = () => {
      if (el.type === 'checkbox') setPath(s, path, el.checked);
      else if (el.type === 'radio') {
        if (!el.checked) return;
        setPath(s, path, el.value);
        if (path === 'face') setPreview(el.value);
      } else if (el.type === 'number' || 'num' in el.dataset) {
        const n = Number(el.value);
        if (el.value === '' || !Number.isFinite(n)) return;
        setPath(s, path, n);
      } else setPath(s, path, el.value);
      commit();
    };
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio' ? 'change' : 'input', handler);
  });

  document.querySelectorAll('[data-list]').forEach((el) => {
    el.addEventListener('change', () => {
      const path = el.dataset.list;
      const all = [...document.querySelectorAll(`[data-list="${path}"]`)];
      const vals = all.filter((x) => x.checked).map((x) => ('num' in x.dataset ? Number(x.value) : x.value));
      setPath(s, path, vals);
      commit();
    });
  });

  const rangeInput = (i) => () => {
    const el = i === 0 ? $('rangeLo') : $('rangeHi');
    const n = Number(el.value);
    if (el.value === '' || !Number.isFinite(n)) return;
    const r = [...s.lava.ranges[s.lava.sensor]];
    r[i] = n;
    s.lava.ranges[s.lava.sensor] = r;
    commit();
  };
  $('zoomRange').addEventListener('input', () => {
    s.zoom = Number($('zoomRange').value) / 100;
    commit();
  });
  $('rangeLo').addEventListener('input', rangeInput(0));
  $('rangeHi').addEventListener('input', rangeInput(1));

  // ---- weather location ----
  const results = $('placeResults');
  const choose = (p) => {
    s.weather = { lat: p.lat, lon: p.lon, place: p.label };
    results.innerHTML = '';
    $('placeQuery').value = '';
    commit();
  };
  $('placeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('placeQuery').value.trim();
    if (!q) return;
    results.innerHTML = '<li class="msg">Searching…</li>';
    try {
      const found = await searchPlaces(q);
      if (!found.length) {
        results.innerHTML = '<li class="msg">No places found. Try a nearby city.</li>';
        return;
      }
      results.innerHTML = found.map((p, i) => `<li><button type="button" data-i="${i}">${esc(p.label)}</button></li>`).join('');
      results.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => choose(found[+b.dataset.i])));
    } catch {
      results.innerHTML = '<li class="msg">Couldn’t reach the weather service. Check your connection and try again.</li>';
    }
  });
  $('geoBtn').addEventListener('click', () => {
    if (!navigator.geolocation) {
      results.innerHTML = '<li class="msg">Location isn’t available here. Search for your city instead.</li>';
      return;
    }
    results.innerHTML = '<li class="msg">Finding you…</li>';
    navigator.geolocation.getCurrentPosition(
      (pos) => choose({ lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3), label: 'My location' }),
      () => {
        results.innerHTML = '<li class="msg">Couldn’t get your location. Search for your city instead.</li>';
      },
      { timeout: 10000 },
    );
  });

  // ---- link ----
  $('copyLink').addEventListener('click', async () => {
    const input = $('camLink');
    try {
      await navigator.clipboard.writeText(input.value);
    } catch {
      input.select();
      document.execCommand('copy');
    }
    $('copyLink').textContent = 'Copied';
    setTimeout(() => ($('copyLink').textContent = 'Copy'), 1500);
  });

  // ---- preview simulators ----
  const sim = (id, outId, auto, apply, fmt) => {
    const el = $(id);
    const update = () => {
      const v = Number(el.value);
      const isAuto = v <= auto;
      apply(isAuto ? null : v);
      $(outId).textContent = isAuto ? 'auto' : fmt(v);
      if (startDemo.poke) startDemo.poke();
    };
    el.addEventListener('input', update);
  };
  sim('simTemp', 'simTempOut', 29, (v) => (demoPins.cpuTemp = v), (v) => `${v}°C`);
  sim('simLoad', 'simLoadOut', -1, (v) => (demoPins.cpuLoad = v == null ? null : v / 100), (v) => `${v}%`);
  sim('simGpu', 'simGpuOut', -1, (v) => (demoPins.gpuLoad = v == null ? null : v / 100), (v) => `${v}%`);
  $('simTime').addEventListener('input', () => {
    offsetHours = Number($('simTime').value);
    const d = new Date(Date.now() + offsetHours * 3600 * 1000);
    $('simTimeOut').textContent = offsetHours === 0 ? 'now' : `${offsetHours > 0 ? '+' : ''}${offsetHours}h · ${fmtClock(d, s.clock24)}`;
  });

  onSettingsChanged(
    () => s,
    (next) => {
      s = next;
      refresh();
    },
  );
  refresh();
}
