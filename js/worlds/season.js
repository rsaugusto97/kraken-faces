// The reef's seasons (northern hemisphere, so Edmonton's winter is the reef's winter too).
// Each season peaks mid-way through it and blends smoothly into the next, so the kelp turns
// gold over weeks, not overnight. ?season=spring|summer|autumn|winter pins one for previews.
import { hex, mix } from '../util.js';

const PEAKS = { winter: 15, spring: 105, summer: 196, autumn: 288 }; // day of the year
let pinned = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('season') : null;

/** Pin a season (testing), or null to follow the calendar again. */
export function pinSeason(s) {
  pinned = s || null;
}

/** Weights for each season, summing to 1. */
export function seasonWeights(date = new Date()) {
  if (pinned && PEAKS[pinned] != null) return { winter: 0, spring: 0, summer: 0, autumn: 0, [pinned]: 1 };
  const start = new Date(date.getFullYear(), 0, 0);
  const day = (date - start) / 864e5;
  const out = {};
  let sum = 0;
  for (const [k, p] of Object.entries(PEAKS)) {
    let d = Math.abs(day - p);
    d = Math.min(d, 365 - d);
    const w = Math.max(0, Math.cos(Math.min(1, d / 91) * Math.PI * 0.5)) ** 2;
    out[k] = w;
    sum += w;
  }
  for (const k in out) out[k] /= sum || 1;
  return out;
}

// near kelp colours per season: stalk, leaf, leaf tip, gas bulb
const KELP = {
  spring: ['#5f9a3a', '#8fd04e', '#e0f58a', '#e8d070'],
  summer: ['#4f8a34', '#72b844', '#c8e870', '#e0c060'],
  autumn: ['#8a6a2c', '#c09040', '#f0c868', '#e8a040'],
  winter: ['#486a48', '#6a9060', '#a8c890', '#c8b878'],
};

/** Blend the season's kelp colours. Returns [r,g,b] arrays. */
export function seasonKelp(S) {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const [k, cols] of Object.entries(KELP)) {
    cols.forEach((c, i) => {
      const v = hex(c);
      for (let j = 0; j < 3; j++) out[i][j] += v[j] * S[k];
    });
  }
  return out;
}

/** Tint a far-water colour toward the season (gold in autumn, grey-green in winter). */
export function seasonTint(col, S) {
  let c = col;
  c = mix(c, hex('#8a7a3a'), S.autumn * 0.35);
  c = mix(c, hex('#4a6458'), S.winter * 0.3);
  c = mix(c, hex('#5ab070'), S.spring * 0.15);
  return c;
}

