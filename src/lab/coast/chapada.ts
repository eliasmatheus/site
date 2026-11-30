/**
 * The base place behind the traveller: a Chapada Diamantina canyon. Beyond the plateau the land
 * drops into a deep green valley, and across it rise flat-topped mesas of layered sandstone,
 * their cliffs catching the last pink-orange light of the Sun set behind the camera, their
 * forested slopes sinking into the mist. One place, composed for the lens, not a map.
 */
import * as THREE from 'three';
import { fbm } from '../earth/terrain';
import type { Frame } from './backdrop';

/** The valley floor: below the plateau's edge, so mostly hidden; the talus sinks into it. */
export const VALLEY_Y = -60;

const at = (f: Frame, d: number, x: number, y: number): THREE.Vector3 =>
  f.eye.clone().setY(0).addScaledVector(f.forward, d).addScaledVector(f.right, x).setY(y);

const VERTEX = `
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const NOISE = `
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p *= 2.1; a *= 0.5; } return s; }
`;

/** Sandstone cliff: strata bands, rain streaks, alpenglow on the faces turned to the Sun. */
const CLIFF = `
uniform vec3 uGlow, uHaze, uEye;
uniform float uHazeDensity, uTop, uBase;
varying vec3 vWorld;
varying vec3 vN;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  float a = atan(vWorld.z, vWorld.x) * 300.0 + vWorld.x * 0.02;
  // Horizontal strata: thin bands of paler and darker rock, slightly wavy.
  float y = vWorld.y + 6.0 * fb(vWorld.xz * 0.004);
  float strata = 0.5 + 0.5 * sin(y * 0.45) * 0.6 + 0.4 * n2(vec2(y * 0.08, 0.0));
  // Vertical streaks where rain runs down.
  float streak = fb(vec2(vWorld.x * 0.05 + vWorld.z * 0.05, y * 0.004));
  vec3 rock = mix(vec3(0.55, 0.26, 0.12), vec3(0.92, 0.6, 0.36), strata * 0.6 + streak * 0.4);
  rock *= 0.75 + 0.35 * n2(vec2(vWorld.x * 0.3 + vWorld.z * 0.3, y * 0.3));
  // Darker, greener near the foot (moss and scrub creeping up).
  float h = clamp((vWorld.y - uBase) / max(uTop - uBase, 1.0), 0.0, 1.0);
  rock = mix(rock * vec3(0.55, 0.7, 0.55), rock, smoothstep(0.0, 0.35, h));
  // Light: a warm alpenglow on the faces towards the Sun, a cool sky light elsewhere.
  float glow = max(dot(n, normalize(uGlow)), 0.0);
  vec3 lit = rock * (vec3(0.16, 0.17, 0.26) + vec3(1.7, 0.95, 0.68) * pow(glow, 1.1));
  float dist = length(vWorld - uEye);
  float fogK = 1.0 - exp(-pow(dist * uHazeDensity, 1.6));
  lit = mix(lit, uHaze, fogK);
  gl_FragColor = vec4(lit, 1.0);
  #include <colorspace_fragment>
}`;

/** Forest on the talus and the valley floor: dark green, mottled, misty with distance and depth. */
const FOREST = `
uniform vec3 uGlow, uHaze, uEye;
uniform float uHazeDensity, uValley;
varying vec3 vWorld;
varying vec3 vN;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  float canopy = fb(vWorld.xz * 0.05) * 0.7 + n2(vWorld.xz * 0.6) * 0.3;
  vec3 col = mix(vec3(0.03, 0.06, 0.035), vec3(0.09, 0.14, 0.065), canopy);
  // Gullies and spurs running down the slope: light and shade in long vertical strips.
  float gully = fb(vec2((vWorld.x + vWorld.z) * 0.012, vWorld.y * 0.003));
  col *= 0.55 + 0.9 * gully;
  // Lighter towards the top of the slope, where the light reaches.
  col *= 0.8 + 0.5 * smoothstep(uValley, uValley + 400.0, vWorld.y);
  float glow = max(dot(n, normalize(uGlow)), 0.0);
  col *= 0.6 + 1.2 * glow;
  float dist = length(vWorld - uEye);
  float fogK = 1.0 - exp(-pow(dist * uHazeDensity, 1.6));
  // Mist lying low in the valley.
  float mist = smoothstep(uValley + 160.0, uValley, vWorld.y) * 0.65;
  col = mix(col, uHaze, clamp(fogK + mist, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

let HAZE_DENSITY = 0.00011;

function material(
  f: Frame,
  frag: string,
  extra: Record<string, THREE.IUniform>,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: frag,
    uniforms: {
      uGlow: { value: f.glow },
      uHaze: { value: f.haze },
      uEye: { value: f.eye },
      uHazeDensity: { value: HAZE_DENSITY },
      ...extra,
    },
  });
}

/**
 * A mesa: a flat top, a sheer cliff all round and a forested talus skirt down to the valley.
 * The footprint is a ragged ellipse.
 */
function mesa(
  f: Frame,
  d: number,
  x: number,
  radius: number,
  aspect: number,
  topY: number,
  cliffH: number,
  seed: number,
): THREE.Group {
  const g = new THREE.Group();
  const N = 120;
  const centre = at(f, d, x, 0);
  const rot = Math.atan2(f.right.x, f.right.z);
  const ring = (k: number, scale: number, y: number, out = 0): THREE.Vector3 => {
    const a = (k / N) * Math.PI * 2;
    const r =
      radius *
        (1 + 0.5 * (fbm(Math.cos(a) * 2.4 + seed, Math.sin(a) * 2.4 + seed, 5) - 0.5) * 2) *
        scale +
      out;
    const lx = Math.cos(a) * r;
    const lz = Math.sin(a) * r * aspect;
    // A ragged rim: the top edge rises and dips, notched where blocks have fallen.
    const rim = y === topY ? (fbm(a * 3 + seed * 2, seed, 4) - 0.5) * cliffH * 0.35 : 0;
    return new THREE.Vector3(
      centre.x + lx * Math.cos(rot) + lz * Math.sin(rot),
      y + rim,
      centre.z - lx * Math.sin(rot) + lz * Math.cos(rot),
    );
  };
  const base = topY - cliffH;
  const strip = (
    inner: (k: number) => THREE.Vector3,
    outer: (k: number) => THREE.Vector3,
  ): THREE.BufferGeometry => {
    const pos: number[] = [];
    const index: number[] = [];
    for (let k = 0; k <= N; k++) {
      const a = inner(k % N);
      const b = outer(k % N);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      if (k < N) {
        const i = k * 2;
        index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  };
  // Cliff: from the rim straight down (a little outward at the foot).
  const cliff = strip(
    (k) => ring(k, 1, topY),
    (k) => ring(k, 1.03, base),
  );
  g.add(
    new THREE.Mesh(cliff, material(f, CLIFF, { uTop: { value: topY }, uBase: { value: base } })),
  );
  // Talus: forested slope from the foot of the cliff down to the valley.
  const talus = strip(
    (k) => ring(k, 1.03, base),
    (k) => ring(k, 1.03, VALLEY_Y - 10, (base - VALLEY_Y) * 1.8),
  );
  g.add(new THREE.Mesh(talus, material(f, FOREST, { uValley: { value: VALLEY_Y } })));
  // Top: a dark, scrubby flat.
  const topPos: number[] = [centre.x, topY + 4, centre.z];
  const topIdx: number[] = [];
  for (let k = 0; k <= N; k++) {
    const p = ring(k % N, 1, topY);
    topPos.push(p.x, p.y, p.z);
    if (k < N) topIdx.push(0, k + 2, k + 1);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  top.setIndex(topIdx);
  top.computeVertexNormals();
  g.add(new THREE.Mesh(top, material(f, FOREST, { uValley: { value: VALLEY_Y } })));
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) (o.material as THREE.Material).side = THREE.DoubleSide;
  });
  return g;
}

export function createChapada(f: Frame) {
  const group = new THREE.Group();
  // Mesas, near to far: one big butte on the right, the rest stacked behind and to the left,
  // a long escarpment closing the far horizon.
  for (const [d, x, radius, aspect, topY, cliffH, seed] of [
    [2600, 900, 260, 0.7, 430, 150, 1.3],
    [3400, -1150, 380, 0.6, 380, 140, 4.7],
    [4900, 250, 520, 0.5, 520, 190, 2.2],
    [6600, -2500, 800, 0.5, 600, 220, 7.9],
    [7400, 2700, 700, 0.5, 560, 210, 3.6],
    [11500, -300, 3000, 0.25, 760, 260, 5.5],
  ] as const) {
    group.add(mesa(f, d, x, radius, aspect, topY, cliffH, seed));
  }
  // The valley floor: forest under mist, out to the horizon.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60000, 60000, 1, 1),
    material(f, FOREST, { uValley: { value: VALLEY_Y } }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.copy(at(f, 6000, 0, VALLEY_Y));
  group.add(floor);
  return group;
}

/**
 * The last step of the background: far mesas, taller than life and pale with haze, closing the
 * horizon so the scale keeps growing as the eye rises.
 */
export function createGiants(f: Frame): THREE.Group {
  const group = new THREE.Group();
  // Far and pale: they read as shapes in the haze, not as rock.
  const before = HAZE_DENSITY;
  HAZE_DENSITY = 0.00017;
  for (const [d, x, radius, aspect, topY, cliffH, seed] of [
    [7500, -1900, 900, 0.5, 950, 420, 7.9],
    [8800, 1800, 1100, 0.5, 1200, 480, 3.6],
    [11000, -300, 1600, 0.4, 1500, 560, 2.2],
    [13500, -3600, 2400, 0.3, 1750, 640, 5.5],
    [14000, 3800, 2200, 0.3, 1900, 640, 9.1],
  ] as const) {
    group.add(mesa(f, d, x, radius, aspect, topY, cliffH, seed));
  }
  HAZE_DENSITY = before;
  return group;
}
