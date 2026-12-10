// desk.html: Drip's desktop home, shown by the Drip app behind your desktop icons.
// Open it in a browser to preview (it runs on its own when the app isn't there).

import { loadSettings, normalize, onSettingsChanged, storeSettings } from './settings.js';
import { connectHub } from './hub.js';
import { startDesk } from './desk.js';
import { guessPlace, useFakeWeather } from './weather.js';
import { WX_PRESETS } from './reefstate.js';

// Preview helpers: ?at=14:30 (pretend it's that time), ?sky=rain (pretend weather).
const q = new URLSearchParams(location.search);
// ?wx=hail (any of the reef's 17 weather states) fakes weather and a time that land on it
const wx = WX_PRESETS[q.get('wx')];
let offset = 0;
const at = (q.get('at') || (wx ? wx.at : '') || '').match(/^(\d{1,2}):(\d{2})$/);
if (at) {
  const d = new Date();
  d.setHours(+at[1], +at[2], 0, 0);
  offset = d.getTime() - Date.now();
}
if (wx) useFakeWeather(wx.kind, q.has('temp') ? Number(q.get('temp')) : wx.temp, { wind: q.has('wind') ? Number(q.get('wind')) : wx.wind, uv: wx.uv, aqhi: wx.aqhi, kp: wx.kp, isDay: wx.at === '06:30' ? 0 : 1 });
else if (q.get('sky')) useFakeWeather(q.get('sky'), q.has('temp') ? Number(q.get('temp')) : q.get('sky') === 'snow' ? -3 : 14, q.has('wind') ? { wind: Number(q.get('wind')) } : {});

const fontReady = Promise.race([
  Promise.all(['400 20px Nunito', '800 20px Nunito', '900 20px Nunito'].map((f) => document.fonts.load(f))).catch(() => {}),
  new Promise((r) => setTimeout(r, 2000)),
]);

let settings = loadSettings();
onSettingsChanged(() => settings, (s) => (settings = s));
const applySettings = (s) => {
  const n = normalize(s);
  if (n.updated > settings.updated) {
    settings = n;
    storeSettings(n);
  }
};

const canvas = document.getElementById('desk');
const size = () => ({ W: window.innerWidth || 1280, H: window.innerHeight || 720, dpr: Math.min(2, window.devicePixelRatio || 1) });
fontReady.then(() => (window.__desk = startDesk(canvas, { hub: connectHub(), getSettings: () => settings, applySettings, size, timeOffset: () => offset, forcePeek: q.get('peek') === '1', still: q.get('still') === '1', clean: q.get('clean') === '1' })));

// No city yet: find it from the time zone, and share it with the cooler and settings.
if (!wx && !q.get('sky') && settings.weather.lat == null) {
  guessPlace()
    .then((p) => {
      if (!p || settings.weather.lat != null) return;
      const n = normalize({ ...settings, weather: { ...settings.weather, lat: p.lat, lon: p.lon, place: p.label }, updated: Date.now() });
      settings = n;
      storeSettings(n);
      if (window.__desk && window.__desk.brain && window.__desk.brain.shareSettings) window.__desk.brain.shareSettings();
    })
    .catch(() => {});
}
