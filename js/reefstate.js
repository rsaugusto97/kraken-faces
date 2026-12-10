// Which of the reef's 17 weather looks is on right now. The reef reads the real weather
// (Open-Meteo, plus UV and air quality) and picks one state; the world paints its set
// dressing from it and Drip picks his behaviour and prop from it.
//
// Precedence (from the weather storyboard): the more specific state wins.
//   thunderstorm > hail > extreme cold > heavy rain > rain > snow > below freezing >
//   smoke > windy > hot > high UV > fog > cloudy > sunny.
// After sunset the clear, rain and snow states swap to their night versions.

export const REEF_STATES = [
  'sunny', 'cloudy', 'fog', 'rain', 'heavyrain', 'storm', 'hail', 'snow', 'freezing',
  'extremecold', 'windy', 'hot', 'smoke', 'uv', 'nightclear', 'nightrain', 'nightsnow',
];

const RAIN = [51, 53, 55, 56, 57, 61, 63, 66, 67, 80, 81];
const HEAVY = [65, 82];
const SNOW = [71, 73, 75, 77, 85, 86];
const STORM = [95, 96, 99];

/**
 * Air Quality Health Index (Environment Canada) from NO2, O3 (µg/m³) and PM2.5 (µg/m³).
 * Uses the official formula with the gases converted to ppb.
 */
export function aqhiFrom(no2, o3, pm25) {
  if (pm25 == null || o3 == null || no2 == null) return null;
  const n = no2 / 1.88;
  const o = o3 / 1.96;
  const v = (1000 / 10.4) * (Math.exp(0.000871 * n) - 1 + (Math.exp(0.000537 * o) - 1) + (Math.exp(0.000487 * pm25) - 1));
  return Math.max(1, Math.round(v));
}

/** { id, night, why } for the weather `w` (weather.data) and darkness `dark` (0 day .. 1 night). */
export function reefState(w, dark = 0) {
  if (!w) return { id: 'sunny', night: dark > 0.6, why: 'no weather' };
  const code = Number(w.code);
  const temp = w.temp ?? 10;
  const night = w.isDay === 0 || dark > 0.6;
  const wind = Math.max(w.wind || 0, (w.gust || 0) / 1.5);
  const pick = (id, why) => ({ id, night, why });
  if (STORM.includes(code)) return code === 95 || !w.hail ? pick('storm', 'thunderstorm') : pick('hail', 'hail');
  if (w.hail) return pick('hail', 'hail');
  if (temp <= -25) return pick('extremecold', `${Math.round(temp)}°`);
  const rainRate = w.precip || 0;
  if (HEAVY.includes(code) || (RAIN.includes(code) && rainRate >= 7.5)) return pick(night ? 'nightrain' : 'heavyrain', 'heavy rain');
  if (RAIN.includes(code)) return pick(night ? 'nightrain' : 'rain', 'rain');
  if (SNOW.includes(code)) return pick(night ? 'nightsnow' : 'snow', 'snow');
  if (temp <= 0) return pick('freezing', `${Math.round(temp)}°`);
  if (w.aqhi != null && w.aqhi >= 7) return pick('smoke', `AQHI ${w.aqhi}`);
  if (wind >= 40) return pick('windy', `${Math.round(wind)} km/h`);
  if (temp >= 30) return pick('hot', `${Math.round(temp)}°`);
  if (!night && w.uv != null && w.uv >= 8) return pick('uv', `UV ${Math.round(w.uv)}`);
  if (code === 45 || code === 48) return pick('fog', 'fog');
  if (night) return pick('nightclear', 'night');
  if (code === 3 || (w.cover ?? 0) >= 70) return pick('cloudy', 'overcast');
  return pick('sunny', 'clear');
}

/**
 * Preview presets: ?wx=<state> fakes weather that lands on that state. Times are for
 * Edmonton (the preview pages set that location), written in the preview machine's clock
 * as UTC: 19:00 is midday there, 06:30 is the middle of the night.
 */
export const WX_PRESETS = {
  sunny: { kind: 'clear', temp: 18, wind: 6, at: '19:00' },
  cloudy: { kind: 'cloudy', temp: 9, wind: 10, at: '19:00' },
  fog: { kind: 'fog', temp: 4, wind: 3, at: '17:00' },
  rain: { kind: 'rain', temp: 11, wind: 12, at: '19:00' },
  heavyrain: { kind: 'heavyrain', temp: 13, wind: 25, at: '19:00' },
  storm: { kind: 'storm', temp: 19, wind: 45, at: '21:00' },
  hail: { kind: 'hail', temp: 16, wind: 35, at: '21:00' },
  snow: { kind: 'snow', temp: -4, wind: 8, at: '19:00' },
  freezing: { kind: 'clear', temp: -14, wind: 10, at: '19:00' },
  extremecold: { kind: 'clear', temp: -33, wind: 15, at: '19:00' },
  windy: { kind: 'partly', temp: 8, wind: 55, at: '19:00' },
  hot: { kind: 'clear', temp: 33, wind: 5, at: '21:00' },
  smoke: { kind: 'partly', temp: 24, wind: 8, at: '21:00', aqhi: 9 },
  uv: { kind: 'clear', temp: 26, wind: 6, at: '19:00', uv: 9 },
  nightclear: { kind: 'clear', temp: 6, wind: 4, at: '06:30' },
  nightrain: { kind: 'rain', temp: 8, wind: 10, at: '06:30' },
  nightsnow: { kind: 'snow', temp: -6, wind: 5, at: '06:30' },
  // not a state of its own: a clear night with the northern lights out
  aurora: { kind: 'clear', temp: -18, wind: 5, at: '06:30', kp: 6 },
};
