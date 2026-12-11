// "Living painting" test: a painted concept plate brought to life with shaders and
// particles: rippling surface, drifting light shafts, caustics on the sand, a flowing
// tap stream, swaying foreground plants, bubbles and specks. ?img=day|dusk|night
const q = new URLSearchParams(location.search);
const which = q.get('img') || 'day';
const NIGHT = which === 'night' ? 1 : 0;
const DUSK = which === 'dusk' ? 1 : 0;
// where the tap's stream falls, in image fractions (the concepts differ slightly)
const STREAM = { day: [0.208, 0.6, 0.26, 0.8], dusk: [0.208, 0.6, 0.26, 0.8], night: [0.215, 0.6, 0.275, 0.8] }[which] || [0, 0, 0, 0];

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*0.5+0.5; uv.y = 1.0-uv.y; gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D img; uniform float t, night, dusk; uniform vec4 stream; uniform vec2 res;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float caustic(vec2 p){
  p = mod(p, 6.2831853) - 250.0; vec2 i = p; float c = 1.0; float inten = .005;
  for (int n = 0; n < 4; n++) { float tt = t*0.45*(1.0-(3.5/float(n+1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0/length(vec2(p.x/(sin(i.x+tt)/inten), p.y/(cos(i.y+tt)/inten))); }
  c /= 4.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.0); }
void main(){
  vec2 u = uv; float aspect = res.x/res.y;
  // the surface ripples (top of frame)
  float top = 1.0 - smoothstep(0.0, 0.2, uv.y);
  u += vec2(sin(uv.y*60.0 + t*1.6)*0.002, cos(uv.x*40.0 + t*1.2)*0.003) * top;
  // the whole scene shimmers very slightly, like looking through water
  u += vec2(noise(uv*6.0 + t*0.25)-0.5, noise(uv*6.0 - t*0.2 + 9.0)-0.5) * 0.0016;
  // foreground plants in the corners sway
  float fgL = smoothstep(0.32, 0.0, uv.x) * smoothstep(0.72, 1.0, uv.y);
  float fgR = smoothstep(0.7, 1.0, uv.x) * smoothstep(0.62, 1.0, uv.y);
  u.x += sin(t*0.9 + uv.y*5.0) * 0.006 * (fgL + fgR) * (1.05-uv.y)*3.0;
  // the tap's stream flows
  float sx = smoothstep(stream.x-0.01, stream.x+0.01, uv.x) * smoothstep(stream.z+0.01, stream.z-0.01, uv.x);
  float sy = smoothstep(stream.y, stream.y+0.03, uv.y) * smoothstep(stream.w, stream.w-0.03, uv.y);
  float sm = sx*sy;
  u.x += sin(uv.y*120.0 - t*14.0) * 0.0025 * sm;
  vec3 c = texture(img, u).rgb;
  float lum = dot(c, vec3(0.299,0.587,0.114));
  c += vec3(0.5,0.9,1.0) * sm * smoothstep(0.35,0.9,lum) * (0.18 + 0.18*sin(uv.y*90.0 - t*12.0));
  // light shafts drifting through the water
  vec2 src = vec2(0.5 + sin(t*0.05)*0.05, -0.35);
  vec2 d = uv - src; float ang = atan(d.x, d.y);
  float sh = 0.5+0.5*sin(ang*42.0 + sin(ang*11.0 + t*0.3)*2.5 + t*0.15);
  sh *= 0.5+0.5*sin(ang*19.0 - t*0.22);
  float depth = smoothstep(0.95, 0.05, uv.y);
  c += vec3(0.8,0.95,1.0) * pow(sh, 3.0) * depth * 0.11 * (1.0-night*0.6) * (1.0 - dusk*0.3);
  // caustics dancing on the sand (bright, low-detail areas low in the frame)
  float sand = smoothstep(0.55, 0.75, uv.y) * smoothstep(0.35, 0.7, lum);
  float ca = caustic(vec2(uv.x*aspect, uv.y*2.0)*1.6);
  vec3 ctint = mix(mix(vec3(1.0,1.0,0.9), vec3(1.0,0.85,0.75), dusk), vec3(0.5,0.8,1.0), night);
  c += ctint * ca * sand * (0.28 - night*0.12);
  // bioluminescence breathes at night
  float glow = smoothstep(0.45, 0.8, lum) * night * (0.5+0.5*sin(t*1.3 + uv.x*20.0 + uv.y*13.0));
  c += c * glow * 0.35;
  // gentle vignette
  vec2 v = uv-0.5; v.x *= aspect*0.7; c *= 1.0 - dot(v,v)*0.35;
  o = vec4(c, 1.0);
}`;

const glc = document.getElementById('gl');
const fxc = document.getElementById('fx');
const W = innerWidth, H = innerHeight;
glc.width = fxc.width = W;
glc.height = fxc.height = H;
const gl = glc.getContext('webgl2', { preserveDrawingBuffer: true });
const sh = (ty, s) => { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
const pr = gl.createProgram();
gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(pr);
gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.bindAttribLocation(pr, 0, 'p');
gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
const U = (n) => gl.getUniformLocation(pr, n);
const g = fxc.getContext('2d');

const img = new Image();
img.src = `assets/concepts/${which}.png`;
let T = 0;
const bubbles = [];
const motes = Array.from({ length: 60 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.8, v: 4 + Math.random() * 10, ph: Math.random() * 6 }));
const rnd = (a, b) => a + Math.random() * (b - a);

function frame(dt) {
  T += dt;
  gl.viewport(0, 0, W, H);
  gl.uniform1f(U('t'), T);
  gl.uniform1f(U('night'), NIGHT);
  gl.uniform1f(U('dusk'), DUSK);
  gl.uniform4f(U('stream'), ...STREAM);
  gl.uniform2f(U('res'), W, H);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  g.clearRect(0, 0, W, H);
  // bubbles from the tap's pool and the reef
  if (Math.random() < dt * 3) bubbles.push({ x: STREAM[2] * W + rnd(-10, 10), y: STREAM[3] * H, r: rnd(1.5, 3.5), v: rnd(30, 60), ph: rnd(0, 6) });
  if (Math.random() < dt * 1.5) bubbles.push({ x: rnd(0.62, 0.95) * W, y: rnd(0.4, 0.7) * H, r: rnd(1, 2.5), v: rnd(25, 45), ph: rnd(0, 6) });
  g.lineWidth = 1;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.y -= b.v * dt;
    b.ph += dt * 3;
    if (b.y < 20) { bubbles.splice(i, 1); continue; }
    const x = b.x + Math.sin(b.ph) * 2;
    g.strokeStyle = NIGHT ? 'rgba(150,220,255,0.55)' : 'rgba(240,252,255,0.7)';
    g.beginPath(); g.arc(x, b.y, b.r, 0, 6.283); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath(); g.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, 6.283); g.fill();
  }
  g.fillStyle = NIGHT ? 'rgba(140,210,255,0.5)' : 'rgba(255,255,240,0.45)';
  for (const m of motes) {
    m.y += m.v * dt * 0.3;
    m.x += Math.sin(T * 0.4 + m.ph) * 5 * dt;
    if (m.y > H) { m.y = 0; m.x = Math.random() * W; }
    g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(T * 0.7 + m.ph));
    g.beginPath(); g.arc(m.x, m.y, m.r, 0, 6.283); g.fill();
  }
  g.globalAlpha = 1;
}

img.onload = () => {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  gl.uniform1i(U('img'), 0);
  frame(1 / 24);
  window.__ready = true;
  if (q.get('play')) { let last = performance.now(); const loop = (n) => { frame(Math.min(0.05, (n - last) / 1000)); last = n; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
};
window.__mock = { advance(s, fps = 24) { const n = Math.round(s * fps); for (let i = 0; i < n; i++) frame(1 / fps); return T; } };
