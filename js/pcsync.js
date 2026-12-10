// PC lighting sync (experimental). Talks to rgb/theme_sync.py running on the same PC,
// so the fans, GPU and RAM follow the lava-lamp palette.
//
// - Newest wins: if the helper's theme is newer than these settings, the page adopts it;
//   if these settings are newer, the page sends its palette to the helper.
// - On the cooler, with "live" on, the page also sends the current lava colour about
//   once a second, so the RGB warms up and cools down with the temperature.
// Nothing is sent anywhere but 127.0.0.1, and only when the setting is turned on.

import { PALETTES } from './faces/lava.js';
import { invLerp, ramp } from './util.js';
import { sys } from './monitor.js';
import { saveSettings } from './settings.js';

const TEMP = { cpu: 'cpuTemp', gpu: 'gpuTemp', liquid: 'liquidTemp' };

/** The lava lamp's blob colour for the current temperature, as [r, g, b]. */
export function lavaGlow(s) {
  const pal = PALETTES[s.lava.palette] || PALETTES.thermal;
  const temp = sys[TEMP[s.lava.sensor] || 'cpuTemp'];
  const range = s.lava.ranges[s.lava.sensor] || [35, 85];
  const heat = temp == null ? 0.25 : invLerp(range[0], range[1], temp);
  return ramp(pal.blob, heat).map((v) => Math.round(v));
}

/**
 * Start syncing. getSettings/setSettings read and replace the caller's settings object.
 * onStatus(state) gets 'off' | 'online' | 'offline' after each check.
 */
export function startPcSync({ getSettings, setSettings, cooler = false, onStatus = () => {} }) {
  let online = false;
  let busy = false;

  const call = async (path, body) => {
    const port = getSettings().pcSync.port || 6744;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 1500);
    try {
      const r = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: ctl.signal,
      });
      if (!r.ok) throw new Error(String(r.status));
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  };

  async function check() {
    const s = getSettings();
    if (!s.pcSync.enabled) {
      online = false;
      onStatus('off');
      return;
    }
    if (busy) return;
    busy = true;
    try {
      const st = await call('/state');
      online = true;
      if (st.theme !== s.lava.palette) {
        if (st.updated > s.updated && PALETTES[st.theme]) {
          const next = structuredClone(s);
          next.lava.palette = st.theme;
          saveSettings(next);
          setSettings(next);
        } else {
          await call('/theme', { theme: s.lava.palette, updated: s.updated });
        }
      }
    } catch {
      online = false;
    } finally {
      busy = false;
      onStatus(online ? 'online' : 'offline');
    }
  }

  async function pushLive() {
    const s = getSettings();
    if (!online || !s.pcSync.enabled || !s.pcSync.live || (!sys.live && !sys.demo)) return;
    try {
      await call('/live', { rgb: lavaGlow(s) });
    } catch {
      online = false;
    }
  }

  check();
  setInterval(check, 4000);
  if (cooler) setInterval(pushLive, 1000);
  return { check };
}
