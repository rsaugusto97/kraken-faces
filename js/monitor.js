// Live PC stats. NZXT CAM (4.50+) calls window.nzxt.v1.onMonitoringDataUpdate(data)
// once a second while the page is on the Kraken screen. Values are smoothed per frame
// so numbers and animations glide instead of jumping once a second.
//
// Outside CAM (settings page / browser preview) a demo simulator stands in, and the
// settings page can pin values with sliders to preview how each face reacts.

import { ease } from './util.js';

const KEYS = ['cpuTemp', 'cpuLoad', 'gpuTemp', 'gpuLoad', 'liquidTemp', 'ramPct'];

/** Smoothed values the faces read. null = sensor not available. */
export const sys = {
  cpuTemp: null, cpuLoad: null, gpuTemp: null, gpuLoad: null, liquidTemp: null, ramPct: null,
  cpuName: '', gpuName: '',
  live: false, // real data from CAM has arrived
  demo: false, // simulated data
  stale: false, // CAM stopped sending
  idleSeconds: 0, // how long the CPU has been near idle
  lastUpdate: 0,
};

const target = Object.fromEntries(KEYS.map((k) => [k, null]));

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const frac = (v) => {
  v = num(v);
  if (v == null) return null;
  return v > 1.5 ? v / 100 : v; // tolerate 0..100 as well as 0..1
};

// Integrated GPUs often report alongside the real one; prefer the discrete card.
const IGPU = /(intel.*(uhd|iris|hd graphics)|radeon\(tm\) graphics|amd radeon graphics|microsoft basic)/i;
function pickGpu(gpus) {
  const usable = gpus.filter((g) => g && (num(g.temperature) != null || num(g.load) != null));
  return usable.find((g) => !IGPU.test(g.name || '')) || usable[0] || null;
}

export function ingest(data) {
  if (!data) return;
  const cpus = Array.isArray(data.cpus) ? data.cpus : [];
  const cpu = cpus[0];
  const gpu = pickGpu(Array.isArray(data.gpus) ? data.gpus : []);
  // Multi-socket: hottest CPU, average load.
  const temps = cpus.map((c) => num(c.temperature)).filter((v) => v != null);
  const loads = cpus.map((c) => frac(c.load)).filter((v) => v != null);
  target.cpuTemp = temps.length ? Math.max(...temps) : null;
  target.cpuLoad = loads.length ? loads.reduce((a, b) => a + b, 0) / loads.length : null;
  target.gpuTemp = gpu ? num(gpu.temperature) : null;
  target.gpuLoad = gpu ? frac(gpu.load) : null;
  target.liquidTemp = num(data.kraken && data.kraken.liquidTemperature);
  const total = num(data.ram && data.ram.totalSize);
  const used = num(data.ram && data.ram.inUse);
  target.ramPct = total && used != null ? used / total : null;
  sys.cpuName = (cpu && cpu.name) || '';
  sys.gpuName = (gpu && gpu.name) || '';
  sys.lastUpdate = performance.now();
}

/** Stats from elsewhere (the Drip app's desktop gets them from the cooler or the app). */
export function setSys(v) {
  if (!v) return;
  for (const k of KEYS) if (k in v) target[k] = typeof v[k] === 'number' ? v[k] : null;
  sys.live = true;
  sys.demo = false;
  sys.lastUpdate = performance.now();
}

let hookHandler = null;

/** Register with CAM. Re-checked every few seconds in case CAM replaces window.nzxt. */
export function hookNzxt() {
  hookHandler = (data) => {
    sys.live = true;
    sys.demo = false;
    ingest(data);
  };
  const install = () => {
    try {
      const nz = window.nzxt || (window.nzxt = {});
      const v1 = nz.v1 || (nz.v1 = {});
      if (v1.onMonitoringDataUpdate !== hookHandler) v1.onMonitoringDataUpdate = hookHandler;
    } catch {
      /* ignore */
    }
  };
  install();
  setInterval(install, 2000);
}

// ---- demo simulator ----

/** Values pinned by the settings-page preview sliders (null = simulate). */
export const demoPins = { cpuTemp: null, cpuLoad: null, gpuLoad: null };

let demoTimer = 0;
export function startDemo() {
  if (demoTimer) return;
  sys.demo = true;
  let t = 0;
  let load = 0.15;
  let gpuLoad = 0.05;
  const step = () => {
    if (sys.live) return; // real data wins
    t += 1;
    // Wandering load with occasional bursts, temperature lagging behind it.
    load += (Math.sin(t / 9) * 0.5 + 0.5) * 0.04 - 0.02 + (Math.random() - 0.5) * 0.08;
    if (Math.random() < 0.03) load += 0.4;
    load = Math.min(1, Math.max(0.03, load * 0.97 + 0.004));
    gpuLoad = Math.min(1, Math.max(0.02, gpuLoad * 0.96 + (Math.random() - 0.5) * 0.04));
    const l = demoPins.cpuLoad ?? load;
    const gl = demoPins.gpuLoad ?? gpuLoad;
    const prevTemp = target.cpuTemp ?? 40;
    const wantTemp = 36 + l * 48;
    target.cpuLoad = l;
    target.cpuTemp = demoPins.cpuTemp ?? prevTemp + (wantTemp - prevTemp) * 0.25;
    target.gpuLoad = gl;
    target.gpuTemp = 34 + gl * 42;
    target.liquidTemp = 28 + (target.cpuTemp - 36) * 0.12;
    target.ramPct = 0.46 + Math.sin(t / 30) * 0.06;
    sys.cpuName = 'Demo CPU';
    sys.gpuName = 'Demo GPU';
    sys.lastUpdate = performance.now();
  };
  step();
  demoTimer = setInterval(step, 1000);
  // Expose for instant slider feedback.
  startDemo.poke = step;
}

/** Advance smoothing; call once per frame. */
export function stepMonitor(dt) {
  const k = ease(dt, 2.5);
  for (const key of KEYS) {
    const v = target[key];
    if (v == null) sys[key] = null;
    else if (sys[key] == null) sys[key] = v;
    else sys[key] += (v - sys[key]) * k;
  }
  sys.stale = sys.live && performance.now() - sys.lastUpdate > 10000;
  if (sys.cpuLoad != null && sys.cpuLoad < 0.1) sys.idleSeconds += dt;
  else sys.idleSeconds = 0;
}

export const hasData = () => sys.cpuTemp != null || sys.cpuLoad != null;
