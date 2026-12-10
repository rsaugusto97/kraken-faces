// desk.html: Drip's desktop home, shown by the Drip app behind your desktop icons.
// Open it in a browser to preview (it runs on its own when the app isn't there).

import { loadSettings, normalize, onSettingsChanged, storeSettings } from './settings.js';
import { connectHub } from './hub.js';
import { startDesk } from './desk.js';
import { useFakeWeather } from './weather.js';

// Preview helpers: ?at=14:30 (pretend it's that time), ?sky=rain (pretend weather).
const q = new URLSearchParams(location.search);
let offset = 0;
const at = (q.get('at') || '').match(/^(\d{1,2}):(\d{2})$/);
if (at) {
  const d = new Date();
  d.setHours(+at[1], +at[2], 0, 0);
  offset = d.getTime() - Date.now();
}
if (q.get('sky')) useFakeWeather(q.get('sky'), q.has('temp') ? Number(q.get('temp')) : q.get('sky') === 'snow' ? -3 : 14, q.has('wind') ? { wind: Number(q.get('wind')) } : {});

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
fontReady.then(() => (window.__desk = startDesk(canvas, { hub: connectHub(), getSettings: () => settings, applySettings, size, timeOffset: () => offset, forcePeek: q.get('peek') === '1', still: q.get('still') === '1' })));
