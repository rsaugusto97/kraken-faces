// Weather from Open-Meteo (free, no account, no API key). Refreshed every 15 minutes,
// cached in localStorage so a reload shows the sky instantly.

const API = 'https://api.open-meteo.com/v1/forecast';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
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
 * snow, fog), with rain arriving in a couple of hours so the heads-ups show too.
 */
export function useFakeWeather(kind, temp = 12) {
  const code = { clear: 0, partly: 2, cloudy: 3, fog: 45, rain: 63, storm: 95, snow: 73 }[kind] ?? 2;
  const now = Date.now();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const hours = Array.from({ length: 72 }, (_, i) => {
    const t = start.getTime() + i * 3600e3;
    const soon = t > now + 2 * 3600e3 && t < now + 5 * 3600e3;
    return { t, temp: temp + Math.sin(((i % 24) - 9) / 24 * Math.PI * 2) * 4, code: soon && kind !== 'snow' ? 61 : code, pop: soon ? 80 : 10 };
  });
  fake = true;
  weather.data = { temp, feels: temp - 2, code, cover: { clear: 5, partly: 40, cloudy: 95, fog: 100, rain: 90, storm: 100, snow: 90 }[kind] ?? 40, precip: 0, wind: 12, isDay: 1, hi: temp + 4, lo: temp - 5, sunrise: null, sunset: null, hours };
  weather.fetchedAt = now;
  weather.status = 'ok';
}
let inflight = false;
let retryAt = 0;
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
    isDay: cur.is_day,
    hi: d.temperature_2m_max?.[di],
    lo: d.temperature_2m_min?.[di],
    sunrise: d.sunrise?.[di] ? d.sunrise[di] * 1000 : null,
    sunset: d.sunset?.[di] ? d.sunset[di] * 1000 : null,
    hours,
  };
}

async function fetchNow(lat, lon, k) {
  inflight = true;
  if (!weather.data) weather.status = 'loading';
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,apparent_temperature,weather_code,cloud_cover,precipitation,wind_speed_10m,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset',
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '3',
  });
  try {
    const r = await fetch(`${API}?${params}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = parse(await r.json());
    if (k !== key) return; // location changed meanwhile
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
