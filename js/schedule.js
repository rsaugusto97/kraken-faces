// The day planner's schedule: one block per line, "HH:MM Label". A block runs until
// the next line's time. A line labelled "End" (or "Done" / "-") closes the day.
//
//   09:00 Focus
//   12:30 Lunch
//   13:30 Meeting
//   17:30 End

import { DAY_NAMES, minsOf } from './util.js';

const END = /^(end|done|-|stop|finish)$/i;
export const BREAK = /(break|lunch|walk|rest|coffee|stretch|snack|gym|pause)/i;
export const MEETING = /(meet|stand-?up|call|sync|1:1|one.on.one|review|interview|demo|retro|plan)/i;
const FOCUS = /(focus|deep|work|code|build|write|design|admin|email|study|learn|read)/i;

export function parseSchedule(text) {
  const items = [];
  for (const raw of String(text || '').split('\n')) {
    const m = raw.trim().match(/^(\d{1,2})[:.h](\d{2})\s*(?:[-–—:]\s*)?(.*)$/i);
    if (!m) continue;
    const h = +m[1];
    const mm = +m[2];
    if (h > 24 || mm > 59) continue;
    items.push({ start: h * 60 + mm, label: (m[3] || '').trim() || 'Block' });
  }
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

export function blockKind(label) {
  if (BREAK.test(label)) return 'break';
  if (MEETING.test(label)) return 'meeting';
  if (FOCUS.test(label)) return 'focus';
  return 'other';
}

const KIND_COLORS = { focus: '#5b8cff', break: '#34d399', meeting: '#c084fc', other: null };

export function blockColor(label) {
  const c = KIND_COLORS[blockKind(label)];
  if (c) return c;
  let h = 0;
  for (const ch of label.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${(h + 20) % 360} 80% 64%)`;
}

let cacheText = null;
let cacheBlocks = [];
function blocksFor(text) {
  if (text !== cacheText) {
    cacheText = text;
    cacheBlocks = parseSchedule(text);
  }
  return cacheBlocks;
}

/** Next working day after `now` (as a Date at its start time), or null. */
function nextWorkday(days, startMins, now) {
  for (let i = 1; i <= 7; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    if (days.includes(d.getDay())) {
      d.setHours(0, 0, 0, 0);
      d.setMinutes(startMins);
      return d;
    }
  }
  return null;
}

/**
 * Where we are in the day.
 * state: 'off' (not a workday), 'before', 'during', 'after', 'empty' (no blocks).
 */
export function dayStatus(daySettings, now) {
  const blocks = blocksFor(daySettings.schedule);
  const days = daySettings.days || [];
  const m = minsOf(now);
  const base = { blocks, now: m, warn: daySettings.warn ?? 5 };
  if (!blocks.length) return { ...base, state: 'empty' };
  const start = blocks[0].start;
  const end = blocks[blocks.length - 1].end;
  const dayStart = start;
  const dayEnd = end;
  const workday = days.includes(now.getDay());
  const fmtNext = (d) => {
    if (!d) return null;
    const diffDays = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
    return { date: d, dayLabel: diffDays === 1 ? 'Tomorrow' : DAY_NAMES[d.getDay()], mins: start };
  };
  if (!workday) return { ...base, state: 'off', dayStart, dayEnd, next: fmtNext(nextWorkday(days, start, now)) };
  if (m < start) return { ...base, state: 'before', dayStart, dayEnd, untilStart: start - m, progress: 0 };
  if (m >= end) {
    return { ...base, state: 'after', dayStart, dayEnd, progress: 1, next: fmtNext(nextWorkday(days, start, now)) };
  }
  const i = blocks.findIndex((b) => m >= b.start && m < b.end);
  const current = blocks[i];
  const nextBlock = blocks[i + 1] || null;
  return {
    ...base,
    state: 'during',
    dayStart,
    dayEnd,
    progress: (m - start) / (end - start),
    current,
    currentIndex: i,
    nextBlock,
    left: current.end - m,
    blockProgress: (m - current.start) / (current.end - current.start),
    dayLeft: end - m,
  };
}
