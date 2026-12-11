// A WebGL pass over the 2D world: refraction, caustics, light shafts, bloom and grading.
// Test only: shows how much shaders add on top of the same scene.

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*0.5+0.5; uv.y = 1.0-uv.y; gl_Position = vec4(p,0.,1.); }`;

const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D tex; uniform vec2 res; uniform float t, dark, surf, floorY, storm, sunX, moon; uniform vec3 sunCol;

float caustic(vec2 p){
  // classic iterated-sine water caustics
  p = mod(p, 6.2831853) - 250.0;
  vec2 i = p; float c = 1.0; float inten = .005;
  for (int n = 0; n < 4; n++) {
    float tt = t * 0.5 * (1.0 - (3.5 / float(n+1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0/length(vec2(p.x / (sin(i.x+tt)/inten), p.y / (cos(i.y+tt)/inten)));
  }
  c /= 4.0; c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}

void main(){
  float aspect = res.x/res.y;
  float under = smoothstep(surf, surf+0.01, uv.y);
  // gentle refraction under the surface
  vec2 off = vec2(sin(uv.y*38.0 + t*1.4) , cos(uv.x*26.0 + t*1.1)) * 0.0011 * under;
  vec3 c = texture(tex, uv+off).rgb;
  // bloom: bright parts glow
  vec3 b = vec3(0.0); float wsum = 0.0;
  for (int k = 0; k < 16; k++){
    float a = float(k)*2.39996; float r = 0.004 + 0.0022*float(k);
    vec2 d = vec2(cos(a), sin(a)*aspect)*r;
    vec3 s = texture(tex, uv+d).rgb;
    float w = 1.0 - float(k)/16.0;
    float sl = dot(s, vec3(0.299,0.587,0.114)); b += s * smoothstep(0.82, 1.0, sl) * w; wsum += w;
  }
  c += b/wsum * (0.3 + dark*0.45);
  float day = 1.0 - dark;
  // caustics: strong on the sand, faint in open water
  vec2 cp = vec2(uv.x*aspect, uv.y*2.2) * 1.3;
  float ca = caustic(cp + vec2(0.0, t*0.05));
  float floorMask = smoothstep(floorY-0.06, floorY+0.04, uv.y);
  c += sunCol * vec3(1.0,0.98,0.85) * ca * (0.1*floorMask + 0.03*under) * day * (1.0-storm*0.7);
  c += vec3(0.5,0.7,1.0) * ca * 0.08 * floorMask * moon;
  // light shafts from the sun above, flickering with the waves
  vec2 src = vec2(mix(0.5, sunX, day), -0.25);
  vec2 dir = uv - src; float ang = atan(dir.x, dir.y);
  float shafts = 0.5+0.5*sin(ang*38.0 + sin(ang*13.0 + t*0.35)*2.0 + t*0.2);
  shafts *= 0.5+0.5*sin(ang*17.0 - t*0.27);
  float fade = smoothstep(1.05, surf, uv.y) * under;
  c += sunCol * pow(shafts, 3.0) * fade * 0.035 * day * (1.0-storm*0.8);
  c += vec3(0.55,0.72,1.0) * pow(shafts, 3.0) * fade * 0.09 * moon;
  // depth haze: the far middle of the water gets a little milky
  float haze = smoothstep(0.35, 0.75, uv.y) * (1.0 - floorMask) * 0.03 * under;
  c = mix(c, vec3(0.55,0.82,0.92)*mix(1.0,0.25,dark), haze);
  // grade: soft filmic curve, a touch of warmth in the highlights, cooler shadows
  c = mix(c, c*c*(3.0-2.0*c), 0.35); // a little contrast
  float l = dot(c, vec3(0.299,0.587,0.114));
  c = mix(c, c*vec3(1.03,1.0,0.95), smoothstep(0.5,1.0,l));
  c = mix(c, c*vec3(0.92,0.98,1.06), 1.0-smoothstep(0.0,0.4,l));
  // vignette and a faint lens edge
  vec2 q = uv-0.5; q.x *= aspect*0.75;
  c *= 1.0 - dot(q,q)*0.55;
  o = vec4(clamp(c,0.0,1.0),1.0);
}`;

export function createFx(canvas) {
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { res: U('res'), t: U('t'), dark: U('dark'), surf: U('surf'), floorY: U('floorY'), storm: U('storm'), sunX: U('sunX'), moon: U('moon'), sunCol: U('sunCol') };
  return {
    draw(src, { t, dark, surf, floorY, storm, sunX = 0.62, moon = 0, sunCol = [0.85, 0.97, 1.0] }) {
      if (canvas.width !== src.width || canvas.height !== src.height) {
        canvas.width = src.width;
        canvas.height = src.height;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.t, t);
      gl.uniform1f(u.dark, dark);
      gl.uniform1f(u.surf, surf);
      gl.uniform1f(u.floorY, floorY);
      gl.uniform1f(u.storm, storm);
      gl.uniform1f(u.sunX, sunX);
      gl.uniform1f(u.moon, moon);
      gl.uniform3f(u.sunCol, sunCol[0], sunCol[1], sunCol[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
