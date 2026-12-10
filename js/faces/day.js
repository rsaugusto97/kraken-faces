// Day planner: the working day as a soft, thick ring around the very edge (start at the
// top, clockwise). Each block is a rounded pill labelled along the curve; done blocks
// fade, the current one glows and fills up as time passes. The centre says what you're
// doing, how long is left (a seconds countdown near the end), and what's next.

import { TAU, fmtDuration, fmtMins, fmtClock, text, textWidth, FONT } from '../util.js';
import { blockColor, blockKind } from '../schedule.js';
import { chips, pill, sensorChips } from '../ui.js';

const RING = 290;
const RING_W = 46;
const CAP = RING_W / 2;

const angleFor = (m, s) => -Math.PI / 2 + ((m - s.dayStart) / (s.dayEnd - s.dayStart)) * TAU;

/** Rounded segment between two angles; tiny ones become dots. */
function segment(g, a0, a1, color, alpha, glow = 0) {
  const capA = (CAP + 3) / RING;
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.fillStyle = color;
  if (glow) {
    g.shadowColor = color;
    g.shadowBlur = glow;
  }
  if (a1 - a0 > capA * 2 + 0.01) {
    g.lineWidth = RING_W;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(320, 320, RING, a0 + capA, a1 - capA);
    g.stroke();
  } else {
    const am = (a0 + a1) / 2;
    const r = Math.max(8, Math.min(CAP, ((a1 - a0) * RING) / 2 - 2));
    g.beginPath();
    g.arc(320 + Math.cos(am) * RING, 320 + Math.sin(am) * RING, r, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Text along the ring, centred on angle `am`, upright on both halves of the circle. */
function arcText(g, str, am, color, size = 15) {
  g.save();
  g.font = `900 ${size}px ${FONT}`;
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const spacing = 1.6;
  const widths = [...str].map((ch) => g.measureText(ch).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  const bottom = Math.sin(am) > 0.15; // lower half: write the other way so it isn't upside down
  const dir = bottom ? -1 : 1;
  let a = am - (dir * total) / 2 / RING;
  [...str].forEach((ch, i) => {
    const w = widths[i];
    const ac = a + (dir * (w - spacing)) / 2 / RING;
    g.save();
    g.translate(320 + Math.cos(ac) * RING, 320 + Math.sin(ac) * RING);
    g.rotate(ac + (bottom ? -Math.PI / 2 : Math.PI / 2));
    g.fillText(ch, 0, 1);
    g.restore();
    a += (dir * w) / RING;
  });
  g.restore();
}

function icon(g, kind, x, y, color) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (kind === 'focus') {
    g.beginPath();
    g.arc(0, 0, 17, 0, TAU);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 8, 0, TAU);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 2.5, 0, TAU);
    g.fill();
  } else if (kind === 'break') {
    // coffee cup with steam
    g.beginPath();
    g.moveTo(-14, -4);
    g.lineTo(-12, 14);
    g.quadraticCurveTo(-11, 18, -6, 18);
    g.lineTo(6, 18);
    g.quadraticCurveTo(11, 18, 12, 14);
    g.lineTo(14, -4);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(16, 5, 6, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    g.lineWidth = 3;
    for (const sx of [-6, 3]) {
      g.beginPath();
      g.moveTo(sx, -9);
      g.quadraticCurveTo(sx - 4, -14, sx, -18);
      g.quadraticCurveTo(sx + 4, -22, sx, -26);
      g.stroke();
    }
  } else if (kind === 'meal') {
    // bowl with chopsticks
    g.beginPath();
    g.moveTo(-19, -2);
    g.lineTo(19, -2);
    g.arc(0, -2, 19, 0, Math.PI);
    g.closePath();
    g.fill();
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(4, -6);
    g.lineTo(16, -24);
    g.moveTo(10, -6);
    g.lineTo(21, -20);
    g.stroke();
  } else if (kind === 'meeting') {
    // two chat bubbles
    const bubble = (bx, by, w, h, flip) => {
      g.beginPath();
      g.moveTo(bx - w / 2 + 8, by - h / 2);
      g.arcTo(bx + w / 2, by - h / 2, bx + w / 2, by + h / 2, 8);
      g.arcTo(bx + w / 2, by + h / 2, bx - w / 2, by + h / 2, 8);
      g.lineTo(bx + (flip ? 6 : -6), by + h / 2);
      g.lineTo(bx + (flip ? 12 : -12), by + h / 2 + 7);
      g.lineTo(bx + (flip ? 1 : -1), by + h / 2);
      g.arcTo(bx - w / 2, by + h / 2, bx - w / 2, by - h / 2, 8);
      g.arcTo(bx - w / 2, by - h / 2, bx + w / 2, by - h / 2, 8);
      g.closePath();
    };
    bubble(-7, -6, 28, 20, false);
    g.fill();
    g.globalAlpha = 0.6;
    bubble(9, 6, 26, 18, true);
    g.fill();
  } else {
    g.beginPath();
    g.moveTo(0, -18);
    g.quadraticCurveTo(0, 0, 18, 0);
    g.quadraticCurveTo(0, 0, 0, 18);
    g.quadraticCurveTo(0, 0, -18, 0);
    g.quadraticCurveTo(0, 0, 0, -18);
    g.fill();
  }
  g.restore();
}

const pad = (n) => String(n).padStart(2, '0');

export default function createDay() {
  return {
    render(g, env) {
      const { settings, now, sys, t } = env;
      const h24 = settings.clock24;
      const s = env.dayStatus;
      const cur = s.current;
      const accent = cur ? blockColor(cur.label) : '#7ea6ff';

      // Background: soft navy with a glow tinted by the current block.
      const bg = g.createLinearGradient(0, 0, 0, 640);
      bg.addColorStop(0, '#141c33');
      bg.addColorStop(1, '#0b1020');
      g.fillStyle = bg;
      g.fillRect(0, 0, 640, 640);
      const glow = g.createRadialGradient(320, 300, 20, 320, 320, 300);
      glow.addColorStop(0, accent);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = s.state === 'during' ? 0.16 : 0.07;
      g.fillStyle = glow;
      g.fillRect(0, 0, 640, 640);
      g.restore();

      // Track
      g.save();
      g.strokeStyle = 'rgba(255,255,255,0.05)';
      g.lineWidth = RING_W;
      g.beginPath();
      g.arc(320, 320, RING, 0, TAU);
      g.stroke();
      g.restore();

      if (s.state === 'empty') {
        text(g, fmtClock(now, h24), 320, 330, { size: 120, weight: 800, spacing: -3 });
        text(g, 'Add your schedule in settings', 320, 385, { size: 26, weight: 800, alpha: 0.7 });
        return;
      }

      // Blocks
      for (let i = 0; i < s.blocks.length; i++) {
        const b = s.blocks[i];
        const a0 = angleFor(b.start, s);
        const a1 = angleFor(b.end, s);
        const col = blockColor(b.label);
        const isCur = s.state === 'during' && i === s.currentIndex;
        const done = s.state === 'after' || (s.state === 'during' && b.end <= s.now);
        if (isCur) {
          segment(g, a0, a1, col, 0.35);
          const an = angleFor(s.now, s);
          const capA = (CAP + 3) / RING;
          // filled part, at least a dot so it reads as "started"
          segment(g, a0, Math.max(an + capA, a0 + capA * 2 + 0.02), col, 1, 18);
        } else {
          segment(g, a0, a1, col, done ? 0.2 : s.state === 'off' ? 0.28 : 0.72);
        }
        // Label along the ring if it fits.
        const label = b.label.toUpperCase();
        const room = (a1 - a0) * RING - RING_W - 6;
        const w = textWidth(g, label, 15, 900) + label.length * 1.6;
        if (w < room && !isCur) {
          const ink = done ? 'rgba(255,255,255,0.5)' : '#0d1430';
          arcText(g, label, (a0 + a1) / 2, ink);
        }
      }

      // Hour dots and labels just inside the ring
      const span = s.dayEnd - s.dayStart;
      const every = span > 11 * 60 ? 120 : 60;
      for (let m = Math.ceil(s.dayStart / 60) * 60; m < s.dayEnd; m += 60) {
        const a = angleFor(m, s);
        const c = Math.cos(a);
        const sn = Math.sin(a);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.beginPath();
        g.arc(320 + c * 254, 320 + sn * 254, 2.4, 0, TAU);
        g.fill();
        const underChips = settings.showStats && sn > 0.72; // keep the bottom clear for the stat chips
        if ((m - Math.ceil(s.dayStart / 60) * 60) % every === 0 && !underChips) {
          const h = Math.floor(m / 60) % 24;
          const lbl = h24 ? String(h) : `${h % 12 || 12}`;
          text(g, lbl, 320 + c * 234, 320 + sn * 234 + 6, { size: 17, weight: 800, alpha: 0.4 });
        }
      }

      // "Now" knob
      if (s.state === 'during') {
        const a = angleFor(s.now, s);
        const x = 320 + Math.cos(a) * RING;
        const y = 320 + Math.sin(a) * RING;
        g.save();
        g.shadowColor = 'rgba(255,255,255,0.9)';
        g.shadowBlur = 18;
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x, y, 15 + Math.sin(t * 3) * 1, 0, TAU);
        g.fill();
        g.restore();
        g.fillStyle = accent;
        g.beginPath();
        g.arc(x, y, 7, 0, TAU);
        g.fill();
      }

      const clock = fmtClock(now, h24);

      if (s.state === 'during') {
        const warn = s.left <= s.warn;
        const kind = blockKind(cur.label);
        text(g, clock, 320, 150, { size: 26, weight: 800, alpha: 0.55 });
        icon(g, kind, 320, 194, accent);
        text(g, cur.label, 320, 262, { size: 42, weight: 900, color: accent });
        let big;
        if (warn) {
          const secs = Math.max(0, Math.ceil(s.left * 60));
          big = `${Math.floor(secs / 60)}:${pad(secs % 60)}`;
        } else big = fmtDuration(s.left);
        const pulse = warn ? 0.75 + 0.25 * Math.sin(t * 5) : 1;
        text(g, big, 320, 346, { size: 92, weight: 800, spacing: -2, color: warn ? '#ffc65c' : '#ffffff', alpha: pulse });
        text(g, `left · until ${fmtMins(cur.end, h24)}`, 320, 384, { size: 22, weight: 800, alpha: 0.55 });
        if (s.nextBlock) {
          const nb = s.nextBlock;
          const line = `${nb.label}  ${fmtMins(nb.start, h24)}`;
          const lw = textWidth(g, line, 23, 900);
          const tw = textWidth(g, 'NEXT', 14, 900) + 6;
          const w = 22 + tw + 10 + lw + 22;
          pill(g, 320 - w / 2, 408, w, 46, { fill: 'rgba(255,255,255,0.07)', stroke: 'rgba(255,255,255,0.12)' });
          text(g, 'NEXT', 320 - w / 2 + 22, 437, { size: 14, weight: 900, align: 'left', alpha: 0.5, spacing: 2 });
          text(g, line, 320 - w / 2 + 22 + tw + 10, 439, { size: 23, weight: 900, align: 'left', color: blockColor(nb.label) });
        } else {
          text(g, 'Last block today', 320, 440, { size: 23, weight: 800, alpha: 0.6 });
        }
        text(g, `Day ${Math.round(s.progress * 100)}%  ·  ${fmtDuration(s.dayLeft)} to go`, 320, 486, {
          size: 19, weight: 800, alpha: 0.45,
        });
      } else {
        text(g, clock, 320, 318, { size: 120, weight: 800, spacing: -3 });
        let line1 = '';
        let line2 = '';
        if (s.state === 'before') {
          line1 = `Starts in ${fmtDuration(s.untilStart)}`;
          line2 = `First: ${s.blocks[0].label} at ${fmtMins(s.blocks[0].start, h24)}`;
        } else if (s.state === 'after') {
          line1 = 'Done for today ✓';
          if (s.next) line2 = `${s.next.dayLabel} at ${fmtMins(s.next.mins, h24)}`;
        } else if (s.state === 'off') {
          line1 = 'Day off — enjoy it';
          if (s.next) line2 = `Back ${s.next.dayLabel} at ${fmtMins(s.next.mins, h24)}`;
        }
        text(g, line1, 320, 372, { size: 30, weight: 900, color: s.state === 'before' ? accent : '#ffffff' });
        if (line2) text(g, line2, 320, 410, { size: 22, weight: 800, alpha: 0.55 });
      }

      if (settings.showStats) {
        const items = sensorChips(sys, settings.units, ['liquid', 'ram']);
        chips(g, items, 320, s.state === 'during' ? 532 : 470, { size: 19, labelSize: 12, h: 38, fill: 'rgba(255,255,255,0.06)' });
      }
    },
  };
}
