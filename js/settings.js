// Settings: defaults, loading/saving (localStorage), and link encoding (#s=...).
//
// CAM shows the same URL twice: on the cooler (with ?kraken=1) and as a settings page.
// Both normally share localStorage, so saving here updates the cooler live. As a backup,
// settings can also travel inside the link itself (#s=...), which works even when the
// settings were made in a different browser.

const KEY = 'kraken-faces:settings';

export const FACES = [
  { id: 'lava', name: 'Lava lamp', blurb: 'Colour follows your CPU temperature, speed follows load.' },
  { id: 'porthole', name: 'Weather', blurb: 'A little world outside: real sky, weather and seasons.' },
  { id: 'day', name: 'Day planner', blurb: 'Your schedule as a ring: what now, how long left, what next.' },
  { id: 'pet', name: 'Drip the pet', blurb: 'A coolant droplet that reacts to your PC, your day and the weather.' },
];

export const DEFAULTS = {
  v: 1,
  updated: 0,
  face: 'lava',
  rotate: false,
  rotateFaces: ['lava', 'porthole', 'day', 'pet'],
  rotateSeconds: 45,
  units: 'C',
  clock24: true,
  showStats: true,
  zoom: 1,
  lava: {
    sensor: 'cpu',
    palette: 'thermal',
    showNumber: true,
    ranges: { cpu: [35, 85], gpu: [35, 85], liquid: [26, 40] },
  },
  weather: { lat: null, lon: null, place: '' },
  day: {
    schedule: [
      '09:00 Focus',
      '10:30 Break',
      '10:45 Focus',
      '12:30 Lunch',
      '13:30 Meeting',
      '14:00 Focus',
      '15:30 Break',
      '15:45 Focus',
      '17:30 End',
    ].join('\n'),
    days: [1, 2, 3, 4, 5],
    warn: 5,
  },
  // how Drip helps (see js/mind/help.js); the water goal is pet.waterGoal
  help: { water: true, breaks: true, eyes: false, windDown: true, leaving: true, breakAfter: 90, quietFrom: '', quietTo: '' },
  pet: { name: 'Drip', sleepFrom: '00:30', sleepTo: '07:30', hot: 80, water: 60, outfit: 'auto', birthday: '', nudges: true, world: 'aquarium', home: 'cooler', waterGoal: 8 },
};

const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

/** Merge `over` onto `base`, keeping only known keys and matching types. */
function merge(base, over) {
  if (!isObj(over)) return structuredClone(base);
  const out = {};
  for (const k of Object.keys(base)) {
    const b = base[k];
    const o = over[k];
    let ok;
    if (o === undefined) ok = false;
    else if (isObj(b)) {
      out[k] = merge(b, o);
      continue;
    } else if (Array.isArray(b)) ok = Array.isArray(o);
    else if (b === null) ok = o === null || typeof o === 'number' || typeof o === 'string';
    else ok = typeof o === typeof b;
    out[k] = structuredClone(ok ? o : b);
  }
  return out;
}

export const normalize = (s) => merge(DEFAULTS, s);

// ---- link encoding ----

const b64u = (str) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(str)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64u = (s) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
  );

export const encodeSettings = (s) => b64u(JSON.stringify(s));

/** Read settings from the link. CAM may append ?kraken=1 anywhere, so parse loosely. */
export function readLinkSettings(href = location.href) {
  const m = href.match(/[#&?]s=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try {
    return normalize(JSON.parse(unb64u(m[1])));
  } catch {
    return null;
  }
}

export function readStoredSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Newest of: settings in the link, settings in localStorage, defaults. */
export function loadSettings() {
  const fromLink = readLinkSettings();
  const stored = readStoredSettings();
  const pick = [fromLink, stored].filter(Boolean).sort((a, b) => b.updated - a.updated)[0];
  return pick || normalize({});
}

/** Store settings as they are (they came from elsewhere, already stamped). */
export function storeSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function saveSettings(s) {
  s.updated = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage may be unavailable; the link still works */
  }
}

/** Call fn(newSettings) when another view (e.g. CAM's settings page) saves newer settings. */
export function onSettingsChanged(getCurrent, fn) {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const s = readStoredSettings();
    if (s && s.updated > getCurrent().updated) fn(s);
  });
}

export function displayLink(s) {
  return `${location.origin}${location.pathname}#s=${encodeSettings(s)}`;
}
