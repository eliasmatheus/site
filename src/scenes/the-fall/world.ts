/**
 * The tesseract in 3D, drawn with three.js (src/scenes/the-fall/lattice.ts): the passage from
 * the sphere and its slit to the first moment afloat at the center (src/scenes/passage/pose.ts),
 * then The fall's old course past four memories to the first computer. Loaded by dynamic
 * import, so three.js only ships when it is needed. One renderer serves both scenes: the
 * Horizon builds it in the dark before the sphere and hands it to The fall at the seam
 * (src/scenes/passage/session.ts), so the same pose, projection, gain and lattice are drawn on
 * both sides and no frame is lost.
 *
 * No lights and no image textures on the lattice: shaders paint the beams charcoal and brown
 * with cream lanes along their length and light edges, the nodes as dark blocks of lit shelves,
 * and the open rooms with a wooden floor, a desk, a shelf of books and a lamp. The faster the
 * world rushes, the longer the streaks. One vertex shader bends the lattice into a dome under
 * the visitor's boots (E) and lets it go flat from the inside out over the seam (F), and the
 * lattice shows only inside the sphere until then. One instanced draw per group: beams, slats,
 * nodes, rooms. No dynamic shadows.
 */
import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  NearestFilter,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { latticeFor, room, type Box } from './lattice';
import { createMemories } from './memories';
import { COMPUTER, MEMORY_T, memoryAt, pathAt } from './path';
import { aim, createView } from './view';
import { createLegs } from '../passage/legs';
import { loseLater } from '../gl-slot';
import {
  CENTER,
  D_BASIS,
  D_DIR,
  RS,
  SHELL_LIGHT,
  SLIT_NORMAL,
  type TesseractPose,
} from '../passage/pose';
import { TEST_HOOKS } from '../../testing/hooks';

export interface Frame {
  fall: number;
  through: number;
  /** Pointer look, -1 to 1. */
  lookX: number;
  lookY: number;
  /** How fast the visitor is falling, 0 (still) to 1 (a hard flick). */
  speed: number;
  now: number;
  /** The passage's pose, from the dark before the sphere to G; none on the old course. */
  pose?: TesseractPose;
  /** E: the gain before tone mapping (1 by default). */
  gain?: number;
  /** V over 10: how fast the world seems to rush (the speed by default). */
  flow?: number;
  /** The wide lens's bend, 0 to 1: it comes in after G, never during the fall. */
  lens?: number;
}

export interface World {
  draw(f: Frame): void;
  dispose(): void;
  /** The level of detail it holds (0 full; 2 the lowest), for the tests and the notes. */
  level(): number;
}

interface Options {
  canvas: HTMLCanvasElement;
  coarse: boolean;
  still: boolean;
}

/**
 * Levels of detail: a phone starts at the first (the plan's limits), and two one-second
 * windows under 50 fps take it one level down. It holds that level until it leaves.
 */
interface Level {
  dpr: number;
  dust: number;
  nodes: number;
  rooms: number;
  lens: boolean;
}
const FLOOR: Level = { dpr: 0.85, dust: 120, nodes: 64, rooms: 2, lens: false };
const PHONE: readonly Level[] = [
  { dpr: 1.25, dust: 480, nodes: 192, rooms: 8, lens: true },
  { dpr: 1, dust: 240, nodes: 96, rooms: 4, lens: true },
  { dpr: 0.85, dust: 120, nodes: 64, rooms: 2, lens: false },
];
const DESKTOP: readonly Level[] = [
  { dpr: 1.75, dust: 1100, nodes: 520, rooms: 18, lens: true },
  { dpr: 1.25, dust: 550, nodes: 260, rooms: 8, lens: true },
  { dpr: 1, dust: 260, nodes: 160, rooms: 4, lens: false },
];

const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** Lights the memories lend to the beams: four gaps and the first computer. */
/** Lights the beams take: the four gaps, the first computer and the first shelf behind the slit. */
const SPILLS = 6;

/**
 * The dome: bends a world point onto the sphere outside the flat radius (pose.ts), sunk a
 * little under the shell while it stands (uSink). Past 0.8 rad from the top the lattice does
 * not wrap round the sphere: it goes on along the tangent there, so at E it runs past the left,
 * the right and the bottom of the view instead of closing into a globe, with no seam.
 */
const BEND = /* glsl */ `
uniform float uFlat;
uniform float uSink;
uniform float uBendR;
uniform float uSkirt;
const float RS = ${RS.toFixed(1)};
const float TH0 = 0.8;
vec3 bend(vec3 w) {
  float r = length(w.xz);
  float k = smoothstep(uFlat, uFlat + 24.0, r);
  if (k <= 0.0) return w;
  // The dome's radius: the shell's while it stands, then wider, its top always at y = 0.
  float R = uBendR;
  float rho = max(R - uSink + w.y, 2.0);
  vec2 d = w.xz / max(r, 1e-4);
  float th = r / R;
  vec3 c = vec3(0.0, -R, 0.0);
  vec3 b = c + vec3(d.x * sin(th), cos(th), d.y * sin(th)) * rho;
  if (th > TH0 && uSkirt > 0.0) {
    vec3 n0 = vec3(d.x * sin(TH0), cos(TH0), d.y * sin(TH0));
    vec3 t0 = vec3(d.x * cos(TH0), -sin(TH0), d.y * cos(TH0));
    b = mix(b, c + n0 * rho + t0 * (r - TH0 * R), uSkirt);
  }
  return mix(w, b, k);
}`;

/**
 * While the shell stands nothing of the lattice may stand out of it where its plates are
 * still closed: past the shell's inner face, a fragment is kept only where the slit has
 * already opened (the same half width, round the same middle, as the shell's own shader).
 * So the volume stays under the plates until their edge has passed (review of #137).
 */
const CLIP = /* glsl */ `
  if (uShellOn > 0.5) {
    vec3 sl = vWorld - vec3(0.0, -RS, 0.0);
    if (length(sl) > RS - 2.4) {
      float sd = dot(sl, uSN);
      vec3 sp = normalize(sl - sd * uSN);
      float sa = acos(clamp(dot(sp, uSMid), -1.0, 1.0));
      float shw = mix(uSEnds, uSSlit, exp(-sa * sa / 0.35));
      shw *= 1.0 + 0.22 * sin(sa * 23.0 + 1.3) * sin(sa * 9.1 + 0.4);
      if (abs(sd) > shw) discard;
    }
  }`;

/** The first room behind the slit: the lattice's own look, never bent (it sits in the shell). */
const FLAT_VERTEX = (src: string): string => src.replace('vec3 w = bend(w0);', 'vec3 w = w0;');

const VERTEX = /* glsl */ `
${BEND}
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vSeed;
varying vec3 vScale;
varying float vDepth;
varying vec3 vWorld;
varying vec3 vWN;
varying float vAxis;
#ifdef ROOM
attribute vec3 aTint;
attribute float aKind;
varying vec3 vTint;
varying float vKind;
#endif
void main() {
  vec3 w0 = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
  vAxis = length(w0.xz);
  vec3 w = bend(w0);
  vWorld = w;
  vWN = normalize(mat3(modelMatrix) * normal);
  vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vScale = sc;
  vLocal = position * sc;
  vNormal = normal;
  vSeed = instanceMatrix[3].xyz;
#ifdef ROOM
  vTint = aTint;
  vKind = aKind;
#endif
  vec4 mv = viewMatrix * vec4(w, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

/** The face a fragment is on, its long side along u: (u, v, length along, width across). */
const FACE = /* glsl */ `
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec4 faceOf() {
  vec3 n = abs(vNormal);
  vec2 face; float lu; float lv;
  if (n.x > 0.5) { face = vLocal.yz; lu = vScale.y; lv = vScale.z; }
  else if (n.y > 0.5) { face = vLocal.xz; lu = vScale.x; lv = vScale.z; }
  else { face = vLocal.xy; lu = vScale.x; lv = vScale.y; }
  if (lv > lu) { face = face.yx; float t = lu; lu = lv; lv = t; }
  return vec4(face, lu, lv);
}
vec3 finish(vec3 col) {
  // Each plane further back loses contrast, the slats under a pixel merging into the dark.
  col = mix(col, vec3(0.012, 0.01, 0.008), smoothstep(40.0, 180.0, vDepth) * 0.55);
  col *= uGain;
  col *= exp(-vDepth * 0.016);
  return 1.0 - exp(-col * 1.6);
}`;

const VARYINGS = /* glsl */ `
uniform float uShellOn;
uniform vec3 uSN;
uniform vec3 uSMid;
uniform float uSSlit;
uniform float uSEnds;
uniform float uSpeed;
uniform float uGlow;
uniform float uGain;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vSeed;
varying vec3 vScale;
varying float vDepth;
varying vec3 vWorld;
varying vec3 vWN;
varying float vAxis;`;

const BEAM = /* glsl */ `
uniform float uFlat;
const float RS = ${RS.toFixed(1)};
${VARYINGS}
uniform vec3 uLP[${SPILLS}];
uniform vec3 uLC[${SPILLS}];
${FACE}
void main() {
  ${CLIP}
  vec4 fc = faceOf();
  float u = fc.x; float v = fc.y; float lv = fc.w;
  float seed = h1(floor(vSeed * 7.0) + vNormal * 3.1);

  // Wood in bands along the length, smeared like long exposures: charcoal, browns, cream.
  float lanes = max(3.0, floor(lv * 4.0));
  float lw = (v / lv + 0.5) * lanes;
  float lane = floor(lw);
  float across = fract(lw);
  float lh = h1(vec3(lane, seed * 91.0, 3.0));
  vec3 band = lh < 0.35 ? vec3(0.006, 0.0045, 0.0035)
    : lh < 0.62 ? vec3(0.022, 0.013, 0.008)
    : lh < 0.84 ? vec3(0.05, 0.032, 0.018)
    : vec3(0.13, 0.1, 0.07);
  vec3 col = band * (0.55 + 0.45 * smoothstep(0.0, 0.3, across) * smoothstep(1.0, 0.7, across));
  col *= 0.6 + 0.4 * h1(vec3(lane, floor(u * 0.4), seed));
  // Lanes of light along the length, longer the faster the world rushes.
  float segLen = mix(2.0, 14.0, lh) * (1.0 + uSpeed * 4.0);
  float su = u / segLen + lh * 17.0;
  float seg = floor(su);
  float along = fract(su);
  float sh = h1(vec3(lane, seg, seed * 37.0));
  // Few lanes lit, and dim: the lit nodes and rooms lead the eye, not the lines.
  float on = step(0.8, sh);
  float line = pow(1.0 - abs(across - 0.5) * 2.0, 6.0);
  float ends = smoothstep(0.0, 0.18, along) * smoothstep(1.0, 0.35, along);
  float ph = h1(vec3(lane, seg, 5.0));
  vec3 tint = ph < 0.5 ? vec3(1.0, 0.62, 0.3) : ph < 0.85 ? vec3(1.0, 0.84, 0.6) : vec3(0.95, 0.92, 0.86);
  col += tint * on * line * ends * (pow(sh, 6.0) * 1.4 + 0.05) * uGlow;
  // Light edges along the long sides.
  float edge = smoothstep(0.42, 0.5, abs(v / lv));
  // Bronze only on the edges that face the light; the others stay dark.
  float facing = max(0.0, dot(vWN, normalize(vec3(0.35, 0.8, 0.45))));
  col += mix(vec3(0.03, 0.025, 0.02), vec3(0.31, 0.15, 0.065), facing) * edge;

  // The memories' lights leak onto the beams around them.
  for (int i = 0; i < ${SPILLS}; i++) {
    vec3 L = uLP[i] - vWorld;
    float d2 = dot(L, L);
    float facing = max(0.0, dot(normalize(L), vWN)) * 0.75 + 0.25;
    col += uLC[i] * facing * (0.02 + line * on * 0.7) * 14.0 / (1.0 + d2 * 0.3);
  }
  gl_FragColor = vec4(finish(col), 1.0);
  #include <colorspace_fragment>
}`;

/** The node blocks: dark wood, light rims, rows of warm shelves. */
const NODE = /* glsl */ `
uniform float uFlat;
const float RS = ${RS.toFixed(1)};
${VARYINGS}
${FACE}
void main() {
  ${CLIP}
  vec4 fc = faceOf();
  vec2 q = vec2(fc.x / fc.z, fc.y / fc.w);
  float seed = h1(floor(vSeed * 3.0) + vNormal * 2.3);
  vec3 col = vec3(0.009, 0.006, 0.0045);
  float rim = step(0.4, max(abs(q.x), abs(q.y)));
  col = mix(col, vec3(0.16, 0.125, 0.085), rim * 0.8);
  vec2 g = (q + 0.5) * vec2(3.0, 4.0);
  vec2 cell = floor(g);
  vec2 f = fract(g);
  float ch = h1(vec3(cell, seed * 13.0));
  float shelf = step(0.08, f.x) * step(f.x, 0.92) * step(0.12, f.y) * step(f.y, 0.88);
  float books = step(0.35, fract(f.x * (5.0 + floor(ch * 4.0)) + ch));
  vec3 warm = mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.82, 0.55), ch);
  col += warm * shelf * (1.0 - rim) * step(0.4, ch) * (0.16 + 0.6 * books) * uGlow;
  gl_FragColor = vec4(finish(col), 1.0);
  #include <colorspace_fragment>
}`;

/** The rooms: wood lit by the lamp, a shelf of books, the lamp itself. */
const ROOM_FRAG = /* glsl */ `
uniform float uFlat;
const float RS = ${RS.toFixed(1)};
${VARYINGS}
varying vec3 vTint;
varying float vKind;
${FACE}
void main() {
  ${CLIP}
  if (vKind > 1.5) {
    gl_FragColor = vec4(finish(vTint * 3.0), 1.0);
    #include <colorspace_fragment>
    return;
  }
  vec4 fc = faceOf();
  float lit = 0.45 + 0.55 * max(0.0, vNormal.y) + 0.25 * max(0.0, -vNormal.y);
  float grain = 0.85 + 0.15 * sin(fc.x * 3.0 + fc.y * 0.4);
  vec3 col = vTint * vTint * lit * grain * 0.55;
  if (vKind > 0.5 && abs(vNormal.y) < 0.5) {
    vec2 q = vec2(fc.x / fc.z + 0.5, fc.y / fc.w + 0.5);
    float row = floor(q.y * 6.0);
    float rf = fract(q.y * 6.0);
    float spine = floor(q.x * (14.0 + row));
    float bh = h1(vec3(row, spine, 4.0));
    vec3 book = bh < 0.3 ? vec3(0.36, 0.17, 0.11) : bh < 0.55 ? vec3(0.7, 0.6, 0.45)
      : bh < 0.75 ? vec3(0.3, 0.26, 0.17) : vec3(0.2, 0.15, 0.12);
    float tall = step(rf, 0.72 + 0.18 * bh) * step(0.1, rf);
    col = mix(vTint * vTint * 0.2, book * book * 0.6, tall);
  }
  // The lamp's warmth over all of it.
  col *= vec3(1.25, 0.95, 0.7);
#ifdef FIRST
  // The first room, behind the slit: lit enough to read through the gaps of the beams.
  col *= 3.2;
#endif
  gl_FragColor = vec4(finish(col), 1.0);
  #include <colorspace_fragment>
}`;

const GLINT = /* glsl */ `
uniform float uFlat;
const float RS = ${RS.toFixed(1)};
${VARYINGS}
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  ${CLIP}
  float len = max(vScale.x, max(vScale.y, vScale.z));
  float u = (vScale.x == len ? vLocal.x : vScale.y == len ? vLocal.y : vLocal.z) / len + 0.5;
  float seed = h1(floor(vSeed * 3.0));
  vec3 tint = seed < 0.55 ? vec3(1.0, 0.66, 0.32) : vec3(1.0, 0.9, 0.74);
  float core = sin(u * 3.14159);
  float a = core * core * (0.5 + uSpeed * 1.2) * exp(-vDepth * 0.012) * uGain * 0.4;
  gl_FragColor = vec4(tint * a, 1.0);
  #include <colorspace_fragment>
}`;

/** The sphere's shell, charcoal, cut by its slit; the bright edge of the cut. */
const SHELL_VERTEX = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SHELL = /* glsl */ `
uniform vec3 uN;
uniform vec3 uMid;
uniform vec3 uLight;
uniform float uSlit;
uniform float uEnds;
uniform float uGain;
uniform float uInner;
varying vec3 vW;
varying vec3 vN;
void main() {
  vec3 l = vW - vec3(${CENTER.join(', ')});
  float side = dot(l, uN);
  // Along the slit: how far round from its middle (where it faces D). It opens there first,
  // with a little irregularity that both shells share, so the lips keep one thickness.
  vec3 inPlane = normalize(l - side * uN);
  float ang = acos(clamp(dot(inPlane, uMid), -1.0, 1.0));
  float hw = mix(uEnds, uSlit, exp(-ang * ang / 0.35));
  hw *= 1.0 + 0.22 * sin(ang * 23.0 + 1.3) * sin(ang * 9.1 + 0.4);
  float e = abs(side) - hw;
  if (e < 0.0) {
    // A thread of light while it is thin, cut by the cross members; open, the lattice inside.
    if (hw > 1.2 || uInner > 0.5) discard;
    // Cross members at uneven steps, some thin, some missing: not a ruler.
    float bar = step(0.9 - 0.08 * sin(ang * 41.0), fract(ang * 11.0 + 0.6 * sin(ang * 7.3)));
    vec3 core = vec3(1.0, 0.8, 0.52) * 2.4 * (1.0 - bar) + vec3(0.02, 0.018, 0.016) * bar;
    gl_FragColor = vec4(1.0 - exp(-core * min(1.0, uGain * 1.6) * 1.6), 1.0);
    #include <colorspace_fragment>
    return;
  }
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  // Machined plates: faint seams, each with a lit and a shaded lip.
  vec3 q = normalize(l);
  float u1 = fract(asin(q.y) * 7.0 / 3.14159 + 0.5);
  float u2 = fract(atan(q.z, q.x) * 6.0 / 3.14159);
  float seam = smoothstep(0.03, 0.0, min(u1, 1.0 - u1)) + smoothstep(0.025, 0.0, min(u2, 1.0 - u2));
  float rise = smoothstep(0.0, 0.03, u1) - smoothstep(0.97, 1.0, u1);
  // The lips: a chamfer near the cut turns towards it and catches the light from inside.
  float lip = 1.0 - smoothstep(0.0, 1.1, e);
  vec3 cut = -sign(side) * uN;
  vec3 nn = normalize(mix(n, normalize(n * 0.35 + cut), lip * 0.8));
  float diff = max(0.0, dot(nn, uLight));
  float spec = pow(max(0.0, dot(nn, normalize(uLight + v))), 22.0);
  vec3 base = vec3(0.0075, 0.0097, 0.0137) * (1.0 - 0.35 * seam) * (0.92 + 0.08 * rise);
  vec3 col = base * (0.1 + 1.7 * diff * vec3(0.8, 0.9, 1.0)) + vec3(0.5, 0.62, 0.8) * spec * 0.035;
  // The warm light of the first shelf, from inside, on the lips and the shell beside the cut.
  col += vec3(1.0, 0.7, 0.4) * (exp(-e / 6.0) * 0.035 + lip * 0.5 * exp(-hw / 9.0));
  if (!gl_FrontFacing || uInner > 0.5) {
    // The shell's inner face and its thickness: dark, warm where the cut lets the light in.
    col = vec3(0.004, 0.0038, 0.0036) + vec3(1.0, 0.72, 0.42) * exp(-e / 3.0) * 0.4;
  }
  col *= uGain;
  gl_FragColor = vec4(1.0 - exp(-col * 1.6), 1.0);
  #include <colorspace_fragment>
}`;

/** The slit's amber leaks into the dark at D: three of different lengths, dust in them. */
const LEAK_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const LEAK = /* glsl */ `
uniform float uLeak;
uniform float uGain;
uniform float uSeed;
varying vec2 vUv;
float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float along = vUv.x;
  float across = (vUv.y - 0.5) * 2.0;
  float spread = 0.2 + along * 1.1;
  float beam = exp(-pow(across / spread, 2.0) * 3.0) * pow(1.0 - along, 1.6) * smoothstep(0.0, 0.04, along);
  vec2 g = floor(vec2(along * 260.0, vUv.y * 60.0) + uSeed * 13.0);
  float dust = step(0.994, h1(g)) * 1.4;
  float a = beam * (0.16 + dust) * uLeak * uGain;
  gl_FragColor = vec4(vec3(1.0, 0.66, 0.32) * a, 1.0);
  #include <colorspace_fragment>
}`;

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

/** Drawn at four times the design size, so text stays sharp up close. */
const SCALE = 4;

function pixelWindow(draw: Draw, w = 64, h = 48): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w * SCALE;
  c.height = h * SCALE;
  const g = c.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = false;
    g.scale(SCALE, SCALE);
    draw(g, w, h);
  }
  const t = new CanvasTexture(c);
  t.magFilter = NearestFilter;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const text = (
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  col: string,
  size = 6,
): void => {
  g.fillStyle = col;
  g.font = `600 ${size}px ui-monospace, Menlo, monospace`;
  g.fillText(s, x, y);
};

/** What each gap shows, in GAPS order: newest first, like the fall itself. */
const WINDOWS: Draw[] = [
  // 2020 · the first Python program
  (g, w) => {
    g.fillStyle = '#1e1f22';
    g.fillRect(0, 0, w, 48);
    text(g, "print('Olá,", 4, 12, '#cf8e6d');
    text(g, " Mundo!')", 4, 20, '#6aab73');
    g.fillStyle = '#333';
    g.fillRect(4, 28, w - 8, 1);
    text(g, 'Olá, Mundo!', 4, 38, '#ece7dc');
  },
  // 2019 to 2020 · the desert
  (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#5b3a22');
    gr.addColorStop(0.5, '#e3b27a');
    gr.addColorStop(0.52, '#8d5a33');
    gr.addColorStop(1, '#3d2414');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c48a52';
    g.beginPath();
    g.ellipse(18, 30, 30, 8, 0, 0, Math.PI * 2);
    g.fill();
  },
  // 2012 to 2020 · structures: a column on its footing, in the soil
  (g, w, h) => {
    g.fillStyle = '#0c0e12';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(176,138,90,.35)';
    g.fillRect(0, 20, w, 28);
    g.fillStyle = '#c9ccd2';
    g.fillRect(30, 4, 4, 26);
    g.fillStyle = '#7ee2a8';
    g.fillRect(20, 30, 24, 6);
  },
  // 2011 · the choice: three cards, the first one picked
  (g, w, h) => {
    g.fillStyle = '#e3ebc4';
    g.fillRect(0, 0, w, h);
    (
      [
        ['#ffd166', 3],
        ['#f7f9ec', 23],
        ['#f7f9ec', 43],
      ] as const
    ).forEach(([c, x]) => {
      g.fillStyle = '#1f2a1a';
      g.fillRect(x - 1, 9, 20, 30);
      g.fillStyle = c;
      g.fillRect(x, 10, 18, 28);
    });
  },
];

/** Barrel distortion with a little color fringing, scaled so the corners stay filled. */
const LENS = /* glsl */ `
uniform sampler2D tMap;
uniform float uK;
uniform float uAspect;
varying vec2 vUv;
vec2 bend(vec2 uv, float k) {
  vec2 c = (uv - 0.5) * vec2(uAspect, 1.0);
  float edge = (uAspect * uAspect + 1.0) * 0.25;
  c *= (1.0 + k * dot(c, c)) / (1.0 + k * edge);
  return c / vec2(uAspect, 1.0) + 0.5;
}
void main() {
  float r = texture2D(tMap, bend(vUv, uK * 1.02)).r;
  vec2 gb = bend(vUv, uK);
  float g = texture2D(tMap, gb).g;
  float b = texture2D(tMap, bend(vUv, uK * 0.98)).b;
  vec2 c = vUv - 0.5;
  float vignette = 1.0 - dot(c, c) * 0.55;
  gl_FragColor = vec4(vec3(r, g, b) * vignette, 1.0);
  #include <colorspace_fragment>
}`;

/** The first computer's screen, booting. */
const BOOT: Draw = (g, w, h) => {
  g.fillStyle = '#0b0f0a';
  g.fillRect(0, 0, w, h);
  text(g, 'CPU: PENTIUM', 4, 10, '#b6f3a1');
  text(g, 'MEMORY TEST:', 4, 19, '#b6f3a1');
  text(g, '65536K OK', 4, 27, '#b6f3a1');
  text(g, 'HDD 8 GB..OK', 4, 36, '#b6f3a1');
};

/** A box's matrix for an instance. */
const place = (o: Object3D, [x, y, z, sx, sy, sz]: Box): Object3D => {
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.updateMatrix();
  return o;
};

export function createWorld({ canvas, coarse, still }: Options): World | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: !coarse,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }
  const levels = coarse ? PHONE : DESKTOP;
  let level = 0;
  const dprFor = (l: Level): number => Math.min(window.devicePixelRatio || 1, l.dpr);
  renderer.setPixelRatio(dprFor(levels[0] ?? FLOOR));
  renderer.outputColorSpace = SRGBColorSpace;

  const lattice = latticeFor(coarse);
  const scene = new Scene();
  const dark = new Color(0x030304);
  scene.background = dark.clone();
  const cam = new PerspectiveCamera(62, 1, 0.1, 1400);
  scene.add(cam);

  const uniforms = {
    uSpeed: { value: 0 },
    uGlow: { value: 1 },
    uGain: { value: 1 },
    uFlat: { value: 1e4 },
    uShellOn: { value: 0 },
    uSN: { value: new Vector3(...SLIT_NORMAL) },
    uSMid: { value: new Vector3(...D_DIR) },
    uSSlit: { value: 0.25 },
    uSEnds: { value: 0.25 },
    uSink: { value: 0 },
    uBendR: { value: RS },
    uSkirt: { value: 0 },
    uLP: { value: Array.from({ length: SPILLS }, () => new Vector3(0, 1e4, 0)) },
    uLC: { value: Array.from({ length: SPILLS }, () => new Vector3()) },
  };
  const material = (fragmentShader: string, extra: Partial<ShaderMaterial> = {}): ShaderMaterial =>
    Object.assign(new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms }), extra);
  const beamMat = material(BEAM);
  const nodeMat = material(NODE);
  const roomMat = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: ROOM_FRAG,
    uniforms,
    defines: { ROOM: '' },
  });
  const glintMat = material(GLINT, {
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  // Long boxes get segments along their length, so the dome bends them.
  const geoX = new BoxGeometry(1, 1, 1, 24, 1, 1);
  const geoZ = new BoxGeometry(1, 1, 1, 1, 1, 24);
  const geoY = new BoxGeometry(1, 1, 1);
  const geoSlat = new BoxGeometry(1, 1, 1, 4, 1, 4);
  const geoNode = new BoxGeometry(1, 1, 1, 2, 2, 2);
  const disposables: { dispose(): void }[] = [
    beamMat,
    nodeMat,
    roomMat,
    glintMat,
    geoX,
    geoZ,
    geoY,
    geoSlat,
    geoNode,
  ];

  const o = new Object3D();
  const instance = (list: readonly Box[], geo: BoxGeometry, mat: ShaderMaterial): InstancedMesh => {
    const m = new InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((b, i) => m.setMatrixAt(i, place(o, b).matrix));
    m.count = list.length;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  instance(lattice.posts, geoY, beamMat);
  instance(lattice.beamsX, geoX, beamMat);
  instance(lattice.beamsZ, geoZ, beamMat);
  instance(lattice.slats, geoSlat, beamMat);
  instance(lattice.glints, geoSlat, glintMat);
  const nodes = instance(lattice.nodes, geoNode, nodeMat);

  // The rooms: every part of every room in one draw, nearest the way first.
  const parts = lattice.rooms.flatMap((r) => r.parts);
  const roomParts = lattice.rooms.map((r) => r.parts.length);
  const geoRoom = new BoxGeometry(1, 1, 1);
  disposables.push(geoRoom);
  const rooms = new InstancedMesh(geoRoom, roomMat, Math.max(1, parts.length));
  const tints = new Float32Array(parts.length * 3);
  const kinds = new Float32Array(parts.length);
  parts.forEach((pt, i) => {
    rooms.setMatrixAt(i, place(o, pt.box).matrix);
    tints.set(pt.tint, i * 3);
    kinds[i] = pt.part === 'wood' ? 0 : pt.part === 'shelf' ? 1 : 2;
  });
  geoRoom.setAttribute('aTint', new InstancedBufferAttribute(tints, 3));
  geoRoom.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1));
  rooms.frustumCulled = false;
  scene.add(rooms);

  // The sphere round it all: a machined shell with a thickness (an outer and an inner face,
  // cut by the same slit), lit cold from one side, and three amber leaks out of the slit.
  const shellUniforms = {
    uN: { value: new Vector3(...SLIT_NORMAL) },
    uMid: { value: new Vector3(...D_DIR) },
    uLight: { value: new Vector3(...SHELL_LIGHT) },
    uSlit: { value: 0.25 },
    uEnds: { value: 0.25 },
    uGain: { value: 1 },
    uInner: { value: 0 },
  };
  const shellGeo = new SphereGeometry(RS, coarse ? 96 : 160, coarse ? 64 : 120);
  const shellMat = new ShaderMaterial({
    vertexShader: SHELL_VERTEX,
    fragmentShader: SHELL,
    uniforms: shellUniforms,
    side: DoubleSide,
  });
  const shell = new Mesh(shellGeo, shellMat);
  shell.position.set(...CENTER);
  const innerGeo = new SphereGeometry(RS - 2.2, coarse ? 72 : 128, coarse ? 48 : 96);
  const innerMat = new ShaderMaterial({
    vertexShader: SHELL_VERTEX,
    fragmentShader: SHELL,
    uniforms: { ...shellUniforms, uInner: { value: 1 } },
    side: DoubleSide,
  });
  const inner = new Mesh(innerGeo, innerMat);
  inner.position.set(...CENTER);
  scene.add(shell, inner);
  disposables.push(shellGeo, shellMat, innerGeo, innerMat);
  // The leaks: from three points along the slit's front, out to the left of D's view, each
  // a long flat beam facing the camera there.
  const leakGeo = new PlaneGeometry(1, 1);
  leakGeo.translate(0.5, 0, 0);
  const leakUniforms = { uLeak: { value: 1 }, uGain: { value: 1 } };
  const leaks = new Group();
  const along = new Vector3(...SLIT_NORMAL).cross(new Vector3(...D_DIR)).normalize();
  const toCam = new Vector3(...D_DIR);
  const left = new Vector3(...D_BASIS.right).multiplyScalar(-1);
  for (const [k, len, wide, tip] of [
    // Fanned, not parallel: each leaves the slit at its own angle and length.
    [-0.24, 58, 12, 0.42],
    [0.04, 115, 20, -0.06],
    [0.31, 36, 9, -0.38],
  ] as const) {
    const start = new Vector3(...D_DIR)
      .multiplyScalar(Math.cos(k))
      .addScaledVector(along, Math.sin(k))
      .multiplyScalar(RS)
      .add(new Vector3(...CENTER));
    const x = left
      .clone()
      .addScaledVector(new Vector3(...D_BASIS.up), tip)
      .normalize();
    const y = new Vector3().crossVectors(toCam, x).normalize();
    const z = new Vector3().crossVectors(x, y).normalize();
    const mat = new ShaderMaterial({
      vertexShader: LEAK_VERTEX,
      fragmentShader: LEAK,
      uniforms: { ...leakUniforms, uSeed: { value: k * 7 } },
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
      side: DoubleSide,
    });
    const m = new Mesh(leakGeo, mat);
    m.matrix.makeBasis(x.multiplyScalar(len), y.multiplyScalar(wide), z);
    m.matrix.setPosition(start);
    m.matrixAutoUpdate = false;
    leaks.add(m);
    disposables.push(mat);
  }
  disposables.push(leakGeo);
  scene.add(leaks);

  // Stars round the sphere, outside the lattice, gone once inside.
  const rndStar = seeded(777);
  const starCount = coarse ? 700 : 1800;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = rndStar() * 2 - 1;
    const a = rndStar() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u) * 900;
    starPos.set([Math.cos(a) * r, u * 900 + CENTER[1], Math.sin(a) * r], i * 3);
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new BufferAttribute(starPos, 3));
  const starMat = new PointsMaterial({
    color: 0xe8e2d6,
    size: coarse ? 1.4 : 1.6,
    sizeAttenuation: false,
    transparent: true,
    depthWrite: false,
  });
  const stars = new Points(starGeo, starMat);
  scene.add(stars);
  disposables.push(starGeo, starMat);

  // The visitor's own legs at E (src/scenes/passage/legs.ts), loaded with the renderer.
  const legs = createLegs();
  disposables.push(legs);
  let legsOn = false;

  // The memories: small 3D scenes beside the path, each with a light that leaks onto the beams.
  // They stand outside the sphere: they show from the mouth on.
  const memoryGroup = new Group();
  scene.add(memoryGroup);
  memoryGroup.add(new AmbientLight(0x2a2420, 0.6));
  const places = MEMORY_T.map((t, i) => ({ ...memoryAt(i), face: pathAt(t) }));
  const memories = createMemories(
    memoryGroup,
    places,
    { ...COMPUTER, face: pathAt(1) },
    {
      code: () => pixelWindow(WINDOWS[0] ?? (() => undefined)),
      boot: () => pixelWindow(BOOT, 64, 44),
    },
  );
  disposables.push(memories);
  // The first shelf: a room just inside the shell, between the slit's middle and its top, on
  // the way the camera goes, lit warm; its light leaks onto the lattice round it, and the
  // camera follows it from the slit to the honeycomb (review of #137).
  const roomDir = new Vector3(...D_DIR).lerp(new Vector3(0, 1, 0), 0.12).normalize();
  const shelfAt = roomDir
    .clone()
    .multiplyScalar(RS - 5.5)
    .add(new Vector3(...CENTER));
  const first = room(-0.01, 0, 0, seeded(99));
  const firstGeo = new BoxGeometry(1, 1, 1);
  const firstParts = first.parts;
  const firstTints = new Float32Array(firstParts.length * 3);
  const firstKinds = new Float32Array(firstParts.length);
  const firstMesh = new InstancedMesh(
    firstGeo,
    new ShaderMaterial({
      vertexShader: FLAT_VERTEX(VERTEX),
      fragmentShader: ROOM_FRAG,
      uniforms,
      defines: { ROOM: '', FIRST: '' },
    }),
    firstParts.length,
  );
  firstParts.forEach((pt, i) => {
    firstMesh.setMatrixAt(i, place(o, pt.box).matrix);
    firstTints.set(pt.tint, i * 3);
    firstKinds[i] = pt.part === 'wood' ? 0 : pt.part === 'shelf' ? 1 : 2;
  });
  firstGeo.setAttribute('aTint', new InstancedBufferAttribute(firstTints, 3));
  firstGeo.setAttribute('aKind', new InstancedBufferAttribute(firstKinds, 1));
  // Open towards the outside (its open side faces -x in its own frame).
  firstMesh.position.copy(shelfAt);
  firstMesh.quaternion.setFromUnitVectors(new Vector3(-1, 0, 0), roomDir);
  firstMesh.frustumCulled = false;
  firstMesh.visible = false;
  scene.add(firstMesh);
  disposables.push(firstGeo, firstMesh.material as ShaderMaterial);
  uniforms.uLP.value[5]?.copy(shelfAt);
  const shelfColor = new Vector3(1.0, 0.62, 0.3);
  memories.spills.forEach((sp, i) => {
    uniforms.uLP.value[i]?.copy(sp.position);
    uniforms.uLC.value[i]?.set(sp.color.r, sp.color.g, sp.color.b);
  });

  // The lens: the frame is drawn into a texture, then bent a little outward (barrel), with a
  // trace of color fringing at the edges, like an ultra-wide lens. Only after the fall.
  const target = new WebGLRenderTarget(1, 1, { samples: coarse ? 0 : 4, type: HalfFloatType });
  const lensUniforms = {
    tMap: { value: target.texture },
    uK: { value: 0 },
    uAspect: { value: 1 },
  };
  const lensMat = new ShaderMaterial({
    uniforms: lensUniforms,
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: LENS,
  });
  const lensGeo = new PlaneGeometry(2, 2);
  const lensScene = new Scene();
  lensScene.add(new Mesh(lensGeo, lensMat));
  const lensCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  disposables.push(target, lensMat, lensGeo);

  // Specks of light drifting in the shaft and along the glide.
  const n = levels[0]?.dust ?? 480;
  const rnd = seeded(4242);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = pathAt(rnd());
    pos[i * 3] = p.x + (rnd() - 0.5) * 18;
    pos[i * 3 + 1] = p.y + (rnd() - 0.5) * 12;
    pos[i * 3 + 2] = p.z + (rnd() - 0.5) * 18;
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute('position', new BufferAttribute(pos, 3));
  const dustMat = new PointsMaterial({
    color: 0xffc77a,
    size: 0.08,
    transparent: true,
    opacity: 0.85,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(dustGeo, dustMat);
  const dust = new Points(dustGeo, dustMat);
  scene.add(dust);

  /** Set what a level of detail draws. */
  const apply = (l: Level): void => {
    renderer.setPixelRatio(dprFor(l));
    nodes.count = Math.min(lattice.nodes.length, l.nodes);
    rooms.count = roomParts.slice(0, l.rooms).reduce((a, b) => a + b, 0);
    dustGeo.setDrawRange(0, Math.min(n, l.dust));
  };
  apply(levels[0] ?? FLOOR);

  // Every program compiles now, in the dark, not on the first frame that needs it.
  renderer.compile(scene, cam);

  /** Frames counted in one-second windows: two under 50 fps take the detail one level down. */
  const meter = { from: 0, frames: 0, slow: 0, last: 0 };
  const measure = (now: number): void => {
    if (now - meter.last > 250 || !meter.from) {
      // A gap (a hidden tab, a build) is not a slow device: start a fresh window.
      meter.from = now;
      meter.frames = 0;
    }
    meter.last = now;
    meter.frames++;
    if (now - meter.from < 1000) return;
    const fps = (meter.frames * 1000) / (now - meter.from);
    meter.from = now;
    meter.frames = 0;
    meter.slow = fps < 50 ? meter.slow + 1 : 0;
    if (meter.slow >= 2 && level < levels.length - 1) {
      level++;
      meter.slow = 0;
      apply(levels[level] ?? FLOOR);
    }
  };

  let lastNow = 0;
  // The projection is right from the first frame, whatever size the canvas had before.
  const view = createView(renderer, cam);

  return {
    level: () => level,
    draw(frame) {
      const { speed, now } = frame;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      view.fit(w, h);
      if (!still) measure(now);
      // The projection's aspect, for the E2E tests to set against the canvas (tests/e2e/gpu.spec.ts).
      if (TEST_HOOKS) canvas.dataset['testAspect'] = cam.aspect.toFixed(4);
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const gain = frame.gain ?? 1;
      const flow = frame.flow ?? speed;
      uniforms.uSpeed.value = still ? 0 : flow;
      uniforms.uGain.value = gain;
      shellUniforms.uGain.value = gain;
      leakUniforms.uGain.value = gain;
      scene.background = dark.clone().multiplyScalar(Math.min(1, gain));

      const pose = frame.pose;
      let portrait = w / h < 0.8;
      let k = 0;
      if (pose) {
        cam.position.set(...pose.pos);
        cam.quaternion.set(...pose.quat);
        cam.fov = pose.fov;
        cam.updateProjectionMatrix();
        uniforms.uFlat.value = pose.flat;
        uniforms.uSink.value = pose.sink;
        uniforms.uBendR.value = pose.bendR;
        uniforms.uLC.value[5]?.copy(shelfColor).multiplyScalar(pose.shelf * 6);
        firstMesh.visible = pose.shelf > 0.01;
        uniforms.uSkirt.value = pose.skirt;
        shellUniforms.uSlit.value = pose.slit;
        shellUniforms.uEnds.value = pose.slitEnds;
        const whole = pose.slitEnds < RS * 2;
        uniforms.uShellOn.value = whole ? 1 : 0;
        uniforms.uSSlit.value = pose.slit;
        uniforms.uSEnds.value = pose.slitEnds;
        shell.visible = whole;
        inner.visible = whole;
        leakUniforms.uLeak.value = pose.leaks;
        leaks.visible = pose.leaks > 0.01;
        stars.visible = pose.stars > 0.01;
        starMat.opacity = pose.stars * Math.min(1, gain * 1.3);
        legsOn = legs.update(cam, pose.legs, gain, w / h);
        memoryGroup.visible = pose.memories;
        dust.visible = pose.memories;
      } else {
        uniforms.uFlat.value = 1e4;
        uniforms.uSink.value = 0;
        uniforms.uLC.value[5]?.set(0, 0, 0);
        firstMesh.visible = false;
        uniforms.uShellOn.value = 0;
        shell.visible = false;
        inner.visible = false;
        leaks.visible = false;
        stars.visible = false;
        legsOn = false;
        memoryGroup.visible = true;
        dust.visible = true;
        const a = aim(cam, frame, w, h, still);
        portrait = a.portrait;
        k = a.nav * (frame.lens ?? 1);
      }
      if (!still) dust.rotation.y += dt * 0.03 * (0.3 + flow);
      const lens = (levels[level]?.lens ?? true) ? k * (portrait ? 0.24 : 0.17) : 0;
      if (lens < 0.01) {
        renderer.setRenderTarget(null);
        renderer.render(scene, cam);
        if (legsOn) legs.render(renderer, cam);
        return;
      }
      const dpr = renderer.getPixelRatio();
      const tw = Math.round(w * dpr);
      const th = Math.round(h * dpr);
      if (target.width !== tw || target.height !== th) target.setSize(tw, th);
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      lensUniforms.uK.value = lens;
      lensUniforms.uAspect.value = w / h;
      renderer.render(lensScene, lensCam);
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      // Give the context back soon, not whenever the browser collects the canvas: two frames
      // on, once the page no longer shows it (src/scenes/gl-slot.ts, loseLater).
      loseLater(renderer.getContext());
    },
  };
}

/** Build the lattice ahead of time (it takes a fifth of a second), so a build does not. */
export const warm = (coarse: boolean): void => void latticeFor(coarse);
