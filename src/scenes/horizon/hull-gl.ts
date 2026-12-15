/**
 * Draws the hull mesh (hull.ts) in the Horizon's WebGL context, after the planet's sky and its
 * stars: depth tested, lit by the close-up's low Sun, toned like the sky (shader.ts, tone).
 *
 * The material is painted aluminium, ivory and rough (0.55 to 0.75), panels that each differ a
 * little, graphite joints, recessed radiators and matte blankets. Contact shadow where parts
 * meet, a faint amber bounce from the planet, and only the edges that catch the Sun reach
 * cream.
 */
import { moduleMesh, shipMesh, STRIDE, type HullShot } from './hull';
import type { V3 } from './saturn';

const VERTEX = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aTan;
attribute vec4 aUv; attribute float aMat; attribute vec4 aAo;
uniform vec3 uCam, uFw, uRt, uUp; uniform float uFov, uAspect;
uniform vec3 uOff; uniform mat3 uRot;
varying vec3 vPos, vNrm, vTan; varying vec4 vUv, vAo; varying float vMat;
void main(){
  vec3 p = uRot * aPos + uOff;
  vPos = p; vNrm = uRot * aNrm; vTan = uRot * aTan; vUv = aUv; vAo = aAo; vMat = aMat;
  vec3 d = p - uCam;
  float z = dot(d, uFw);
  // Near 0.05, far 200 (ship units).
  gl_Position = vec4(dot(d, uRt) / uFov * 2.0 / uAspect, dot(d, uUp) / uFov * 2.0,
    z * 1.0005 - 0.10005, z);
}`;

const FRAGMENT = (derivatives: boolean): string => `${
  derivatives ? '#extension GL_OES_standard_derivatives : enable\n#define DERIVATIVES 1\n' : ''
}precision highp float;
uniform vec3 uCam, uLight, uPlanet; uniform float uGain, uFill;
varying vec3 vPos, vNrm, vTan; varying vec4 vUv, vAo; varying float vMat;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }

// A line of width w (m) at every multiple of 'period' along x, a pixel wide at least.
float lines(float x, float period, float w){
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
#ifdef DERIVATIVES
  float px = max(fwidth(x), 1e-4);
#else
  float px = 0.01;
#endif
  return 1.0 - smoothstep(w * 0.5, w * 0.5 + px, d);
}

vec3 tone(vec3 col){
  col = 1.0 - exp(-col * 1.2);
  return pow(col, vec3(0.9));
}

void main(){
  vec3 n = normalize(vNrm);
  vec3 t = normalize(vTan - n * dot(vTan, n));
  vec3 b = cross(n, t);
  vec3 V = normalize(uCam - vPos);
  if (dot(n, V) < 0.0) { n = -n; b = -b; }
  vec3 L = normalize(uLight);
  vec2 uv = vUv.xy, size = vUv.zw;
  int mat = int(vMat + 0.5);

  // The face: albedo, roughness, a crease darkening (seams) and a sheen on the paint.
  vec3 albedo; float rough; float seam = 0.0;
  if (mat == 0) {
    // Painted panels, staggered by row, each its own shade of ivory.
    vec2 cell = vec2(0.72, 0.52);
    float row = floor(uv.y / cell.y);
    vec2 g = vec2(uv.x / cell.x + 0.37 * row, uv.y / cell.y);
    vec2 id = floor(g);
    float h = hash(id + 3.1);
    albedo = mix(vec3(0.6, 0.57, 0.5), vec3(0.78, 0.74, 0.64), h);
    rough = mix(0.55, 0.75, hash(id + 7.7));
    seam = max(lines(uv.x + 0.37 * row * cell.x, cell.x, 0.014), lines(uv.y, cell.y, 0.014));
    // Fasteners at the panels' corners, and a fine grain in the paint.
    vec2 f = fract(g) * cell;
    float bolt = smoothstep(0.022, 0.012, length(min(f, cell - f) - 0.05));
    albedo *= 1.0 - 0.35 * bolt;
    albedo *= 0.94 + 0.12 * noise(uv * 18.0);
    // A few panels are darker service plates.
    if (h > 0.86) albedo *= 0.55;
  } else if (mat == 1) {
    albedo = vec3(0.075, 0.08, 0.085);
    rough = 0.45;
    seam = lines(uv.x, 0.06, 0.012) * 0.6;
  } else if (mat == 2) {
    // A radiator: fins across it, white paint on the crests, shade between.
    float fin = 0.5 + 0.5 * cos(uv.x / 0.07 * 6.2832);
    albedo = mix(vec3(0.16, 0.17, 0.17), vec3(0.7, 0.69, 0.64), smoothstep(0.2, 0.8, fin));
    rough = 0.6;
    n = normalize(n + t * 0.35 * sin(uv.x / 0.07 * 6.2832));
    seam = lines(uv.y, 1.1, 0.03);
  } else if (mat == 3) {
    // A blanket: matte, quilted, wrinkled.
    float wr = noise(uv * vec2(4.0, 9.0)) + 0.5 * noise(uv * vec2(11.0, 23.0));
    albedo = vec3(0.56, 0.53, 0.47) * (0.9 + 0.1 * wr);
    rough = 0.9;
    n = normalize(n + (t * (noise(uv * 14.0 + 1.7) - 0.5) + b * (noise(uv * 14.0 + 9.1) - 0.5)) * 0.18);
    seam = max(lines(uv.x, 0.34, 0.01), lines(uv.y, 0.34, 0.01)) * 0.7;
  } else {
    // The port's well: dark, and darker the deeper it goes.
    albedo = vec3(0.05, 0.055, 0.06);
    rough = 0.7;
    seam = lines(uv.y, 0.3, 0.02) * 0.5;
  }
  albedo *= 1.0 - 0.75 * seam;

  // Contact shadow along the edges that meet another part.
  vec4 d4 = vec4(uv.x, size.x - uv.x, uv.y, size.y - uv.y);
  float ao = 1.0;
  ao *= 1.0 - 0.6 * vAo.x * exp(-d4.x / 0.16);
  ao *= 1.0 - 0.6 * vAo.y * exp(-d4.y / 0.16);
  ao *= 1.0 - 0.65 * vAo.z * exp(-d4.z / 0.18);
  ao *= 1.0 - 0.65 * vAo.w * exp(-d4.w / 0.18);
  if (mat == 4) ao *= 0.35;

  // The Sun: diffuse and a rough specular lobe (GGX, Schlick).
  vec3 H = normalize(L + V);
  float nl = max(dot(n, L), 0.0);
  float nh = max(dot(n, H), 0.0);
  float a = rough * rough;
  float a2 = a * a;
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * dd * dd);
  float F = 0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  float lh = max(dot(L, H), 0.1);
  float spec = D * F * 0.25 / (lh * lh);
  vec3 sun = vec3(1.0, 0.96, 0.9) * 2.3;
  vec3 col = (albedo * nl + spec * nl * (mat == 3 ? 0.2 : 1.0)) * sun * ao;

  // The edges that catch the Sun: a narrow bevel, cream.
  float e = min(min(d4.x, d4.y), min(d4.z, d4.w));
  vec3 out_ = d4.x == e ? -t : d4.y == e ? t : d4.z == e ? -b : b;
  vec3 bevel = normalize(n + out_ * 1.2);
  float rim = (1.0 - smoothstep(0.0, 0.035, e)) * max(dot(bevel, L), 0.0);
  col += vec3(1.0, 0.92, 0.78) * rim * 1.3 * (mat == 4 ? 0.0 : mat == 1 ? 0.25 : 1.0);

  // A faint amber bounce from the planet, and the black sky's nothing.
  vec3 P = normalize(uPlanet);
  col += albedo * vec3(0.9, 0.58, 0.3) * 0.09 * (0.5 + 0.5 * dot(n, P)) * ao;
  col += albedo * 0.015 * ao;

  // In the backlit mark, a soft fill from the camera's side and above the ring: the faces in
  // shadow lift off the sky, and the joints' outer bevels catch a thin line. The contact seams
  // keep their shadow (ao), the well stays dark, and by the lit mark it is gone (uFill).
  if (uFill > 0.0 && mat != 4) {
    vec3 Fd = normalize(V + vec3(0.0, 0.0, 0.6));
    float wrap = max(dot(n, Fd) * 0.7 + 0.3, 0.0);
    col += albedo * vec3(0.8, 0.76, 0.7) * 0.22 * wrap * ao * uFill;
    float edge = (1.0 - smoothstep(0.0, 0.05, e)) * max(dot(bevel, Fd), 0.0);
    col += vec3(0.62, 0.6, 0.56) * edge * (mat == 1 ? 0.22 : 0.08) * uFill;
  }

  gl_FragColor = vec4(tone(col * uGain), 1.0);
}`;

export interface HullDraw {
  shot: HullShot;
  aspect: number;
  /** The ship itself, or only a passing module. */
  ship: boolean;
  /** The passing module, in the ship's frame, if any. */
  pass: { c: V3; ax: [V3, V3, V3] } | null;
}

export interface HullRenderer {
  draw(h: HullDraw): void;
  dispose(): void;
}

const NAMES = ['aPos', 'aNrm', 'aTan', 'aUv', 'aMat', 'aAo'] as const;
const SIZES = [3, 3, 3, 4, 1, 4] as const;

export function createHullRenderer(
  gl: WebGLRenderingContext,
  derivatives: boolean,
): HullRenderer | null {
  const compile = (type: number, src: string): WebGLShader | null => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT(derivatives));
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const loc = NAMES.map((n) => gl.getAttribLocation(program, n));
  const u = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(program, n);
  const uni = {
    cam: u('uCam'),
    fw: u('uFw'),
    rt: u('uRt'),
    up: u('uUp'),
    fov: u('uFov'),
    aspect: u('uAspect'),
    off: u('uOff'),
    rot: u('uRot'),
    light: u('uLight'),
    planet: u('uPlanet'),
    gain: u('uGain'),
    fill: u('uFill'),
  };
  const upload = (data: Float32Array): { buf: WebGLBuffer | null; count: number } => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buf, count: data.length / STRIDE };
  };
  const ship = upload(shipMesh());
  const module = upload(moduleMesh());
  const bind = (m: { buf: WebGLBuffer | null }): void => {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    let off = 0;
    loc.forEach((l, i) => {
      const size = SIZES[i] ?? 1;
      if (l >= 0) {
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, size, gl.FLOAT, false, STRIDE * 4, off * 4);
      }
      off += size;
    });
  };
  const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  return {
    draw({ shot, aspect, ship: withShip, pass }) {
      gl.useProgram(program);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(uni.cam, ...shot.cam);
      gl.uniform3f(uni.fw, ...shot.fw);
      gl.uniform3f(uni.rt, ...shot.rt);
      gl.uniform3f(uni.up, ...shot.up);
      gl.uniform1f(uni.fov, shot.fov);
      gl.uniform1f(uni.aspect, aspect);
      gl.uniform3f(uni.light, ...shot.light);
      gl.uniform3f(uni.planet, ...shot.planet);
      gl.uniform1f(uni.gain, shot.gain);
      gl.uniform1f(uni.fill, shot.fill);
      if (withShip) {
        gl.uniform3f(uni.off, 0, 0, 0);
        gl.uniformMatrix3fv(uni.rot, false, IDENTITY);
        bind(ship);
        gl.drawArrays(gl.TRIANGLES, 0, ship.count);
      }
      if (pass) {
        gl.uniform3f(uni.off, ...pass.c);
        gl.uniformMatrix3fv(uni.rot, false, [...pass.ax[0], ...pass.ax[1], ...pass.ax[2]]);
        bind(module);
        gl.drawArrays(gl.TRIANGLES, 0, module.count);
      }
      loc.forEach((l) => {
        if (l >= 0) gl.disableVertexAttribArray(l);
      });
      gl.disable(gl.DEPTH_TEST);
    },
    dispose() {
      gl.deleteBuffer(ship.buf);
      gl.deleteBuffer(module.buf);
      gl.deleteProgram(program);
    },
  };
}
