// Lava lamp: metaballs whose colour tracks a temperature and whose speed tracks load.
// Rendered with WebGL (software fallback). A gauge around the edge shows where the
// temperature sits between "cool" and "hot".

import { TAU, clamp, ease, hex, invLerp, mix, ramp, rng, smoothstep, tempStr, pctStr, text, textWidth } from '../util.js';
import { chips, pill, sensorChips } from '../ui.js';

const P = (stops) => stops.map(([p, c]) => [p, hex(c)]);

export const PALETTES = {
  thermal: {
    name: 'Thermal (blue → red)',
    blob: P([[0, '#2fc4ff'], [0.4, '#7c5cff'], [0.68, '#ff7a2f'], [1, '#ff2a2a']]),
    core: P([[0, '#d6f6ff'], [0.4, '#e6dcff'], [0.68, '#ffe08a'], [1, '#fff1a6']]),
    top: P([[0, '#030b18'], [0.5, '#0e0620'], [1, '#1c0304']]),
    bottom: P([[0, '#0a2440'], [0.5, '#230c3d'], [1, '#430a06']]),
  },
  ocean: {
    name: 'Ocean (deep → aqua)',
    blob: P([[0, '#1d6bff'], [0.5, '#12c2c9'], [1, '#7cffb2']]),
    core: P([[0, '#bcd6ff'], [0.5, '#c4fffb'], [1, '#eaffd9']]),
    top: P([[0, '#020818'], [1, '#03141a']]),
    bottom: P([[0, '#06204a'], [1, '#063a36']]),
  },
  synth: {
    name: 'Synthwave (violet → pink)',
    blob: P([[0, '#7b2cff'], [0.5, '#ff3fb4'], [1, '#ff8a3d']]),
    core: P([[0, '#dcc6ff'], [0.5, '#ffd0ef'], [1, '#ffe2b8']]),
    top: P([[0, '#0b0420'], [1, '#1a0414']]),
    bottom: P([[0, '#26105a'], [1, '#4a0d33']]),
  },
};

// Each blob's influence fades to zero at REACH × its radius: f = ((1 - d²/R²)²) / NORM,
// normalised so a lone blob's edge (d = r) sits exactly at f = 1.
const REACH = 1.8;
const NORM = (1 - 1 / (REACH * REACH)) ** 2;

const SENSORS = {
  cpu: { label: 'CPU', temp: 'cpuTemp', load: 'cpuLoad' },
  gpu: { label: 'GPU', temp: 'gpuTemp', load: 'gpuLoad' },
  liquid: { label: 'Liquid', temp: 'liquidTemp', load: 'cpuLoad' },
};

export default function createLava() {
  const R = rng(7);
  const blobs = Array.from({ length: 8 }, () => ({
    px: R() * TAU, py: R() * TAU, pr: R() * TAU,
    sx: 0.1 + R() * 0.12, sy: 0.07 + R() * 0.08,
    ax: 60 + R() * 130, ay: 170 + R() * 100,
    r: 44 + R() * 30,
  }));
  const gl = createGl();
  window.__lavaRenderer = gl ? 'webgl' : 'software';
  let T = 0;
  let heat = null;
  let speed = 0.5;

  return {
    render(g, env) {
      const { sys, settings, dt } = env;
      const cfg = settings.lava;
      const sensor = SENSORS[cfg.sensor] || SENSORS.cpu;
      const temp = sys[sensor.temp];
      const load = sys[sensor.load];
      const range = cfg.ranges[cfg.sensor] || [35, 85];
      const pal = PALETTES[cfg.palette] || PALETTES.thermal;

      const h = temp == null ? 0.25 : invLerp(range[0], range[1], temp);
      heat = heat == null ? h : heat + (h - heat) * ease(dt, 0.8);
      speed += (0.3 + 1.5 * (load ?? 0.1) - speed) * ease(dt, 1.2);
      T += dt * speed;

      const blobC = ramp(pal.blob, heat);
      const coreC = ramp(pal.core, heat);
      const topC = ramp(pal.top, heat);
      const botC = ramp(pal.bottom, heat);

      // Blob positions in 640 units: [x, y, r²].
      const pts = blobs.map((b) => {
        const rr = b.r * (1 + 0.16 * Math.sin(T * 0.35 + b.pr));
        return [320 + b.ax * Math.sin(T * b.sx + b.px), 330 + b.ay * Math.sin(T * b.sy + b.py), (rr * REACH) ** 2];
      });
      // Wax pooled at the bottom and a little at the top, like a real lamp.
      pts.push([320, 715 + 12 * Math.sin(T * 0.4), (175 * REACH) ** 2]);
      pts.push([320, -60, (95 * REACH) ** 2]);

      const colors = { blobC, coreC, topC, botC };
      if (!(gl && gl.draw(g, pts, colors))) drawSoftware(g, pts, colors);

      // Glass: a soft vertical reflection and a gentle rim.
      const hl = g.createLinearGradient(130, 0, 290, 0);
      hl.addColorStop(0, 'rgba(255,255,255,0)');
      hl.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hl;
      g.fillRect(130, 0, 160, 640);
      const rim = g.createRadialGradient(320, 320, 270, 320, 320, 322);
      rim.addColorStop(0, 'rgba(0,0,0,0)');
      rim.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = rim;
      g.fillRect(0, 0, 640, 640);

      if (!cfg.showNumber) return;
      const units = settings.units;

      // Soft shade behind the readout so it stays legible over bright wax.
      const shade = g.createRadialGradient(320, 320, 0, 320, 320, 230);
      shade.addColorStop(0, 'rgba(0,0,0,0.30)');
      shade.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = shade;
      g.fillRect(0, 0, 640, 640);

      drawGauge(g, temp == null ? 0 : clamp(heat), env.t);

      text(g, sensor.label.toUpperCase(), 320, 206, { size: 26, weight: 900, spacing: 6, alpha: 0.9, shadow: 14 });
      text(g, tempStr(temp, units), 338, 352, { size: 176, weight: 800, spacing: -6, shadow: 30, shadowColor: 'rgba(0,0,0,.55)' });
      const sub = temp == null && env.waitingForCam ? 'Waiting for CAM…' : `${pctStr(load)} load`;
      const sw = textWidth(g, sub, 24, 800) + 40;
      pill(g, 320 - sw / 2, 384, sw, 44, { fill: 'rgba(0,0,0,0.35)', stroke: 'rgba(255,255,255,0.18)' });
      text(g, sub, 320, 414, { size: 24, weight: 800 });

      if (settings.showStats) {
        const items = sensorChips(sys, units, [cfg.sensor, 'ram']);
        chips(g, items, 320, 548, { fill: 'rgba(0,0,0,0.38)' });
      }
    },
  };
}

// Gauge hugging the edge: 270° sweep from bottom-left, clockwise, gap at the bottom.
const G0 = (3 * Math.PI) / 4;
const GSWEEP = (3 * Math.PI) / 2;
const GAUGE = P([[0, '#67e8f9'], [0.3, '#5eead4'], [0.5, '#a3e635'], [0.66, '#facc15'], [0.82, '#fb923c'], [1, '#f87171']]);
function drawGauge(g, h, t) {
  const R0 = 300;
  g.save();
  g.lineCap = 'round';
  g.lineWidth = 18;
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.beginPath();
  g.arc(320, 320, R0, G0, G0 + GSWEEP);
  g.stroke();
  const end = G0 + GSWEEP * Math.max(0.001, h);
  let stroke;
  if (g.createConicGradient) {
    stroke = g.createConicGradient(G0 - 0.08, 320, 320);
    for (let i = 0; i <= 10; i++) stroke.addColorStop((i / 10) * 0.77, rgbStr(ramp(GAUGE, i / 10)));
    stroke.addColorStop(1, rgbStr(ramp(GAUGE, 0)));
  } else stroke = rgbStr(ramp(GAUGE, h));
  g.strokeStyle = stroke;
  g.shadowColor = rgbStr(ramp(GAUGE, h), 0.8);
  g.shadowBlur = 16;
  g.beginPath();
  g.arc(320, 320, R0, G0, end);
  g.stroke();
  // knob
  const kx = 320 + Math.cos(end) * R0;
  const ky = 320 + Math.sin(end) * R0;
  g.shadowBlur = 18;
  g.shadowColor = 'rgba(255,255,255,0.7)';
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(kx, ky, 13 + Math.sin(t * 3) * 0.8, 0, TAU);
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = rgbStr(ramp(GAUGE, h));
  g.beginPath();
  g.arc(kx, ky, 6.5, 0, TAU);
  g.fill();
  g.restore();
}
const rgbStr = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ---- software renderer (fallback): low-res field, scaled up ----
let soft = null;
function drawSoftware(g, pts640, { blobC, coreC, topC, botC }) {
  const F = 160;
  if (!soft) {
    const c = document.createElement('canvas');
    c.width = c.height = F;
    const ctx = c.getContext('2d');
    soft = { c, ctx, img: ctx.createImageData(F, F) };
  }
  const s = F / 640;
  const pts = pts640.map(([x, y, r2]) => [x * s, y * s, r2 * s * s]);
  const d = soft.img.data;
  const n = pts.length;
  let o = 0;
  for (let y = 0; y < F; y++) {
    const bg = mix(topC, botC, y / (F - 1));
    for (let x = 0; x < F; x++) {
      let f = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const dx = x - p[0];
        const dy = y - p[1];
        const q = 1 - (dx * dx + dy * dy) / p[2];
        if (q > 0) f += q * q;
      }
      f /= NORM;
      const a = smoothstep(0.85, 1.15, f);
      const k = clamp((f - 1) / 1.2) * 0.8;
      const glow = Math.min(f, 1) * 0.32 * (1 - a);
      d[o] = (bg[0] + blobC[0] * glow) * (1 - a) + (blobC[0] + (coreC[0] - blobC[0]) * k) * a;
      d[o + 1] = (bg[1] + blobC[1] * glow) * (1 - a) + (blobC[1] + (coreC[1] - blobC[1]) * k) * a;
      d[o + 2] = (bg[2] + blobC[2] * glow) * (1 - a) + (blobC[2] + (coreC[2] - blobC[2]) * k) * a;
      d[o + 3] = 255;
      o += 4;
    }
  }
  soft.ctx.putImageData(soft.img, 0, 0);
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(soft.c, 0, 0, 640, 640);
  g.restore();
}

// ---- WebGL renderer: full resolution, crisp edges, almost no CPU ----
const MAX = 12;
const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FS = () => `precision highp float;
uniform vec3 uB[${MAX}];
uniform int uN;
uniform float uS;
uniform vec3 uBlob, uCore, uTop, uBot;
void main(){
  vec2 p = vec2(gl_FragCoord.x, 640.0 / uS - gl_FragCoord.y) * uS;
  float f = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uN) break;
    vec2 d = p - uB[i].xy;
    float q = max(0.0, 1.0 - dot(d, d) / uB[i].z);
    f += q * q;
  }
  f /= ${NORM.toFixed(6)};
  float a = smoothstep(0.95, 1.05, f);
  float k = clamp((f - 1.0) / 1.2, 0.0, 1.0) * 0.8;
  float glow = min(f, 1.0) * 0.32 * (1.0 - a);
  vec3 bg = mix(uTop, uBot, p.y / 640.0);
  vec3 col = (bg + uBlob * glow) * (1.0 - a) + mix(uBlob, uCore, k) * a;
  gl_FragColor = vec4(col, 1.0);
}`;

function createGl() {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 640;
    const gl = c.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    const sh = (type, src) => {
      const o = gl.createShader(type);
      gl.shaderSource(o, src);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      return o;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS()));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(prog, n);
    const U = { b: u('uB'), n: u('uN'), s: u('uS'), blob: u('uBlob'), core: u('uCore'), top: u('uTop'), bot: u('uBot') };
    const arr = new Float32Array(MAX * 3);
    let lost = false;
    c.addEventListener('webglcontextlost', () => (lost = true));
    const col = (v) => [v[0] / 255, v[1] / 255, v[2] / 255];
    return {
      draw(g, pts, { blobC, coreC, topC, botC }) {
        if (lost) return false;
        const n = Math.min(MAX, pts.length);
        for (let i = 0; i < n; i++) arr.set(pts[i], i * 3);
        gl.viewport(0, 0, c.width, c.height);
        gl.uniform3fv(U.b, arr);
        gl.uniform1i(U.n, n);
        gl.uniform1f(U.s, 640 / c.width);
        gl.uniform3fv(U.blob, col(blobC));
        gl.uniform3fv(U.core, col(coreC));
        gl.uniform3fv(U.top, col(topC));
        gl.uniform3fv(U.bot, col(botC));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        g.drawImage(c, 0, 0, 640, 640);
        return true;
      },
    };
  } catch {
    return null;
  }
}
