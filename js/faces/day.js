// Day planner: the working day as a ring (start at the top, clockwise). Centre shows
// the current block, time left in it, what's next and how much of the day remains.
// The inner ring fills through the current block and pulses amber near its end.

import { TAU, fmtDuration, fmtMins, fmtClock, tempStr, text } from '../util.js';
import { blockColor, dayStatus } from '../schedule.js';

const RING = 284;
const RING_W = 24;
const INNER = 222;

const angleFor = (m, s) => -Math.PI / 2 + ((m - s.dayStart) / (s.dayEnd - s.dayStart)) * TAU;

function arc(g, r, a0, a1, color, width, alpha = 1) {
  if (a1 <= a0) return;
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'butt';
  g.beginPath();
  g.arc(320, 320, r, a0, a1);
  g.stroke();
  g.restore();
}

export default function createDay() {
  return {
    render(g, env) {
      const { settings, now, sys, t } = env;
      const h24 = settings.clock24;
      const s = dayStatus(settings.day, now);
      env.dayStatus = s;

      g.fillStyle = '#07090f';
      g.fillRect(0, 0, 640, 640);
      const bg = g.createRadialGradient(320, 300, 40, 320, 320, 330);
      const accent = s.current ? blockColor(s.current.label) : '#5b8cff';
      bg.addColorStop(0, 'rgba(30,38,60,0.9)');
      bg.addColorStop(1, 'rgba(7,9,15,1)');
      g.fillStyle = bg;
      g.fillRect(0, 0, 640, 640);

      // Track
      arc(g, RING, 0, TAU, 'rgba(255,255,255,0.06)', RING_W);

      if (s.state === 'empty') {
        text(g, fmtClock(now, h24), 320, 300, { size: 96, weight: 200 });
        text(g, 'Add your schedule in settings', 320, 350, { size: 22, weight: 500, alpha: 0.7 });
        return;
      }

      // Blocks
      const gapA = 0.012;
      for (const b of s.blocks) {
        const a0 = angleFor(b.start, s) + gapA;
        const a1 = angleFor(b.end, s) - gapA;
        const col = blockColor(b.label);
        if (s.state === 'during' && now && b.end > s.now && b.start <= s.now) {
          const an = angleFor(s.now, s);
          arc(g, RING, a0, an, col, RING_W, 1);
          arc(g, RING, an, a1, col, RING_W, 0.3);
        } else {
          const past = s.state === 'after' || (s.state === 'during' && b.end <= s.now);
          const future = s.state === 'before' || (s.state === 'during' && b.start > s.now);
          arc(g, RING, a0, a1, col, RING_W, past ? 0.85 : future ? 0.3 : 0.25);
        }
      }

      // Hour ticks and labels
      const firstHour = Math.ceil(s.dayStart / 60) * 60;
      const span = s.dayEnd - s.dayStart;
      const labelEvery = span > 11 * 60 ? 120 : 60;
      for (let m = firstHour; m <= s.dayEnd; m += 60) {
        const a = angleFor(m, s);
        const c = Math.cos(a);
        const sn = Math.sin(a);
        g.strokeStyle = 'rgba(255,255,255,0.35)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(320 + c * (RING - RING_W / 2 - 4), 320 + sn * (RING - RING_W / 2 - 4));
        g.lineTo(320 + c * (RING - RING_W / 2 - 11), 320 + sn * (RING - RING_W / 2 - 11));
        g.stroke();
        if ((m - firstHour) % labelEvery === 0 && Math.abs(m - s.dayEnd) > 20) {
          const h = Math.floor(m / 60) % 24;
          const lbl = h24 ? String(h) : `${h % 12 || 12}`;
          text(g, lbl, 320 + c * (RING - 40), 320 + sn * (RING - 40) + 5, { size: 14, weight: 600, alpha: 0.45 });
        }
      }

      // "Now" marker
      if (s.state === 'during') {
        const a = angleFor(s.now, s);
        const x = 320 + Math.cos(a) * RING;
        const y = 320 + Math.sin(a) * RING;
        g.save();
        g.shadowColor = 'rgba(255,255,255,0.8)';
        g.shadowBlur = 14;
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x, y, 9, 0, TAU);
        g.fill();
        g.restore();
        g.fillStyle = '#0b0e16';
        g.beginPath();
        g.arc(x, y, 4, 0, TAU);
        g.fill();
      }

      const clock = fmtClock(now, h24);

      if (s.state === 'during') {
        const warn = s.left <= s.warn;
        const col = blockColor(s.current.label);
        // Inner ring: progress through this block
        arc(g, INNER, 0, TAU, 'rgba(255,255,255,0.06)', 6);
        const pulse = warn ? 0.55 + 0.45 * Math.sin(t * 5) : 1;
        arc(g, INNER, -Math.PI / 2, -Math.PI / 2 + s.blockProgress * TAU, warn ? '#ffb020' : col, 6, pulse);

        text(g, clock, 320, 176, { size: 24, weight: 500, alpha: 0.6 });
        text(g, s.current.label, 320, 240, { size: 38, weight: 600, color: col });
        text(g, fmtDuration(s.left), 320, 322, { size: 84, weight: 250, color: warn ? '#ffc04d' : '#fff', spacing: -2 });
        text(g, `left · until ${fmtMins(s.current.end, h24)}`, 320, 358, { size: 19, weight: 500, alpha: 0.6 });
        if (s.nextBlock) {
          text(g, 'NEXT', 320, 410, { size: 13, weight: 700, alpha: 0.45, spacing: 3 });
          text(g, `${s.nextBlock.label}  ${fmtMins(s.nextBlock.start, h24)}`, 320, 438, {
            size: 23, weight: 600, color: blockColor(s.nextBlock.label),
          });
        } else {
          text(g, 'Last block of the day', 320, 430, { size: 20, weight: 500, alpha: 0.6 });
        }
        text(g, `Day ${Math.round(s.progress * 100)}% · ${fmtDuration(s.dayLeft)} to go`, 320, 478, {
          size: 17, weight: 500, alpha: 0.5,
        });
      } else {
        text(g, clock, 320, 300, { size: 96, weight: 200, spacing: -2 });
        let line1 = '';
        let line2 = '';
        if (s.state === 'before') {
          line1 = `Day starts in ${fmtDuration(s.untilStart)}`;
          line2 = `First up: ${s.blocks[0].label} at ${fmtMins(s.blocks[0].start, h24)}`;
        } else if (s.state === 'after') {
          line1 = 'Done for today ✓';
          if (s.next) line2 = `${s.next.dayLabel} ${fmtMins(s.next.mins, h24)}`;
        } else if (s.state === 'off') {
          line1 = 'Day off — enjoy it';
          if (s.next) line2 = `Back ${s.next.dayLabel} ${fmtMins(s.next.mins, h24)}`;
        }
        text(g, line1, 320, 352, { size: 26, weight: 600, color: s.state === 'before' ? accent : '#fff', alpha: 0.9 });
        if (line2) text(g, line2, 320, 388, { size: 19, weight: 500, alpha: 0.55 });
      }

      if (settings.showStats && sys.cpuTemp != null) {
        const parts = [`CPU ${tempStr(sys.cpuTemp, settings.units)}`];
        if (sys.gpuTemp != null) parts.push(`GPU ${tempStr(sys.gpuTemp, settings.units)}`);
        text(g, parts.join('  ·  '), 320, s.state === 'during' ? 520 : 470, { size: 15, weight: 600, alpha: 0.35 });
      }
    },
  };
}
