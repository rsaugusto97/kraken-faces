// node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDay, nextChange } from '../js/companion.js';
import { normalize } from '../js/settings.js';

const day = new Date(2026, 11, 9, 8, 0); // a Wednesday
const settings = normalize({ weather: { lat: 51.5, lon: 0, place: 'London' } });

function forecast(wetFromHour) {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  return {
    temp: 8, code: 2, cover: 40, hi: 11, lo: 3,
    hours: Array.from({ length: 48 }, (_, i) => ({ t: start.getTime() + i * 3600e3, temp: 8, code: i >= wetFromHour && i < wetFromHour + 3 ? 63 : 2, pop: i >= wetFromHour && i < wetFromHour + 3 ? 90 : 5 })),
  };
}

test('a workday gets focus, break, meeting and wrap-up nudges in order', () => {
  const plan = planDay(settings, day, null);
  const kinds = plan.map((m) => m.kind);
  for (const k of ['morning', 'focus', 'break', 'meeting', 'done']) assert.ok(kinds.includes(k), `has ${k}`);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i].at >= plan[i - 1].end - 1, 'no overlaps');
  const meeting = plan.find((m) => m.kind === 'meeting');
  assert.equal(new Date(meeting.at).getHours() * 60 + new Date(meeting.at).getMinutes(), 13 * 60 + 25);
});

test('rain on the way gets a heads-up half an hour before', () => {
  const plan = planDay(settings, day, forecast(15));
  const rain = plan.find((m) => m.kind === 'weather');
  assert.ok(rain, 'has a weather nudge');
  const d = new Date(rain.at);
  assert.equal(d.getHours() * 60 + d.getMinutes(), 14 * 60 + 30);
  assert.match(rain.line, /Rain coming around 15:00/);
});

test('nextChange finds when the rain starts', () => {
  const ch = nextChange(forecast(15), day.getTime() + 4 * 3600e3);
  assert.equal(new Date(ch.t).getHours(), 15);
  assert.equal(ch.wet, true);
});

test('nudges can be turned off', () => {
  const off = normalize({ ...settings, pet: { ...settings.pet, nudges: false } });
  assert.equal(planDay(off, day, forecast(15)).length, 0);
});

test('weekends have no workday nudges', () => {
  const sat = new Date(2026, 11, 12, 10, 0);
  assert.equal(planDay(settings, sat, null).length, 0);
});
