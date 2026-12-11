// The cozy room: a window onto the real weather, a lamp that comes on after dark, a rug,
// a plant he looks after. A round version for the cooler and a wide one for the desktop.

import { TAU, clamp, hex, mix, rgb } from '../util.js';
import { createView, outside } from './common.js';

const WALL_DAY = hex('#f1dcc0');
const WALL_NIGHT = hex('#3a3352');
const FLOOR_DAY = hex('#b9835a');
const FLOOR_NIGHT = hex('#4a3532');
const WOOD = '#8a5a3c';
const CURTAIN = '#d9735f';

function wall(g, x, y, w, h, dark, u) {
  const c = mix(WALL_DAY, WALL_NIGHT, dark * 0.85);
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, rgb(mix(c, hex('#ffffff'), 0.06)));
  grad.addColorStop(1, rgb(mix(c, hex('#000000'), 0.08)));
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
  // soft stripes
  g.fillStyle = `rgba(255,255,255,${0.07 * (1 - dark)})`;
  const step = 46 * u;
  for (let sx = x; sx < x + w; sx += step) g.fillRect(sx, y, step * 0.42, h);
}

function floor(g, x, y, w, h, dark, u) {
  const c = mix(FLOOR_DAY, FLOOR_NIGHT, dark * 0.85);
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, rgb(mix(c, hex('#000000'), 0.12)));
  grad.addColorStop(1, rgb(c));
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
  g.strokeStyle = `rgba(60,30,10,${0.25 - dark * 0.1})`;
  g.lineWidth = 2 * u;
  let gap = 14 * u;
  for (let yy = y + gap; yy < y + h; yy += gap, gap *= 1.35) {
    g.beginPath();
    g.moveTo(x, yy);
    g.lineTo(x + w, yy);
    g.stroke();
  }
  // skirting board
  g.fillStyle = rgb(mix(hex('#fff6ea'), hex('#6b6080'), dark * 0.8));
  g.fillRect(x, y - 10 * u, w, 12 * u);
}

function windowFrame(g, view, env, x, y, w, h, u, o) {
  // the view
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  view.draw(g, env, x, y, w, h, 300);
  // glass sheen
  const sheen = g.createLinearGradient(x, y, x + w, y + h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.06)');
  g.fillStyle = sheen;
  g.fillRect(x, y, w, h);
  // raindrops on the glass
  if (o.kind === 'rain' || o.kind === 'storm') {
    g.fillStyle = 'rgba(220,235,255,0.5)';
    for (let i = 0; i < 26; i++) {
      const px = x + ((i * 137.5) % w);
      const py = y + ((i * 61 + env.t * (20 + (i % 5) * 9) * u) % h);
      g.beginPath();
      g.ellipse(px, py, 2.4 * u, 4 * u, 0, 0, TAU);
      g.fill();
    }
  }
  g.restore();
  // frame
  const f = 14 * u;
  g.strokeStyle = WOOD;
  g.lineWidth = f;
  g.strokeRect(x - f / 2, y - f / 2, w + f, h + f);
  g.lineWidth = f * 0.6;
  g.beginPath();
  g.moveTo(x + w / 2, y);
  g.lineTo(x + w / 2, y + h);
  g.moveTo(x, y + h * 0.45);
  g.lineTo(x + w, y + h * 0.45);
  g.stroke();
  // sill
  g.fillStyle = '#a06c48';
  g.fillRect(x - f * 2, y + h + f * 0.4, w + f * 4, f * 1.2);
}

function curtain(g, x, top, w, h, side, t, u) {
  g.save();
  g.fillStyle = CURTAIN;
  g.beginPath();
  const sway = Math.sin(t * 0.6 + side) * 4 * u;
  g.moveTo(x, top);
  g.lineTo(x + w, top);
  g.quadraticCurveTo(x + w * (side < 0 ? 0.35 : 0.65) + sway, top + h * 0.55, x + w * (side < 0 ? 0.75 : 0.25) + sway, top + h);
  g.lineTo(side < 0 ? x : x + w, top + h);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(120,40,30,0.25)';
  g.lineWidth = 3 * u;
  for (let i = 1; i < 3; i++) {
    g.beginPath();
    g.moveTo(x + (w * i) / 3, top);
    g.lineTo(x + (w * i) / 3 + (side < 0 ? 1 : -1) * w * 0.15 + sway, top + h * 0.8);
    g.stroke();
  }
  // rail
  g.fillStyle = WOOD;
  g.fillRect(x - 6 * u, top - 8 * u, w + 12 * u, 8 * u);
  g.restore();
}

function lamp(g, x, base, height, dark, u) {
  g.save();
  g.fillStyle = '#4a4458';
  g.beginPath();
  g.ellipse(x, base, 34 * u, 9 * u, 0, 0, TAU);
  g.fill();
  g.fillRect(x - 3 * u, base - height, 6 * u, height);
  const top = base - height;
  // shade
  g.fillStyle = dark > 0.3 ? '#ffe3a3' : '#f4c27a';
  g.beginPath();
  g.moveTo(x - 30 * u, top);
  g.lineTo(x + 30 * u, top);
  g.lineTo(x + 52 * u, top + 62 * u);
  g.lineTo(x - 52 * u, top + 62 * u);
  g.closePath();
  g.fill();
  g.restore();
  return { x, y: top + 40 * u };
}

function lampGlow(g, at, dark, r) {
  if (dark < 0.05) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const glow = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
  glow.addColorStop(0, `rgba(255,200,120,${0.4 * dark})`);
  glow.addColorStop(0.4, `rgba(255,170,90,${0.16 * dark})`);
  glow.addColorStop(1, 'rgba(255,160,80,0)');
  g.fillStyle = glow;
  g.fillRect(at.x - r, at.y - r, r * 2, r * 2);
  g.restore();
}

function plant(g, x, base, s, grow, t) {
  g.save();
  g.translate(x, base);
  g.scale(s, s);
  // pot
  g.fillStyle = '#c96f4a';
  g.beginPath();
  g.moveTo(-40, -70);
  g.lineTo(40, -70);
  g.lineTo(30, 0);
  g.lineTo(-30, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#b05e3c';
  g.fillRect(-44, -80, 88, 14);
  // leaves: more and taller as he looks after it
  const n = 5 + Math.round(grow * 5);
  const tall = 90 + grow * 120;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 1.9;
    const len = tall * (0.65 + ((i * 37) % 10) / 28);
    const sway = Math.sin(t * 0.9 + i) * 0.04;
    g.save();
    g.translate(0, -78);
    g.rotate(a + Math.PI / 2 + sway);
    g.fillStyle = i % 2 ? '#3f9b5f' : '#55b56f';
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(22, -len * 0.5, 0, -len);
    g.quadraticCurveTo(-22, -len * 0.5, 0, 0);
    g.fill();
    g.restore();
  }
  if (grow > 0.7) {
    g.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(-30 + i * 30, -78 - tall * (0.7 + (i % 2) * 0.2), 9, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

function rug(g, cx, cy, rx, ry, dark) {
  g.save();
  g.fillStyle = rgb(mix(hex('#5b8fd9'), hex('#2a3b66'), dark * 0.7));
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  g.fill();
  g.strokeStyle = rgb(mix(hex('#ffd166'), hex('#6b5a3a'), dark * 0.7));
  g.lineWidth = ry * 0.12;
  g.beginPath();
  g.ellipse(cx, cy, rx * 0.78, ry * 0.72, 0, 0, TAU);
  g.stroke();
  g.restore();
}

function nightShade(g, x, y, w, h, dark) {
  if (dark < 0.02) return;
  g.fillStyle = `rgba(12,8,36,${0.38 * dark})`;
  g.fillRect(x, y, w, h);
}

// ---- cooler (640×640, round) ----

export function createRoomCooler() {
  const view = createView();
  return {
    render(g, env) {
      const { t } = env;
      const o = outside(env);
      const u = 1;
      wall(g, 0, 0, 640, 470, o.dark, u);
      windowFrame(g, view, env, 190, 96, 260, 214, u, o);
      curtain(g, 150, 84, 70, 250, -1, t, u);
      curtain(g, 420, 84, 70, 250, 1, t, u);
      floor(g, 0, 470, 640, 170, o.dark, u);
      rug(g, 320, 586, 220, 44, o.dark);
      const light = lamp(g, 96, 540, 250, o.dark, u);
      plant(g, 548, 548, 0.8, env.home ? env.home.garden : 0.5, t);
      nightShade(g, 0, 0, 640, 640, o.dark);
      lampGlow(g, light, o.dark, 330);
    },
  };
}

// ---- desktop (any size) ----

export function createRoomDesk() {
  const view = createView();
  return {
    id: 'room',
    indoors: true,
    layout(W, H) {
      const u = Math.min(H / 1080, W / 1500);
      const floorY = H * 0.7;
      const ground = H * 0.86;
      const winW = Math.min(W * 0.3, 620 * u);
      const winX = W * 0.4 - winW / 2;
      const winY = H * 0.1;
      const winH = H * 0.42;
      const bedX = W * 0.03;
      const bedW = 440 * u;
      const deskW = 380 * u;
      const deskX = Math.min(W * 0.66, W - deskW - 280 * u);
      const board = { x: winX + winW + 70 * u, y: H * 0.1, w: 340 * u };
      return {
        u, W, H, floorY, ground, winX, winY, winW, winH, bedX, bedW, deskX, deskW, board,
        scale: 0.62 * u,
        spots: {
          hatch: { x: W * 0.42, y: ground },
          rug: { x: W * 0.42, y: ground },
          bed: { x: bedX + bedW * 0.55, y: floorY + 40 * u },
          plant: { x: winX + 150 * u, y: ground },
          window: { x: winX + winW * 0.62, y: ground },
          desk: { x: deskX + deskW * 0.5, y: ground },
          board: { x: board.x + board.w / 2, y: ground },
          middle: { x: W * 0.52, y: ground },
          rock: { x: deskX + deskW * 0.5, y: ground },
        },
      };
    },
    back(g, env, L) {
      const { t } = env;
      const { u, W, H } = L;
      const o = outside(env);
      wall(g, 0, 0, W, L.floorY, o.dark, u);
      windowFrame(g, view, env, L.winX, L.winY, L.winW, L.winH, u, o);
      curtain(g, L.winX - 70 * u, L.winY - 18 * u, 110 * u, L.winH + 60 * u, -1, t, u);
      curtain(g, L.winX + L.winW - 40 * u, L.winY - 18 * u, 110 * u, L.winH + 60 * u, 1, t, u);
      floor(g, 0, L.floorY, W, H - L.floorY, o.dark, u);
      rug(g, W * 0.42, L.ground + 6 * u, 330 * u, 60 * u, o.dark);
      // bed
      const by = L.floorY + 110 * u;
      g.fillStyle = WOOD;
      g.fillRect(L.bedX, by - 160 * u, 26 * u, 200 * u);
      g.fillRect(L.bedX + L.bedW - 20 * u, by - 90 * u, 20 * u, 130 * u);
      g.fillStyle = '#f7f2ea';
      g.fillRect(L.bedX + 20 * u, by - 70 * u, L.bedW - 40 * u, 60 * u);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(L.bedX + 90 * u, by - 82 * u, 60 * u, 24 * u, 0, 0, TAU);
      g.fill();
      g.fillStyle = WOOD;
      g.fillRect(L.bedX + 10 * u, by - 12 * u, L.bedW - 20 * u, 26 * u);
      // bookshelf
      const shX = W - 250 * u;
      const shTop = L.floorY - 330 * u;
      g.fillStyle = WOOD;
      g.fillRect(shX, shTop, 210 * u, L.floorY - shTop + 30 * u);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 4; i++) g.fillRect(shX + 12 * u, shTop + 14 * u + i * 86 * u, 186 * u, 70 * u);
      const books = ['#c0504d', '#4f81bd', '#9bbb59', '#f2c14e', '#8064a2', '#4bacc6'];
      for (let i = 0; i < 4; i++) {
        let bx = shX + 16 * u;
        for (let k = 0; k < 7; k++) {
          const bw = (14 + ((k * 7 + i * 3) % 9)) * u;
          const bh = (52 + ((k * 13 + i) % 16)) * u;
          g.fillStyle = books[(k + i) % books.length];
          g.fillRect(bx, shTop + 84 * u + i * 86 * u - bh, bw, bh);
          bx += bw + 3 * u;
          if (bx > shX + 190 * u) break;
        }
      }
      // desk with a laptop and a mug
      const dTop = L.floorY + 10 * u;
      g.fillStyle = '#9c6b47';
      g.fillRect(L.deskX, dTop - 20 * u, L.deskW, 22 * u);
      g.fillRect(L.deskX + 14 * u, dTop, 16 * u, 150 * u);
      g.fillRect(L.deskX + L.deskW - 30 * u, dTop, 16 * u, 150 * u);
      g.fillStyle = '#3a3f4b';
      g.fillRect(L.deskX + 120 * u, dTop - 100 * u, 140 * u, 82 * u);
      g.fillStyle = o.dark > 0.3 ? '#7fc8ff' : '#5a8fc0';
      g.fillRect(L.deskX + 128 * u, dTop - 92 * u, 124 * u, 66 * u);
      g.fillStyle = '#f2f2f2';
      g.fillRect(L.deskX + 300 * u, dTop - 52 * u, 34 * u, 32 * u);
      // plant
      plant(g, L.winX + 40 * u, L.ground + 10 * u, 1.3 * u, env.home ? env.home.garden : 0.5, t);
      // lamp by the bed
      L.light = lamp(g, L.bedX + L.bedW + 70 * u, L.floorY + 100 * u, 300 * u, o.dark, u);
      L.dark = o.dark;
    },
    /** Drawn over Drip: the night shade and the lamp's glow. */
    front(g, env, L) {
      nightShade(g, 0, 0, L.W, L.H, L.dark);
      lampGlow(g, L.light, L.dark, 520 * L.u);
      if (L.dark > 0.3) lampGlow(g, { x: L.deskX + 190 * L.u, y: L.floorY - 50 * L.u }, L.dark * 0.5, 200 * L.u);
    },
    boardStyle: { bg: '#d9a86c', frame: '#8a5a3c', ink: '#3b2414', sub: '#5e3d24', empty: 'rgba(60,30,10,0.22)', rule: 'rgba(60,30,10,0.25)' },
  };
}
