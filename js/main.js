// Entry point. With ?kraken=1 (added by CAM) the page is the cooler screen;
// without it, it is the settings page with a live preview.
// ?display=1 shows the cooler view in a normal browser (add &demo=1 for fake data).

import { loadSettings, normalize, onSettingsChanged, readStoredSettings, storeSettings } from './settings.js';
import { hookNzxt, startDemo } from './monitor.js';
import { createEngine } from './engine.js';
import { connectHub } from './hub.js';

// The bundled font is declared in css/style.css. Wait for it (briefly) before drawing,
// so the canvas doesn't start with a fallback font.
const fontReady = Promise.race([
  Promise.all(['400 20px Nunito', '800 20px Nunito'].map((f) => document.fonts.load(f))).catch(() => {}),
  new Promise((r) => setTimeout(r, 2000)),
]);

const href = location.href;
const isKraken = /[?&#]kraken=1/.test(href);
const isDisplay = isKraken || /[?&#]display=1/.test(href);

if (isDisplay) {
  document.body.classList.add('display');
  const canvas = document.getElementById('screen');
  canvas.hidden = false;
  let settings = loadSettings();
  const apply = (s) => {
    settings = s;
  };
  onSettingsChanged(() => settings, apply);
  // Belt and braces: also poll storage in case change events don't cross CAM's views.
  setInterval(() => {
    const s = readStoredSettings();
    if (s && s.updated > settings.updated) apply(s);
  }, 5000);

  const size = () => {
    const nz = window.nzxt && window.nzxt.v1;
    const css = Math.min(window.innerWidth, window.innerHeight) || 640;
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(Math.min(1280, (nz && nz.width) || css * dpr));
    if (canvas.width !== px) canvas.width = canvas.height = px;
    canvas.style.width = canvas.style.height = `${css}px`;
  };
  size();
  window.addEventListener('resize', size);

  hookNzxt();
  if (!isKraken || /[?&#]demo=1/.test(href)) startDemo();
  // The Drip app (if it's running) shares one Drip between the cooler and the desktop.
  const hub = isKraken ? connectHub() : null;
  const fromHub = (s) => {
    const n = normalize(s);
    if (n.updated > settings.updated) {
      apply(n);
      storeSettings(n);
    }
  };
  fontReady.then(() => createEngine(canvas, { getSettings: () => settings, kraken: isKraken, hub, applySettings: fromHub }));
} else {
  hookNzxt(); // harmless if CAM also feeds the settings view
  startDemo();
  fontReady.then(() => import('./config.js')).then((m) => m.initConfig());
}
