// The day planner's schedule: one block per line, "HH:MM Label". A block runs until
// the next line's time. A line labelled "End" (or "Done" / "-") closes the day.
//
//   09:00 Focus
//   12:30 Lunch
//   13:30 Meeting
//   17:30 End
//
// Different days can have their own schedule under a day header. Lines before any
// header are the default for every work day:
//
//   Fri:
//   09:00 Focus
//   13:00 End
//
//   Mon, Wed:          (also "Mon-Thu:", "Tue & Thu:")

import { DAY_NAMES, minsOf } from './util.js';

const END = /^(end|done|-|stop|finish|off)$/i;
export const BREAK = /(break|lunch|dinner|breakfast|brunch|walk|rest|coffee|stretch|snack|gym|pause|tea)/i;
export const MEAL = /(lunch|dinner|breakfast|brunch|meal|eat|snack)/i;
export const MEETING = /(meet|stand-?up|call|sync|1:1|one.on.one|review|interview|demo|retro|plan)/i;
const FOCUS = /(focus|deep|work|code|build|write|design|admin|email|study|learn|read)/i;

const DAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const DAY_WORD = '(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\\.?';
const HEADER = new RegExp(`^\\s*(${DAY_WORD}(?:\\s*(?:,|&|and|/|-|–|\\s)\\s*${DAY_WORD})*)\\s*:?\\s*$`, 'i');

function parseDays(header) {
  const out = new Set();
  const parts = header.toLowerCase().replace(/–/g, '-').replace(/\band\b/g, ',').split(/[\s,&/]+/).filter(Boolean);
  for (const p of parts) {
    const [a, b] = p.split('-').map((x) => DAYS[x.slice(0, 3)]);
    if (a == null) continue;
    if (b == null) out.add(a);
    else for (let d = a; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === b) break;
    }
  }
  return [...out];
}

function toBlocks(items) {
  items.sort((a, b) => a.start - b.start);
  const blocks = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (END.test(it.label)) break;
    const next = items[i + 1];
    const end = next ? next.start : Math.min(it.start + 60, 24 * 60);
    if (end > it.start) blocks.push({ start: it.start, end, label: it.label });
  }
  return blocks;
}

/** { all: blocks, byDay: { [weekday]: blocks } } */
export function parseSchedule(text) {
  const sections = { all: [] };
  let current = [sections.all];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const hm = line.match(HEADER);
    if (hm) {
      const days = parseDays(hm[1]);
      current = days.map((d) => (sections[d] = sections[d] || []));
      continue;
    }
    const m = line.match(/^(\d{1,2})[:.h](\d{2})\s*(?:[-–—:]\s*)?(.*)$/i);
    if (!m) continue;
    const h = +m[1];
    const mm = +m[2];
    if (h > 24 || mm > 59) continue;
    for (const list of current) list.push({ start: h * 60 + mm, label: (m[3] || '').trim() || 'Block' });
  }
  const byDay = {};
  for (const k of Object.keys(sections)) if (k !== 'all') byDay[k] = toBlocks(sections[k]);
  return { all: toBlocks(sections.all), byDay };
}

export function blockKind(label) {
  if (MEAL.test(label)) return 'meal';
  if (BREAK.test(label)) return 'break';
  if (MEETING.test(label)) return 'meeting';
  if (FOCUS.test(label)) return 'focus';
  return 'other';
}
export const isBreakLike = (label) => BREAK.test(label);

const KIND_COLORS = { focus: '#7ea6ff', break: '#4fe0a6', meal: '#ffb86b', meeting: '#c9a2ff', other: null };

export function blockColor(label) {
  const c = KIND_COLORS[blockKind(label)];
  if (c) return c;
  let h = 0;
  for (const ch of label.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${(h + 20) % 360} 85% 72%)`;
}

let cacheText = null;
let cache = { all: [], byDay: {} };
function parsed(text) {
  if (text !== cacheText) {
    cacheText = text;
    cache = parseSchedule(text);
  }
  return cache;
}

const blocksForDay = (p, day) => p.byDay[day] || p.all;
const isWorkday = (p, days, day) => (days.includes(day) || p.byDay[day] != null) && blocksForDay(p, day).length > 0;

/** Next working day after `now`: { date, dayLabel, mins } or null. */
function nextWorkday(p, days, now) {
  for (let i = 1; i <= 7; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const wd = d.getDay();
    if (isWorkday(p, days, wd)) {
      const start = blocksForDay(p, wd)[0].start;
      return { date: d, dayLabel: i === 1 ? 'Tomorrow' : DAY_NAMES[wd], mins: start };
    }
  }
  return null;
}

/**
 * Where we are in the day.
 * state: 'off' (not a workday), 'before', 'during', 'after', 'empty' (no blocks at all).
 */
export function dayStatus(daySettings, now) {
  const p = parsed(daySettings.schedule);
  const days = daySettings.days || [];
  const wd = now.getDay();
  const blocks = blocksForDay(p, wd);
  const m = minsOf(now);
  const base = { blocks, now: m, warn: daySettings.warn ?? 5 };
  const anyBlocks = p.all.length || Object.values(p.byDay).some((b) => b.length);
  if (!anyBlocks) return { ...base, state: 'empty' };
  if (!isWorkday(p, days, wd)) {
    // Show the usual day dimmed on days off.
    const shown = p.all.length ? p.all : Object.values(p.byDay).find((b) => b.length);
    return { ...base, blocks: shown, state: 'off', dayStart: shown[0].start, dayEnd: shown[shown.length - 1].end, next: nextWorkday(p, days, now) };
  }
  const dayStart = blocks[0].start;
  const dayEnd = blocks[blocks.length - 1].end;
  if (m < dayStart) return { ...base, state: 'before', dayStart, dayEnd, untilStart: dayStart - m, progress: 0 };
  if (m >= dayEnd) return { ...base, state: 'after', dayStart, dayEnd, progress: 1, next: nextWorkday(p, days, now) };
  const i = blocks.findIndex((b) => m >= b.start && m < b.end);
  const current = blocks[i];
  const nextBlock = blocks[i + 1] || null;
  return {
    ...base,
    state: 'during',
    dayStart,
    dayEnd,
    progress: (m - dayStart) / (dayEnd - dayStart),
    current,
    currentIndex: i,
    nextBlock,
    left: current.end - m,
    blockProgress: (m - current.start) / (current.end - current.start),
    dayLeft: dayEnd - m,
  };
}
