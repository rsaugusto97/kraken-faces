// What the weather means for you, in Drip's words. Reads the forecast and picks out what
// matters: dangerous cold, icy roads, a dump of snow, strong gusts, a chinook, a hot day,
// rain on the way. Each tell has a level (0 nice to know … 3 take care) so the loudest
// one wins, and the reef, the peek panel and Drip's speech all use the same list.
//
// Wind chill thresholds are Environment Canada's: frostbite risk at -27 (30 min), -40
// (10 min), -48 (5 min).

import { describe } from './weather.js';
import { fmtMins, tempStr, toUnits } from './util.js';

const HOUR = 3600e3;
const kindOf = (code) => describe(code).kind;
const freezing = (code) => [56, 57, 66, 67].includes(Number(code));
const at = (ms, s) => fmtMins(new Date(ms).getHours() * 60, s.clock24);
const speed = (kmh, s) => (s.units === 'F' ? `${Math.round(kmh * 0.621)} mph` : `${Math.round(kmh)} km/h`);
const depth = (cm, s) => (s.units === 'F' ? `${Math.max(1, Math.round(cm / 2.54))} in` : `${Math.round(cm)} cm`);
const deg = (dc, s) => `${Math.round(Math.abs(toUnits(dc, s.units) - toUnits(0, s.units)))}°`;

/** How it feels, in a word, from the "feels like" temperature (°C). */
export function feelWord(feels) {
  if (feels == null) return '';
  if (feels <= -40) return 'Dangerously cold';
  if (feels <= -27) return 'Bitterly cold';
  if (feels <= -15) return 'Very cold';
  if (feels <= -5) return 'Cold';
  if (feels <= 3) return 'Chilly';
  if (feels <= 10) return 'Cool';
  if (feels <= 18) return 'Mild';
  if (feels <= 25) return 'Warm';
  if (feels <= 31) return 'Hot';
  return 'Very hot';
}

/**
 * The tells for now and the next day, loudest first:
 * [{ id, level, icon, line, short }]. `icon` is one of cold, ice, snow, wind, rain, storm,
 * sun, heat, fog, warm.
 */
export function weatherTells(w, nowMs, settings) {
  if (!w) return [];
  const s = settings;
  const out = [];
  const add = (id, level, icon, line, short) => out.push({ id, level, icon, line, short });
  const next = (w.hours || []).filter((h) => h.t + HOUR > nowMs && h.t < nowMs + 24 * HOUR);
  const soon = next.filter((h) => h.t < nowMs + 12 * HOUR);
  const feels = w.feels ?? w.temp;

  // ---- cold that can hurt ----
  const coldest = soon.reduce((m, h) => (h.feels != null && h.feels < m.feels ? h : m), { feels: feels ?? 99, t: nowMs });
  if (feels != null && feels <= -48) add('cold', 3, 'cold', `Wind chill ${tempStr(feels, s.units)}. Skin can freeze in under 5 minutes, so stay in if you can.`, `Frostbite in minutes`);
  else if (feels != null && feels <= -40) add('cold', 3, 'cold', `Wind chill ${tempStr(feels, s.units)}. Frostbite in under 10 minutes. Cover every bit of skin.`, `Frostbite in 10 min`);
  else if (feels != null && feels <= -27) add('cold', 2, 'cold', `Feels like ${tempStr(feels, s.units)}. Exposed skin can freeze in 30 minutes, so cover up.`, `Cover up: ${tempStr(feels, s.units)}`);
  else if (coldest.feels <= -27 && coldest.t > nowMs + HOUR) add('cold', 2, 'cold', `It drops to a wind chill of ${tempStr(coldest.feels, s.units)} by ${at(coldest.t, s)}. Plug the car in!`, `${tempStr(coldest.feels, s.units)} by ${at(coldest.t, s)}`);
  else if (feels != null && feels <= -15) add('cold', 1, 'cold', `Feels like ${tempStr(feels, s.units)}. Toque and mitts!`, `Feels ${tempStr(feels, s.units)}`);

  // ---- ice: freezing rain now or coming ----
  const ice = freezing(w.code) ? { t: nowMs } : soon.find((h) => freezing(h.code));
  if (ice) add('ice', 3, 'ice', ice.t <= nowMs + HOUR ? 'Freezing rain right now. Sidewalks and roads are glare ice, so go slow.' : `Freezing rain around ${at(ice.t, s)}. Roads will turn to glare ice.`, ice.t <= nowMs + HOUR ? 'Freezing rain' : `Ice from ${at(ice.t, s)}`);

  // ---- snow piling up ----
  const snowSum = next.reduce((a, h) => a + (h.snow || 0), 0);
  if (snowSum >= 10) add('snow', 2, 'snow', `About ${depth(snowSum, s)} of snow coming in the next day. Leave early if you're driving.`, `${depth(snowSum, s)} of snow`);
  else if (snowSum >= 3) add('snow', 1, 'snow', `${depth(snowSum, s)} of snow on the way. Shovel time later!`, `${depth(snowSum, s)} of snow`);

  // ---- wind ----
  const gusty = soon.reduce((m, h) => ((h.gust || 0) > (m.gust || 0) ? h : m), { gust: w.gust || 0, t: nowMs });
  if (gusty.gust >= 90) add('wind', 3, 'wind', `Damaging gusts up to ${speed(gusty.gust, s)}${gusty.t > nowMs + HOUR ? ` around ${at(gusty.t, s)}` : ''}. Tie down anything loose.`, `Gusts ${speed(gusty.gust, s)}`);
  else if (gusty.gust >= 60) add('wind', 2, 'wind', `Gusts up to ${speed(gusty.gust, s)}${gusty.t > nowMs + HOUR ? ` around ${at(gusty.t, s)}` : ''}. Hold onto your hat!`, `Gusts ${speed(gusty.gust, s)}`);

  // ---- storms and rain ----
  const k = kindOf(w.code);
  if (k === 'storm') add('storm', 2, 'storm', 'Thunderstorm overhead. Stay inside for a bit.', 'Thunderstorm');
  else {
    const storm = soon.find((h) => kindOf(h.code) === 'storm');
    if (storm) add('storm', 2, 'storm', `Thunderstorms around ${at(storm.t, s)}.`, `Storms ${at(storm.t, s)}`);
  }
  const rainSum = next.reduce((a, h) => a + (kindOf(h.code) === 'rain' && !freezing(h.code) ? h.precip || 0 : 0), 0);
  const wetNow = k === 'rain' || k === 'storm';
  if (!wetNow) {
    const rain = soon.find((h) => kindOf(h.code) === 'rain' && !freezing(h.code) && (h.pop ?? 100) >= 50);
    if (rain) add('rain', rainSum >= 15 ? 2 : 1, 'rain', `Rain from about ${at(rain.t, s)}${rainSum >= 15 ? ', and a lot of it' : ''}. Grab an umbrella.`, `Rain ${at(rain.t, s)}`);
  } else if (k === 'rain' && !freezing(w.code)) {
    const dry = soon.find((h) => kindOf(h.code) !== 'rain' && kindOf(h.code) !== 'storm' && (h.pop ?? 0) < 40);
    add('rain', rainSum >= 15 ? 2 : 0, 'rain', dry ? `Raining now, drying up around ${at(dry.t, s)}.` : 'Rainy for a while yet. Cozy day.', dry ? `Dry by ${at(dry.t, s)}` : 'Rain all day');
  }
  if (k === 'fog') add('fog', 1, 'fog', 'Thick fog out there. Drive gently.', 'Fog');

  // ---- big swings: a chinook, or a cold snap ----
  const days = w.days || [];
  const today = days.findIndex((d) => d.t <= nowMs && d.t + 24 * HOUR > nowMs);
  const d0 = days[today];
  const d1 = days[today + 1];
  if (d0 && d1 && d0.hi != null && d1.hi != null) {
    const swing = d1.hi - d0.hi;
    if (swing >= 10) add('swing', 1, 'warm', `Tomorrow's ${deg(swing, s)} warmer, up to ${tempStr(d1.hi, s.units)}.${d0.hi < 0 && d1.hi > 0 ? ' Chinook!' : ''}`, `Warmer tomorrow`);
    else if (swing <= -10) add('swing', 1, 'cold', `Cold snap tomorrow: ${deg(-swing, s)} colder, high of ${tempStr(d1.hi, s.units)}.`, `Colder tomorrow`);
  }

  // ---- heat, and simply a lovely day ----
  if (feels != null && feels >= 30) add('heat', 2, 'heat', `Feels like ${tempStr(feels, s.units)}. Drink extra water today.`, `Hot: ${tempStr(feels, s.units)}`);
  if (!out.length && (k === 'clear' || k === 'partly') && feels >= 15 && feels <= 26 && w.isDay) add('nice', 0, 'sun', 'Gorgeous out there. Maybe a walk at lunch?', 'Lovely out');

  return out.sort((a, b) => b.level - a.level);
}
