// Stylized 3D reef, fixed camera, raymarched in one WebGL2 fragment shader.
// Test only: is real light, fog, shadow and form the missing ingredient?
// ?t=seconds to render at, ?night=1

const q = new URLSearchParams(location.search);

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;

const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform vec2 res; uniform float t, night;

// ---------- noise ----------
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n3(p); p*=2.03; a*=.5; } return s; }
float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }

float smin(float a, float b, float k){ float h = clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }

// ---------- the scene ----------
// materials: 1 sand, 2 rock, 3 coral pink, 4 coral orange, 5 coral purple, 6 kelp, 7 pipe glass, 8 brass, 9 teal coral
float sandH(vec2 p){
  float h = 0.12*sin(p.x*0.35+0.5)*sin(p.y*0.4) + 0.05*n2(p*0.8);
  h += 0.018*sin(p.x*3.0 + p.y*1.2 + n2(p*0.5)*3.0); // ripples
  h -= 0.35*smoothstep(4.0, 12.0, -p.y)*0.0;
  return h;
}

vec2 map(vec3 p){
  // sand
  float d = p.y - sandH(p.xz);
  vec2 res = vec2(d*0.8, 1.0);
  // the arch, left: a bent tube of lumpy rock
  vec3 q = p - vec3(-4.6, -0.2, 4.5);
  q.xz *= mat2(0.92,0.39,-0.39,0.92);
  vec2 tq = vec2(length(q.xy) - 3.2, q.z);
  float arch = length(tq) - 0.95;
  arch = max(arch, -q.y - 0.4);
  float lump = fbm(p*1.3)*0.55;
  arch += 0.25 - lump;
  // boulders
  float b1 = length(p - vec3(-1.6, 0.0, 1.8)) - 0.85 + fbm(p*2.0)*0.3;
  float b2 = length(p - vec3(4.6, -0.1, 3.0)) - 1.3 + fbm(p*1.6)*0.45;
  float b3 = length(p - vec3(2.6, -0.2, 6.5)) - 1.6 + fbm(p*1.4)*0.5;
  float rock = smin(arch, smin(b1, smin(b2, b3, 0.4), 0.4), 0.5);
  rock = smin(rock, d, 0.35);
  if (rock < res.x) res = vec2(rock, 2.0);
  // coral: clusters of soft balls (bubble coral) on rocks
  float cp = 1e5, co = 1e5, cu = 1e5, ct = 1e5;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    vec3 c = vec3(-4.6, -0.2, 4.5) + vec3(cos(1.0+fi*0.55)*3.4, sin(0.6+fi*0.4)*3.0 + 0.3, -0.4 + mod(fi,2.0)*0.6);
    float s = length(p - c) - (0.3 + 0.1*sin(fi*2.3));
    if (i % 3 == 0) cp = min(cp, s); else if (i % 3 == 1) co = min(co, s); else cu = min(cu, s);
  }
  cp = min(cp, length(p - vec3(4.0, 1.05, 2.8)) - 0.5);
  co = min(co, length(p - vec3(5.0, 0.95, 3.4)) - 0.42);
  cu = min(cu, length(p - vec3(-1.2, 0.75, 1.6)) - 0.32);
  ct = min(length(p - vec3(-2.1, 0.55, 2.0)) - 0.28, length(p - vec3(3.6, 0.55, 2.0)) - 0.3);
  ct = min(ct, length(p - vec3(2.2, 1.2, 5.8)) - 0.55);
  cp = min(cp, length(p - vec3(3.1, 1.5, 6.6)) - 0.6);
  float bump = 0.03*sin(p.x*14.0)*sin(p.y*14.0)*sin(p.z*14.0);
  cp += bump; co += bump; cu += bump; ct += bump*1.2;
  if (cp < res.x) res = vec2(cp, 3.0);
  if (co < res.x) res = vec2(co, 4.0);
  if (cu < res.x) res = vec2(cu, 5.0);
  if (ct < res.x) res = vec2(ct, 9.0);
  // kelp: swaying ribbons
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 base = vec2(-6.0 + fi*3.1 + sin(fi*7.3), 7.0 + cos(fi*3.1)*2.5);
    vec3 kp = p - vec3(base.x, 0.0, base.y);
    float sway = sin(t*0.6 + fi + p.y*0.5)*0.25*p.y*0.25;
    kp.x -= sway;
    float k = max(length(kp.xz) - 0.08, p.y - (6.0 + fi*0.4));
    // leaves
    float ly = mod(p.y, 0.6) - 0.3;
    vec3 lp = vec3(kp.x - sign(sin(floor(p.y/0.6)*3.0))*0.32, ly + (kp.x)*0.5, kp.z);
    float leaf = length(lp*vec3(0.7, 2.2, 5.0)) - 0.3;
    k = min(k, max(leaf*0.5, p.y - (6.0 + fi*0.4)));
    if (k < res.x) res = vec2(k, 6.0);
  }
  // the glass pipe from the cooler, right side, with a brass mouth
  vec3 pp = p - vec3(3.3, 0.0, 2.2);
  float pipe = max(length(pp.xz) - 0.26, -pp.y + 1.1);
  vec3 ep = p - vec3(3.3, 1.1, 2.2); // elbow then out to the left
  float horiz = max(length(ep.yz) - 0.26, max(ep.x - 0.0, -ep.x - 1.1));
  float elbow = length(vec2(length(ep.xy - vec2(-0.0, 0.0)) - 0.0, ep.z)) - 0.26;
  pipe = min(pipe, min(horiz, elbow));
  if (pipe < res.x) res = vec2(pipe, 7.0);
  vec3 mp = p - vec3(2.2, 1.1, 2.2);
  float bell = max(length(mp.yz) - (0.34 + max(0.0, -mp.x)*0.4), abs(mp.x + 0.1) - 0.18);
  bell = max(bell, -(length(mp.yz) - 0.24));
  float collar = max(length(pp.xz) - 0.31, abs(mod(pp.y, 1.4) - 0.7) - 0.06);
  collar = max(collar, -pp.y + 1.5);
  float brass = min(bell, collar);
  if (brass < res.x) res = vec2(brass, 8.0);
  return res;
}

vec3 normal(vec3 p){ vec2 e = vec2(0.002, 0.0);
  return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x, map(p+e.yxy).x-map(p-e.yxy).x, map(p+e.yyx).x-map(p-e.yyx).x)); }

float shadow(vec3 ro, vec3 rd){ float r = 1.0, h, tt = 0.05;
  for (int i = 0; i < 40; i++){ h = map(ro + rd*tt).x; r = min(r, 10.0*h/tt); tt += clamp(h, 0.03, 0.4); if (r < 0.01 || tt > 12.0) break; }
  return clamp(r, 0.0, 1.0); }
float ao(vec3 p, vec3 n){ float s = 0.0, w = 1.0; for (int i = 1; i <= 5; i++){ float h = 0.08*float(i); s += (h - map(p + n*h).x)*w; w *= 0.7; } return clamp(1.0 - 2.0*s, 0.0, 1.0); }

float caustic(vec2 p){
  p = mod(p, 6.2831853) - 250.0; vec2 i = p; float c = 1.0; float inten = .005;
  for (int n = 0; n < 4; n++) { float tt = t*0.4*(1.0-(3.5/float(n+1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0/length(vec2(p.x/(sin(i.x+tt)/inten), p.y/(cos(i.y+tt)/inten))); }
  c /= 4.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.0); }

vec3 albedo(float m, vec3 p){
  if (m < 1.5) return mix(vec3(0.95,0.8,0.56), vec3(1.0,0.9,0.7), n2(p.xz*3.0)*0.5);
  if (m < 2.5) return mix(vec3(0.5,0.58,0.6), vec3(0.7,0.76,0.66), fbm(p*3.0)) * mix(1.0, 1.15, smoothstep(0.3,0.9,normal(p).y));
  if (m < 3.5) return vec3(1.0,0.38,0.6);
  if (m < 4.5) return vec3(1.0,0.6,0.32);
  if (m < 5.5) return vec3(0.62,0.42,1.0);
  if (m < 6.5) return vec3(0.3,0.72,0.45);
  if (m < 7.5) return vec3(0.5,0.9,1.0);
  if (m < 8.5) return vec3(0.95,0.72,0.35);
  return vec3(0.2,0.92,0.78);
}

void main(){
  vec2 p = (uv*res - 0.5*res)/res.y;
  vec3 ro = vec3(0.0, 1.9, -5.0);
  vec3 ta = vec3(0.0, 0.9, 3.0);
  vec3 ww = normalize(ta - ro), uu = normalize(cross(vec3(0,1,0), ww)), vv = cross(ww, uu);
  vec3 rd = normalize(p.x*uu + p.y*vv + 1.5*ww);
  vec3 sunDir = normalize(vec3(0.25, 1.0, 0.3));
  vec3 waterTop = mix(vec3(0.45,0.85,0.98), vec3(0.08,0.2,0.45), night);
  vec3 waterDeep = mix(vec3(0.05,0.38,0.66), vec3(0.01,0.04,0.14), night);
  vec3 fogCol = mix(waterDeep, waterTop, clamp(rd.y*1.6 + 0.45, 0.0, 1.0));
  float tt = 0.0; vec2 h = vec2(0.0);
  for (int i = 0; i < 140; i++){ h = map(ro + rd*tt); if (h.x < 0.0015*tt || tt > 40.0) break; tt += h.x*0.9; }
  vec3 col = fogCol;
  if (tt < 40.0){
    vec3 pos = ro + rd*tt;
    vec3 n = normal(pos);
    vec3 a = albedo(h.y, pos);
    float sh = shadow(pos + n*0.02, sunDir);
    float oc = ao(pos, n);
    float dif = clamp(dot(n, sunDir), 0.0, 1.0);
    float wrap = clamp(dot(n, sunDir)*0.5 + 0.5, 0.0, 1.0);
    float sky = clamp(0.5 + 0.5*n.y, 0.0, 1.0);
    float ca = caustic(pos.xz*1.4 + pos.y*0.3) * smoothstep(0.0, 1.0, n.y);
    vec3 sun = mix(vec3(1.0,0.97,0.88), vec3(0.4,0.55,0.9), night);
    vec3 lin = sun*dif*sh*0.85 + waterTop*sky*0.55*oc + vec3(0.1,0.25,0.35)*wrap*0.4;
    lin += sun*ca*sh*0.8*(1.0-night*0.7);
    col = a*lin;
    if (h.y > 2.5 && h.y < 5.5 || h.y > 8.5) col += a*0.22; // cute: coral glows a little
    // stylized: a soft rim of light so shapes read like the cooler's cute art
    float rim = pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.0);
    col += rim*waterTop*0.35;
    if (h.y > 6.5 && h.y < 7.5) col = mix(col, vec3(0.55,0.95,1.0), 0.55) + vec3(0.2,0.5,0.6)*(0.6+0.4*sin(pos.y*6.0 - t*6.0));
    if (night > 0.5 && (h.y > 2.5 && h.y < 5.5 || h.y > 8.5)) col += a*0.6*(0.6+0.4*sin(t*1.3+pos.x*3.0));
    // underwater absorption fog
    float f = 1.0 - exp(-tt*0.055);
    col = mix(col, fogCol, f);
  }
  // light shafts
  float ang = atan(p.x - 0.2, p.y + 1.2);
  float shaft = pow(0.5+0.5*sin(ang*40.0 + sin(ang*13.0+t*0.3)*2.0 + t*0.15), 4.0) * (0.5+0.5*sin(ang*17.0 - t*0.2));
  col += vec3(0.8,0.95,1.0)*shaft*smoothstep(-0.5, 0.6, p.y)*0.12*(1.0-night*0.8);
  // surface shimmer at the very top
  col += vec3(0.9,1.0,1.0)*smoothstep(0.42, 0.56, p.y)*0.35*(0.6+0.4*n2(vec2(p.x*18.0 + t, t*0.5)))*(1.0-night*0.6);
  // grade + vignette
  col = pow(col, vec3(0.92));
  col *= 1.0 - dot(p*vec2(0.7,1.0), p*vec2(0.7,1.0))*0.45;
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const c = document.getElementById('gl');
const W = innerWidth, H = innerHeight;
const sc = Number(q.get('scale') || 1);
c.width = W * sc;
c.height = H * sc;
const gl = c.getContext('webgl2', { preserveDrawingBuffer: true });
const sh = (ty, s) => { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
const pr = gl.createProgram();
gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
gl.bindAttribLocation(pr, 0, 'p');
gl.linkProgram(pr);
if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATUS_DRAW || gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const U = (n) => gl.getUniformLocation(pr, n);
function draw(time) {
  gl.viewport(0, 0, c.width, c.height);
  gl.uniform2f(U('res'), c.width, c.height);
  gl.uniform1f(U('t'), time);
  gl.uniform1f(U('night'), Number(q.get('night') || 0));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.finish();
}
window.__draw = draw;
// Drip, exactly as on the cooler, standing on the sand in the middle
import('../faces/pet.js').then(async ({ default: createPet }) => {
  const { createCare } = await import('../care.js');
  const { loadSettings } = await import('../settings.js');
  const { dayStatus } = await import('../schedule.js');
  const { sys } = await import('../monitor.js');
  const ov = document.createElement('canvas');
  ov.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh';
  ov.width = W; ov.height = H;
  document.body.appendChild(ov);
  const g = ov.getContext('2d');
  const pet = createPet();
  const care = createCare();
  const settings = loadSettings();
  const box = document.createElement('canvas');
  const S = H / 1080 * 0.95;
  box.width = box.height = Math.ceil(640 * S);
  const bg = box.getContext('2d');
  let T = 0;
  const now = new Date(); now.setHours(12, 0, 0, 0);
  for (let i = 0; i < 60; i++) {
    T += 1 / 30;
    const env = { settings, sys, dt: 1 / 30, t: T, now, kraken: false, dayStatus: dayStatus(settings.day, now) };
    env.care = care.step(env);
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.clearRect(0, 0, box.width, box.height);
    bg.setTransform(S, 0, 0, S, 0, 0);
    pet.render(bg, { ...env, bare: true, hud: false, stay: true, speechOut: { text: '', alpha: 0, headY: 0 }, lookAt: [8, -4] });
  }
  const x = W * 0.47, y = H * 0.83;
  const sg = g.createRadialGradient(x, y, 0, x, y, 120 * S);
  sg.addColorStop(0, 'rgba(20,40,60,0.35)');
  sg.addColorStop(1, 'rgba(20,40,60,0)');
  g.save(); g.translate(x, y); g.scale(1, 0.18); g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 120 * S, 0, 6.283); g.fill(); g.restore();
  g.drawImage(box, x - 320 * S, y - 574 * S);
  window.__ready = true;
});
draw(Number(q.get('t') || 3));
