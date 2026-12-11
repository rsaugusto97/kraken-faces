// Weather from Open-Meteo (free, no account, no API key). Refreshed every 15 minutes,
// cached in localStorage so a reload shows the sky instantly.

import { aqhiFrom } from './reefstate.js';

const API = 'https://api.open-meteo.com/v1/forecast';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
// NOAA's planetary K index (geomagnetic activity): says whether the northern lights are out.
const KP = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
const CACHE = 'kraken-faces:weather';
const REFRESH = 15 * 60 * 1000;

export const weather = {
  status: 'idle', // idle | nolocation | loading | ok | error
  data: null,
  fetchedAt: 0,
};

let key = '';
let fake = false;

/**
 * Previews and tests: pretend the weather is `kind` (clear, partly, cloudy, rain, storm,
 * snow, fog, freezing), with rain arriving in a couple of hours so the heads-ups show too.
 * `opts.wind` (km/h) and `opts.gust` stir the water.
 */
export function useFakeWeather(kind, temp = 12, opts = {}) {
  const code = { clear: 0, partly: 2, cloudy: 3, fog: 45, rain: 63, heavyrain: 65, storm: 95, hail: 99, snow: 73, freezing: 67, drizzle: 53, heavysnow: 75 }[kind] ?? 2;
  const wind = opts.wind ?? (kind === 'storm' ? 45 : 12);
  const gust = opts.gust ?? wind * 1.6;
  const now = Date.now();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const wetKind = [61, 63, 65, 53, 67, 95, 99].includes(code);
  const snowy = [71, 73, 75].includes(code);
  const hours = Array.from({ length: 7 * 24 }, (_, i) => {
    const t = start.getTime() + i * 3600e3;
    const soon = t > now + 2 * 3600e3 && t < now + 5 * 3600e3;
    const ht = temp + Math.sin(((i % 24) - 9) / 24 * Math.PI * 2) * 4 + Math.floor(i / 24) * (opts.trend || 0);
    const c = soon && kind !== 'snow' && kind !== 'heavysnow' ? (ht > 1 ? 61 : 71) : code;
    return {
      t, temp: ht, feels: ht - (wind > 10 ? wind / 5 : 2), code: c, pop: soon || wetKind || snowy ? 80 : 10,
      precip: soon || wetKind ? 1.2 : 0, snow: snowy ? 0.8 : 0, wind, gust, isDay: (i % 24) >= 8 && (i % 24) < 17 ? 1 : 0,
    };
  });
  const DAYC = [code, 3, 2, 71, 0, 63, 2];
  const days = Array.from({ length: 7 }, (_, i) => ({
    t: start.getTime() + i * 86400e3, code: i ? DAYC[i] : code, hi: temp + 4 + i * (opts.trend || 0) + (i % 3), lo: temp - 5 + i * (opts.trend || 0) - (i % 2),
    pop: i ? [0, 20, 10, 70, 0, 80, 30][i] : wetKind || snowy ? 90 : 10, precip: i ? [0, 0, 0, 2, 0, 6, 0][i] : wetKind ? 8 : 0, snow: i === 3 ? 4 : i === 0 && snowy ? 9 : 0, gust: gust + (i % 3) * 5,
  }));
  fake = true;
  weather.data = {
    temp, feels: temp - (wind > 10 ? wind / 5 : 2), code, cover: { clear: 5, partly: 40, cloudy: 95, fog: 100, rain: 90, heavyrain: 100, storm: 100, hail: 100, snow: 90, freezing: 100, drizzle: 95, heavysnow: 100 }[kind] ?? 40,
    precip: code === 65 ? 9 : wetKind ? 1.5 : 0, hail: kind === 'hail', uv: opts.uv ?? (kind === 'clear' ? 4 : 1), aqhi: opts.aqhi ?? 2, kp: opts.kp ?? 2, snow: snowy ? 1 : 0, wind, gust, windDir: 290, humidity: 80, isDay: opts.isDay ?? 1, hi: temp + 4, lo: temp - 5, sunrise: null, sunset: null, hours, days,
  };
  weather.fetchedAt = now;
  weather.status = 'ok';
}
/** Back to the real weather after a test. */
export function useLiveWeather() {
  if (!fake) return;
  fake = false;
  key = '';
  weather.data = null;
  weather.fetchedAt = 0;
}
let inflight = false;
let retryAt = 0;
// UV, air quality and the K index come from other services, on their own slower clock,
// and are merged into weather.data (uv, aqhi, kp). A failure there never blanks the sky.
let extras = { uv: null, aqhi: null, kp: null };
let extrasAt = 0;
let extrasBusy = false;
async function fetchExtras(lat, lon) {
  extrasBusy = true;
  extrasAt = Date.now();
  const air = new URLSearchParams({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), current: 'pm2_5,nitrogen_dioxide,ozone,uv_index', timezone: 'auto' });
  const [a, k] = await Promise.allSettled([
    fetch(`${AIR}?${air}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
    fetch(KP).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
  ]);
  if (a.status === 'fulfilled') {
    const c = a.value.current || {};
    extras.uv = c.uv_index ?? null;
    extras.aqhi = aqhiFrom(c.nitrogen_dioxide, c.ozone, c.pm2_5);
  }
  if (k.status === 'fulfilled' && Array.isArray(k.value) && k.value.length > 1) {
    // rows of [time, Kp, ...] (the first row may be a header); take the newest number
    const rows = k.value.filter((r) => Array.isArray(r) ? !isNaN(parseFloat(r[1])) : r && r.Kp != null);
    const last = rows[rows.length - 1];
    if (last) extras.kp = parseFloat(Array.isArray(last) ? last[1] : last.Kp);
  }
  if (weather.data) Object.assign(weather.data, extras);
  extrasBusy = false;
}
let failures = 0;

/** WMO weather code -> description and the kind of sky to draw. */
export function describe(code) {
  const c = Number(code);
  const t = (text, kind, intensity = 0) => ({ text, kind, intensity });
  if (c === 0) return t('Clear', 'clear');
  if (c === 1) return t('Mostly clear', 'clear');
  if (c === 2) return t('Partly cloudy', 'partly');
  if (c === 3) return t('Overcast', 'cloudy');
  if (c === 45 || c === 48) return t('Fog', 'fog');
  if (c === 51) return t('Light drizzle', 'rain', 0.2);
  if (c === 53) return t('Drizzle', 'rain', 0.3);
  if (c === 55) return t('Heavy drizzle', 'rain', 0.4);
  if (c === 56 || c === 57) return t('Freezing drizzle', 'rain', 0.35);
  if (c === 61) return t('Light rain', 'rain', 0.4);
  if (c === 63) return t('Rain', 'rain', 0.65);
  if (c === 65) return t('Heavy rain', 'rain', 1);
  if (c === 66 || c === 67) return t('Freezing rain', 'rain', 0.7);
  if (c === 71) return t('Light snow', 'snow', 0.35);
  if (c === 73) return t('Snow', 'snow', 0.65);
  if (c === 75) return t('Heavy snow', 'snow', 1);
  if (c === 77) return t('Snow grains', 'snow', 0.3);
  if (c === 80) return t('Light showers', 'rain', 0.45);
  if (c === 81) return t('Showers', 'rain', 0.7);
  if (c === 82) return t('Heavy showers', 'rain', 1);
  if (c === 85) return t('Snow showers', 'snow', 0.5);
  if (c === 86) return t('Heavy snow showers', 'snow', 0.9);
  if (c === 95) return t('Thunderstorm', 'storm', 0.8);
  if (c === 96 || c === 99) return t('Storm with hail', 'storm', 1);
  return t('—', 'partly');
}

function parse(j) {
  const cur = j.current || {};
  const h = j.hourly || {};
  const d = j.daily || {};
  const hours = (h.time || []).map((t, i) => ({
    t: t * 1000,
    temp: h.temperature_2m?.[i],
    code: h.weather_code?.[i],
    pop: h.precipitation_probability?.[i],
    feels: h.apparent_temperature?.[i],
    precip: h.precipitation?.[i] ?? 0,
    snow: h.snowfall?.[i] ?? 0,
    wind: h.wind_speed_10m?.[i] ?? 0,
    gust: h.wind_gusts_10m?.[i] ?? 0,
    isDay: h.is_day?.[i],
  }));
  const days = (d.time || []).map((t, i) => ({
    t: t * 1000,
    code: d.weather_code?.[i],
    hi: d.temperature_2m_max?.[i],
    lo: d.temperature_2m_min?.[i],
    pop: d.precipitation_probability_max?.[i] ?? 0,
    precip: d.precipitation_sum?.[i] ?? 0,
    snow: d.snowfall_sum?.[i] ?? 0,
    gust: d.wind_gusts_10m_max?.[i] ?? 0,
  }));
  // Today's daily entry = the last day that started before now.
  const now = Date.now();
  let di = 0;
  (d.time || []).forEach((t, i) => {
    if (t * 1000 <= now) di = i;
  });
  return {
    temp: cur.temperature_2m,
    feels: cur.apparent_temperature,
    code: cur.weather_code,
    cover: cur.cloud_cover ?? 50,
    precip: cur.precipitation ?? 0,
    wind: cur.wind_speed_10m ?? 5,
    gust: cur.wind_gusts_10m ?? 0,
    windDir: cur.wind_direction_10m ?? 0,
    humidity: cur.relative_humidity_2m ?? null,
    snow: cur.snowfall ?? 0,
    isDay: cur.is_day,
    hi: d.temperature_2m_max?.[di],
    lo: d.temperature_2m_min?.[di],
    sunrise: d.sunrise?.[di] ? d.sunrise[di] * 1000 : null,
    sunset: d.sunset?.[di] ? d.sunset[di] * 1000 : null,
    hours,
    days,
  };
}

async function fetchNow(lat, lon, k) {
  inflight = true;
  if (!weather.data) weather.status = 'loading';
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,apparent_temperature,weather_code,cloud_cover,precipitation,snowfall,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,is_day',
    hourly: 'temperature_2m,apparent_temperature,weather_code,precipitation_probability,precipitation,snowfall,wind_speed_10m,wind_gusts_10m,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,wind_gusts_10m_max,sunrise,sunset',
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '7',
  });
  try {
    const r = await fetch(`${API}?${params}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = parse(await r.json());
    if (k !== key) return; // location changed meanwhile
    Object.assign(data, extras);
    weather.data = data;
    weather.fetchedAt = Date.now();
    weather.status = 'ok';
    failures = 0;
    try {
      localStorage.setItem(CACHE, JSON.stringify({ key: k, at: weather.fetchedAt, data }));
    } catch {
      /* ignore */
    }
  } catch {
    failures++;
    retryAt = Date.now() + Math.min(30, 2 ** failures) * 60 * 1000;
    if (!weather.data) weather.status = 'error';
  } finally {
    inflight = false;
  }
}

/** Cheap; call every frame. Fetches when the location changes or data is old. */
export function tickWeather(settings) {
  if (fake) return;
  const { lat, lon } = settings.weather;
  if (lat == null || lon == null) {
    weather.status = 'nolocation';
    weather.data = null;
    key = '';
    return;
  }
  const k = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (k !== key) {
    key = k;
    weather.data = null;
    weather.fetchedAt = 0;
    retryAt = 0;
    failures = 0;
    extras = { uv: null, aqhi: null, kp: null };
    extrasAt = 0;
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (c && c.key === k) {
        weather.data = c.data;
        weather.fetchedAt = c.at;
        weather.status = 'ok';
      }
    } catch {
      /* ignore */
    }
  }
  const now = Date.now();
  if (!inflight && now - weather.fetchedAt > REFRESH && now >= retryAt) fetchNow(lat, lon, k);
  if (!extrasBusy && now - extrasAt > 2 * REFRESH) fetchExtras(lat, lon).catch(() => (extrasBusy = false));
}

/** City search for the settings page. */
export async function searchPlaces(name) {
  const params = new URLSearchParams({ name, count: '6', language: 'en', format: 'json' });
  const r = await fetch(`${GEO}?${params}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return (j.results || []).map((p) => ({
    lat: p.latitude,
    lon: p.longitude,
    label: [p.name, p.admin1, p.country].filter(Boolean).join(', '),
  }));
}

/**
 * No city picked yet: guess it from the PC's time zone (America/Edmonton -> Edmonton),
 * so the weather works from the first minute. Only the city's name is looked up.
 */
export async function guessPlace() {
  const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').split('/');
  const city = (tz[tz.length - 1] || '').replace(/_/g, ' ');
  if (!city || tz.length < 2 || /^(UTC|GMT|Etc)/.test(tz[0])) return null;
  const found = await searchPlaces(city);
  return found[0] || null;
}
