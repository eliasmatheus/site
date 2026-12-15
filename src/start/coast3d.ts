/**
 * The coast and its launch as one place seen through one lens (Astra's plan of 15/12/2026): the
 * traveller's perspective camera in the Start's renderer. Drawn by src/start/main.ts between the
 * plateau's sky and the front pass (the path, him, the leaves); every placement comes from
 * src/start/launch.ts, in device px (y down).
 *
 * - The coast plate is projected onto the ground (the beach, the sea) and onto a far backdrop
 *   (the hills), from a projector that is the camera at C. Seen from there it is the plate pixel
 *   for pixel; when the camera moves sideways from C to D, the near beach moves 4% of the screen
 *   and the base 1%. Above the line of the land the plate is cut out: the plateau's sky goes on
 *   behind it.
 * - The pad's towers, flag and deck are planes cut from pad.webp, at the base's depth. The rocket
 *   is a body of revolution of rocket.webp's profile (core and two boosters), lit along radial
 *   normals.
 * - The steam is three volumes (two behind the towers, one low in front), integrated at half
 *   resolution through a periodic noise volume (vapor-32.webp), its clock the scene's progress.
 * - The core's glow is a continuous falloff, dithered; the reflection runs down the water only,
 *   broken by the sea's flow.
 */
import * as THREE from 'three';
import type { LaunchFrame, Shot } from './launch';

/** The rocket's sprite (px), its axis and its parts' profiles: half-width by row from its top. */
const RW = 128;
const RH = 640;
const AXIS = 63.5;
/** The core: its fairing and body (rows from the top, half-widths), from rocket.webp's alpha. */
const CORE: readonly (readonly [number, number])[] = [
  [6, 0],
  [8, 4],
  [16, 8.5],
  [24, 12.5],
  [32, 15.5],
  [40, 17.5],
  [48, 19.5],
  [56, 20.5],
  [118, 20.5],
  [128, 18.5],
  [136, 16.5],
  [144, 15.5],
  [612, 15.5],
  [618, 12],
  [640, 13],
];
/** A booster: its axis (px from the core's) and profile. */
const BOOSTER_X = 24.5;
const BOOSTER: readonly (readonly [number, number])[] = [
  [344, 0],
  [352, 4],
  [362, 6.5],
  [376, 8],
  [612, 8],
  [618, 6],
  [640, 7],
];

/** The pad's parts in pad.webp (px: x, y, w, h), none overlapping. */
const PAD_PARTS: readonly (readonly [number, number, number, number])[] = [
  // The flag and its pole.
  [24, 130, 124, 285],
  // The towers.
  [146, 20, 82, 395],
  [552, 20, 88, 395],
  // The deck: lamps, platform, railings.
  [0, 415, 768, 97],
];

/** The camera's vertical angle of view (the traveller's, src/start/main.ts). */
const FOV = Math.PI / 6;
/** The base's depth (world units), and the far backdrop's, against it. */
const ZP = 100;
const ZB = ZP * 3;

/** Shared GLSL: the screen position (px, y down) and the coast's reveal under its mist. */
const COMMON = `
uniform vec2 uRes;
uniform vec2 uReveal; // the front's screen y (px), its band (px)
float revealed(float y) { return smoothstep(uReveal.x - uReveal.y, uReveal.x + uReveal.y, y); }
vec2 screenPx() { return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y); }
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

const QUAD_VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';

const GROUND = (ridge: number): string => `
precision highp float;
${COMMON}
uniform sampler2D uCoast, uFlow;
uniform vec2 uCoastSize;
uniform vec4 uCam;    // focal (px), principal point x, y (px), camera x (world)
uniform vec4 uProj;   // the coast at the projector: x, y, scale (px), the camera's height
uniform vec2 uRidge[${ridge}];
uniform float uMist, uClock;
uniform vec4 uNoz;    // the nozzle on the screen (px), the core, the reflection
uniform vec3 uNozW;   // the nozzle (world)
uniform vec3 uLight;  // the core's reach (world), the reflection's top and bottom (px)
uniform float uWp;    // the pad's width (world)

float ridgeAt(float x) {
  float y = uRidge[0].y;
  for (int i = 1; i < ${ridge}; i++) {
    vec2 a = uRidge[i - 1];
    vec2 b = uRidge[i];
    if (x >= a.x && x <= b.x) y = mix(a.y, b.y, (x - a.x) / max(b.x - a.x, 1e-3));
  }
  if (x > uRidge[${ridge - 1}].x) y = uRidge[${ridge - 1}].y;
  return y;
}

void main() {
  vec2 sp = screenPx();
  float f = uCam.x;
  vec3 d = vec3((sp.x - uCam.y) / f, -(sp.y - uCam.z) / f, -1.0);
  vec3 o = vec3(uCam.w, 0.0, 0.0);
  // The ground (the beach and the sea) up to the backdrop, then the backdrop (the hills, the far
  // sea), both seen from the projector: the camera at C.
  float t = ${ZB.toFixed(1)};
  if (d.y < 0.0) t = min(t, uProj.w / -d.y);
  vec3 P = o + d * t;
  vec2 pp = vec2(f * P.x / -P.z + uCam.y, -f * P.y / -P.z + uCam.z);
  vec2 img = (pp - uProj.xy) / uProj.z;
  vec3 c = texture2D(uCoast, vec2(img.x / uCoastSize.x, 1.0 - img.y / uCoastSize.y)).rgb;
  // Only the land and the sea, cut along the line of the land, one device px soft.
  float land = clamp((img.y - ridgeAt(img.x)) * uProj.z + 0.5, 0.0, 1.0);
  float a = land * revealed(pp.y);

  // The core lights the ground round the pad, falling off with distance.
  float near = exp(-length(P - uNozW) / uLight.x);
  c += c * vec3(1.0, 0.6, 0.3) * uNoz.z * near * 2.2;

  // The reflection on the water only, from the pad's foot to the near shore, broken by the
  // sea's flow (the plateau's sea-flow map as a field of waves).
  if (uNoz.w > 0.001 && sp.y > uLight.y && sp.y < uLight.z) {
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    float water = smoothstep(0.0, 0.06, c.b - c.g) * (1.0 - smoothstep(0.32, 0.55, lum));
    vec2 wq = P.xz / (uWp * 0.9) + vec2(uClock * 0.04, uClock * 0.11);
    vec4 fl = textureLod(uFlow, fract(wq), 2.0);
    float len = uLight.z - uLight.y;
    float k = (sp.y - uLight.y) / len;
    float w = uWp * f / -P.z * (0.03 + 0.06 * k);
    float x = sp.x - uNoz.x + (fl.r - 0.5) * w * 2.5;
    // Broken by the waves painted on the water: the light catches the faces brighter than
    // their surroundings.
    vec2 cuv = vec2(img.x / uCoastSize.x, 1.0 - img.y / uCoastSize.y);
    float blur = dot(textureLod(uCoast, cuv, 3.0).rgb, vec3(0.299, 0.587, 0.114));
    float faces = clamp((lum - blur) * 12.0 + 0.55 + (fl.g - 0.5) * 0.8, 0.12, 1.0);
    float streak = exp(-x * x / (w * w)) * faces * (1.0 - smoothstep(0.85, 1.0, k));
    c += vec3(1.0, 0.68, 0.34) * streak * water * uNoz.w * 1.5;
  }

  // The mist the coast comes in under, on its front.
  float m = uMist * exp(-pow((sp.y - uReveal.x) / (uReveal.y * 1.6), 2.0));
  vec4 acc = vec4(c * a, a);
  vec4 mist = vec4(vec3(0.62, 0.6, 0.68) * m * 0.55, m * 0.55);
  gl_FragColor = mist + acc * (1.0 - mist.a);
}`;

const PART_VERT = `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const PART_FRAG = `
precision highp float;
${COMMON}
uniform sampler2D uMap;
uniform vec4 uRect;   // the part in pad.webp's uv: x, y (from the bottom), w, h
uniform float uA;
uniform vec3 uNozW;
uniform vec2 uIgn;    // the core, its reach (world)
uniform vec4 uShadow; // the rocket's foot on the deck: x (world), its half-width, strength
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec4 t = texture2D(uMap, uRect.xy + vUv * uRect.zw);
  vec3 c = t.rgb / max(t.a, 1e-3);
  // Lit from below by the core: the towers' and the deck's faces near it, softly with distance.
  float near = exp(-length(vWorld - uNozW) / uIgn.y);
  float below = clamp((uNozW.y + uIgn.y * 0.6 - vWorld.y) / (uIgn.y * 1.2), 0.0, 1.0);
  c += c * vec3(1.0, 0.62, 0.32) * uIgn.x * near * (0.6 + 1.4 * below) * 1.8;
  // The rocket's shadow on the deck, from the lamps above, while it stands there.
  float sx = (vWorld.x - uShadow.x) / max(uShadow.y, 1e-3);
  c *= 1.0 - uShadow.z * exp(-sx * sx) * smoothstep(0.25, 0.75, vUv.y);
  float a = t.a * uA * revealed(screenPx().y);
  gl_FragColor = vec4(c * a, a);
}`;

const ROCKET_VERT = `
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vLocal = position;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const ROCKET_FRAG = `
precision highp float;
${COMMON}
uniform sampler2D uMap;
uniform float uA;
uniform vec3 uNozW;
uniform vec2 uIgn; // the core, its reach (world)
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  // The sprite as seen from the front: each point of the body takes the painted column it covers.
  vec2 uv = vec2((${AXIS.toFixed(1)} + vLocal.x) / ${RW.toFixed(1)}, vLocal.y / ${RH.toFixed(1)});
  vec4 t = texture2D(uMap, uv);
  // In the coast's mask, as the pad: it comes where the plateau's painted base goes.
  float a = smoothstep(0.08, 0.5, t.a) * uA * revealed(screenPx().y);
  if (a < 0.002) discard;
  vec3 albedo = t.rgb / max(t.a, 1e-3);
  vec3 n = normalize(vNormal);
  // The base's floodlights from the front and the left, the night's blue on the far side.
  vec3 key = normalize(vec3(-0.45, 0.35, 0.82));
  float diff = max(dot(n, key), 0.0);
  vec3 c = albedo * (vec3(0.42, 0.45, 0.55) + vec3(0.62, 0.6, 0.56) * diff);
  // The core under it lights the body from below, along its radial normals.
  vec3 l = uNozW - vWorld;
  float dist = length(l);
  float core = max(dot(n, l / max(dist, 1e-3)) * 0.8 + 0.2, 0.0) * exp(-dist / uIgn.y);
  c += albedo * vec3(1.0, 0.6, 0.3) * uIgn.x * core * 2.4;
  gl_FragColor = vec4(c * a, a);
}`;

/** The jet under the engines, from the light atlas (its cell, the motor at the top). */
const JET_FRAG = `
precision highp float;
${COMMON}
uniform sampler2D uLight;
uniform vec4 uJet; // the nozzle on the screen (px), the jet's length (px), the core
uniform float uDeck; // the deck's top on the screen (px): the flame stops on it
void main() {
  vec2 sp = screenPx();
  vec2 uv = vec2((sp.x - uJet.x) / (uJet.z * 0.5) + 0.5, (sp.y - uJet.y) / max(uJet.z, 1.0));
  float inside = step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0);
  vec2 px = clamp(vec2(256.0, 0.0) + uv * vec2(256.0, 512.0), vec2(264.0, 8.0), vec2(504.0, 504.0));
  // Read at a coarser mip: the cell is banded in the file, and the flame must not be.
  vec3 c = textureLod(uLight, vec2(px.x / 512.0, 1.0 - px.y / 1024.0), 2.5).rgb * inside * uJet.w;
  c += (h1(sp) - 0.5) / 128.0 * step(0.004, max(c.r, max(c.g, c.b)));
  // It hits the deck: nothing of it through the pad, the island or the water (the reflection
  // is the water's own, in GROUND).
  c *= 1.0 - smoothstep(uDeck - 3.0, uDeck + 3.0, sp.y);
  c = max(c, 0.0);
  gl_FragColor = vec4(c, 0.0);
}`;

/** The core's glow: a continuous falloff (no rings), dithered so it never bands. */
const GLOW_FRAG = `
precision highp float;
${COMMON}
uniform vec4 uGlow; // the nozzle on the screen (px), its size (px), the core
void main() {
  vec2 sp = screenPx();
  float r = length((sp - uGlow.xy) * vec2(1.0, 1.25)) / uGlow.z;
  float g = 0.6 * exp(-r * r * 5.0) + 0.28 * exp(-r * 1.8);
  vec3 c = vec3(1.0, 0.64, 0.32) * g * uGlow.w;
  c += (h1(sp) - 0.5) / 128.0 * step(0.002, g * uGlow.w);
  gl_FragColor = vec4(max(c, 0.0), 0.0);
}`;

/** The steam: up to three volumes, integrated front to back at half resolution. */
const STEAM = (steps: number): string => `
precision highp float;
precision highp sampler3D;
uniform sampler3D uVol;
uniform vec2 uRes;      // this target's size (px)
uniform vec4 uCam;      // focal, principal point (px, at this target's size), camera x (world)
uniform vec3 uC[3];
uniform vec3 uR[3];
uniform vec3 uE;        // each volume's opacity, 0 to 1
uniform vec3 uNozW;
uniform vec4 uLit;      // the core, its reach (world), the ground's height, the noise's scale
uniform float uClock;

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

float density(vec3 P, vec3 C, vec3 R, float e) {
  vec3 q = (P - C) / R;
  float body = 1.0 - length(q);
  if (body <= -0.3) return 0.0;
  // Flat on the ground.
  float ground = smoothstep(uLit.z, uLit.z + R.y * 0.12, P.y);
  vec3 n = P / uLit.w;
  // Advected: out sideways along the ground, up at the edges, rolling slowly.
  float low = 1.0 - clamp(q.y * 0.5 + 0.5, 0.0, 1.0);
  n.x -= sign(q.x) * uClock * 0.16 * (0.4 + 0.6 * low);
  n.y -= uClock * 0.2 * (0.25 + abs(q.x));
  n.z += uClock * 0.05;
  // G and B move the sample by up to 0.08 of the volume; R is the density.
  vec2 w = texture(uVol, n * 0.5).gb - 0.5;
  n.xy += w * 0.16;
  // Two octaves of the volume erode the ellipsoid's edge into billows.
  float r = texture(uVol, n).r * 0.65 + texture(uVol, n * 2.31 + 0.37).r * 0.35;
  return clamp(body * 2.2 + (r - 0.52) * 1.9, 0.0, 1.0) * ground * e;
}

void main() {
  vec2 sp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float f = uCam.x;
  vec3 o = vec3(uCam.w, 0.0, 0.0);
  vec3 d = normalize(vec3((sp.x - uCam.y) / f, -(sp.y - uCam.z) / f, -1.0));
  vec3 col = vec3(0.0);
  float T = 1.0;
  float jitter = ign(gl_FragCoord.xy);
  for (int i = 0; i < 3; i++) {
    float e = i == 0 ? uE.x : i == 1 ? uE.y : uE.z;
    if (e <= 0.001) continue;
    vec3 C = uC[i];
    vec3 R = uR[i];
    vec3 oc = (o - C) / R;
    vec3 dd = d / R;
    float A = dot(dd, dd);
    float B = dot(oc, dd);
    float Cc = dot(oc, oc) - 1.0;
    float disc = B * B - A * Cc;
    if (disc <= 0.0) continue;
    float s = sqrt(disc);
    float t0 = max((-B - s) / A, 0.0);
    float t1 = (-B + s) / A;
    if (t1 <= t0) continue;
    float dt = (t1 - t0) / ${steps.toFixed(1)};
    float sigma = 2.4 / R.z;
    for (int k = 0; k < ${steps}; k++) {
      float t = t0 + (float(k) + jitter) * dt;
      vec3 P = o + d * t;
      float de = density(P, C, R, e);
      if (de <= 0.001) continue;
      // Toward the core: one sample for the light it lets through.
      vec3 L = uNozW - P;
      float dl = length(L);
      float dl2 = density(P + L / max(dl, 1e-3) * R.y * 0.4, C, R, e);
      float through = exp(-dl2 * 1.8);
      vec3 q = (P - C) / R;
      float up = clamp(q.y * 0.5 + 0.5, 0.0, 1.0);
      // The night's blue in the shade, lighter at the top; the core's amber from inside.
      vec3 lit = mix(vec3(0.1, 0.13, 0.22), vec3(0.5, 0.53, 0.62), up) * (0.55 + 0.45 * through);
      lit += vec3(1.0, 0.6, 0.28) * uLit.x * exp(-dl / uLit.y) * through * (2.6 - up * 1.2);
      float a = 1.0 - exp(-sigma * de * dt);
      col += T * a * lit;
      T *= 1.0 - a;
      if (T < 0.02) break;
    }
  }
  gl_FragColor = vec4(col, 1.0 - T);
}`;

const COPY_FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;
void main() { gl_FragColor = texture2D(uTex, gl_FragCoord.xy / uRes); }`;

/** A profile (rows from the top, half-widths in px) as a lathe in the sprite's px, y up. */
function lathe(profile: readonly (readonly [number, number])[], x: number): THREE.LatheGeometry {
  const pts = [...profile].reverse().map(([row, r]) => new THREE.Vector2(r, RH - row));
  const g = new THREE.LatheGeometry(pts, 28);
  g.translate(x, 0, 0);
  return g;
}

const premultiplied = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;
const additive = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
} as const;

export interface CoastTextures {
  coast: THREE.Texture;
  pad: THREE.Texture;
  rocket: THREE.Texture;
  /** The ignition's: the light atlas (the jet) and the steam's noise volume. */
  light?: THREE.Texture;
  vapor?: THREE.Data3DTexture;
}

export interface Coast3D {
  /** Every material and target (to warm up before a step draws). */
  scenes(): [THREE.Scene, THREE.Camera][];
  setTextures(t: CoastTextures): void;
  setSize(w: number, h: number, phone: boolean): void;
  /**
   * Draw the coast and the launch at `f` into `target`, over what it holds (the plateau's sky):
   * everything up to the front pass. `flow` is the sea's flow map (the plateau's).
   */
  draw(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget,
    f: LaunchFrame,
    sh: Shot,
    flow: THREE.Texture,
  ): void;
  dispose(): void;
}

export function createCoast3D(): Coast3D {
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = true;
  const res = new THREE.Vector2(1, 1);
  const reveal = new THREE.Vector2();
  const half = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  let phone = false;

  const quad = (
    frag: string,
    uniforms: Record<string, THREE.IUniform>,
    blend: object,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: QUAD_VERT,
        fragmentShader: frag,
        uniforms,
        ...blend,
      }),
    );
    m.frustumCulled = false;
    return m;
  };
  const shared = { uRes: { value: res }, uReveal: { value: reveal } };
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // The ground and the backdrop.
  const ridgeMax = 13;
  const ridge = Array.from({ length: ridgeMax }, () => new THREE.Vector2());
  const gU = {
    ...shared,
    uCoast: { value: new THREE.Texture() },
    uFlow: { value: new THREE.Texture() },
    uCoastSize: { value: new THREE.Vector2(1, 1) },
    uCam: { value: new THREE.Vector4() },
    uProj: { value: new THREE.Vector4() },
    uRidge: { value: ridge },
    uMist: { value: 0 },
    uClock: { value: 0 },
    uNoz: { value: new THREE.Vector4() },
    uNozW: { value: new THREE.Vector3() },
    uLight: { value: new THREE.Vector3(1, 0, 0) },
    uWp: { value: 1 },
  };
  const groundScene = new THREE.Scene();
  groundScene.add(quad(GROUND(ridgeMax), gU, premultiplied));

  // The pad's parts and the rocket, in the camera's world.
  const nozW = new THREE.Vector3();
  const ign = new THREE.Vector2(0, 1);
  const shadow = new THREE.Vector4();
  const padScene = new THREE.Scene();
  const padMap = { value: new THREE.Texture() };
  const padA = { value: 0 };
  const parts = PAD_PARTS.map((r) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: PART_VERT,
      fragmentShader: PART_FRAG,
      uniforms: {
        ...shared,
        uMap: padMap,
        uRect: {
          value: new THREE.Vector4(r[0] / 768, 1 - (r[1] + r[3]) / 512, r[2] / 768, r[3] / 512),
        },
        uA: padA,
        uNozW: { value: nozW },
        uIgn: { value: ign },
        uShadow: { value: shadow },
      },
      ...premultiplied,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, -0.5, 0), mat);
    m.frustumCulled = false;
    padScene.add(m);
    return { rect: r, mesh: m };
  });

  const rocketScene = new THREE.Scene();
  const rocketU = {
    ...shared,
    uMap: { value: new THREE.Texture() },
    uA: { value: 0 },
    uNozW: { value: nozW },
    uIgn: { value: ign },
  };
  const rocketMat = new THREE.ShaderMaterial({
    vertexShader: ROCKET_VERT,
    fragmentShader: ROCKET_FRAG,
    uniforms: rocketU,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const rocket = new THREE.Group();
  for (const g of [lathe(CORE, 0), lathe(BOOSTER, -BOOSTER_X), lathe(BOOSTER, BOOSTER_X)]) {
    const m = new THREE.Mesh(g, rocketMat);
    m.frustumCulled = false;
    rocket.add(m);
  }
  rocketScene.add(rocket);

  const jetU = {
    ...shared,
    uLight: { value: new THREE.Texture() },
    uJet: { value: new THREE.Vector4() },
    uDeck: { value: 0 },
  };
  const jetScene = new THREE.Scene();
  jetScene.add(quad(JET_FRAG, jetU, additive));
  const glowU = { ...shared, uGlow: { value: new THREE.Vector4() } };
  const glowScene = new THREE.Scene();
  glowScene.add(quad(GLOW_FRAG, glowU, additive));

  // The steam: back (two volumes) and front (one), each into the half-size target, then over.
  const halfRes = new THREE.Vector2(1, 1);
  const vols = [0, 1, 2].map(() => ({ c: new THREE.Vector3(), r: new THREE.Vector3(1, 1, 1) }));
  const steamU = {
    uVol: { value: new THREE.Data3DTexture() },
    uRes: { value: halfRes },
    uCam: { value: new THREE.Vector4() },
    uC: { value: vols.map((v) => v.c) },
    uR: { value: vols.map((v) => v.r) },
    uE: { value: new THREE.Vector3() },
    uNozW: { value: nozW },
    uLit: { value: new THREE.Vector4() },
    uClock: { value: 0 },
  };
  const steamOpts = { depthTest: false, depthWrite: false, blending: THREE.NoBlending } as const;
  let steamScene = new THREE.Scene();
  let steamMat: THREE.ShaderMaterial | null = null;
  /** The march: 12 samples a ray, 8 on a phone. */
  const buildSteam = (): void => {
    steamMat?.dispose();
    const m = quad(STEAM(phone ? 8 : 12), steamU, steamOpts);
    steamMat = m.material as THREE.ShaderMaterial;
    steamScene = new THREE.Scene();
    steamScene.add(m);
  };
  buildSteam();
  const copyU = { uTex: { value: half.texture }, uRes: { value: res } };
  const copyScene = new THREE.Scene();
  copyScene.add(quad(COPY_FRAG, copyU, premultiplied));

  /** Back-project a screen point (px) at depth `z` from the projector (the camera at x 0). */
  let focal = 1;
  let cx = 0;
  let cy = 0;
  const back = (x: number, y: number, z: number, out = new THREE.Vector3()): THREE.Vector3 =>
    out.set(((x - cx) * z) / focal, (-(y - cy) * z) / focal, -z);

  return {
    scenes() {
      return [
        [groundScene, flat],
        [padScene, camera],
        [rocketScene, camera],
        [jetScene, flat],
        [glowScene, flat],
        [steamScene, flat],
        [copyScene, flat],
      ];
    },
    setTextures(t) {
      gU.uCoast.value = t.coast;
      padMap.value = t.pad;
      rocketU.uMap.value = t.rocket;
      if (t.light) jetU.uLight.value = t.light;
      if (t.vapor) steamU.uVol.value = t.vapor;
    },
    setSize(w, h, isPhone) {
      res.set(w, h);
      halfRes.set(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
      half.setSize(halfRes.x, halfRes.y);
      if (isPhone !== phone) {
        phone = isPhone;
        buildSteam();
      }
    },
    draw(renderer, target, f, sh, flow) {
      const w = res.x;
      const h = res.y;
      // The lens: the traveller's angle of view, its centre on the coast's horizon, so the
      // horizon stays where it is as the camera moves.
      focal = h / 2 / Math.tan(FOV / 2);
      cx = w / 2;
      cy = f.horizon;
      const padFootY = f.coast.y + sh.pad.y * f.coast.s;
      const padFootX = f.coast.x + sh.pad.x * f.coast.s;
      // The camera's height: the base's foot on the ground at depth ZP.
      const hc = (ZP * Math.max(4, padFootY - cy)) / focal;
      // Sideways from C to D, until the base has moved 1% of the screen (the near beach about 4%).
      const camX = -f.dolly * ((0.01 * w * ZP) / focal);
      const near = 0.5;
      camera.position.set(camX, 0, 0);
      camera.projectionMatrix.makePerspective(
        (-cx / focal) * near,
        ((w - cx) / focal) * near,
        (cy / focal) * near,
        (-(h - cy) / focal) * near,
        near,
        ZB * 4,
      );
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
      reveal.set(f.front, h * 0.05);

      // The engines: where the nozzle is, in the world and on the screen.
      const padW = (sh.padImg.w * f.pad.s * ZP) / focal;
      back(f.rocket.x, f.rocket.engine, ZP, nozW);
      const nozScreenX = f.rocket.x + (focal * -camX) / ZP;
      const core = f.ignite;
      ign.set(core, padW * 0.55);

      gU.uFlow.value = flow;
      gU.uCoastSize.value.set(sh.coast.w, sh.coast.h);
      gU.uCam.value.set(focal, cx, cy, camX);
      gU.uProj.value.set(f.coast.x, f.coast.y, f.coast.s, hc);
      sh.ridge.forEach((p, i) => ridge[i]?.set(p[0], p[1]));
      const last = sh.ridge[sh.ridge.length - 1] ?? [0, 0];
      for (let i = sh.ridge.length; i < ridgeMax; i++) ridge[i]?.set(last[0], last[1]);
      gU.uMist.value = f.mist;
      gU.uClock.value = f.clock;
      gU.uNoz.value.set(nozScreenX, f.rocket.engine, core, f.reflect);
      gU.uLight.value.set(padW * 0.6, f.reflection.top, f.reflection.bottom);
      gU.uWp.value = padW;

      renderer.setRenderTarget(target);
      renderer.autoClear = false;
      renderer.render(groundScene, flat);

      // The steam behind the towers.
      const clock = f.clock;
      const grow = (start: number): number => {
        const t = Math.max(0, clock - start);
        return 1 - Math.exp(-t / 0.9);
      };
      const env = (start: number): number =>
        Math.min(1, Math.max(0, (clock - start) / 0.35)) * f.steam;
      const foot = back(padFootX, padFootY, ZP);
      const steamOn = f.steam > 0.001 && steamU.uVol.value.version > 0;
      const W = padW;
      const [v0, v1, v2] = vols as [(typeof vols)[0], (typeof vols)[0], (typeof vols)[0]];
      const drawSteam = (which: 'back' | 'front'): void => {
        if (!steamOn) return;
        steamU.uCam.value.set(focal / 2, cx / 2, cy / 2, camX);
        if (which === 'back') {
          const gl = grow(0.3);
          v0.c.set(
            foot.x - W * (0.22 + 0.26 * gl),
            foot.y + W * (0.04 + 0.12 * gl),
            foot.z - W * 0.12,
          );
          v0.r.set(W * (0.16 + 0.42 * gl), W * (0.1 + 0.24 * gl), W * (0.12 + 0.2 * gl));
          v1.c.set(
            foot.x + W * (0.2 + 0.24 * gl),
            foot.y + W * (0.04 + 0.1 * gl),
            foot.z - W * 0.14,
          );
          v1.r.set(W * (0.15 + 0.38 * gl), W * (0.09 + 0.2 * gl), W * (0.12 + 0.18 * gl));
          steamU.uE.value.set(env(0.3), env(0.3), 0);
        } else {
          // The low one in front, a quarter of a second after the two behind.
          const gf = grow(0.55);
          v2.c.set(foot.x + W * 0.12 * gf, foot.y + W * 0.02, foot.z + W * 0.1);
          v2.r.set(W * (0.2 + 0.6 * gf), W * (0.06 + 0.12 * gf), W * (0.1 + 0.14 * gf));
          steamU.uE.value.set(0, 0, env(0.55));
        }
        steamU.uLit.value.set(core, padW * 0.5, foot.y, W * 0.16);
        steamU.uClock.value = clock;
        renderer.setRenderTarget(half);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(steamScene, flat);
        renderer.setRenderTarget(target);
        renderer.render(copyScene, flat);
      };
      drawSteam('back');

      // The pad: its parts at the base's depth, placed where launch.ts draws it at C.
      for (const p of parts) {
        const [rx, ry, rw, rh] = p.rect;
        const x0 = f.pad.x + rx * f.pad.s;
        const y0 = f.pad.y + ry * f.pad.s;
        const tl = back(x0, y0, ZP);
        const br = back(x0 + rw * f.pad.s, y0 + rh * f.pad.s, ZP);
        p.mesh.position.copy(tl);
        p.mesh.scale.set(br.x - tl.x, tl.y - br.y, 1);
      }
      padA.value = f.pad.a;
      const rocketWorld = (f.rocket.h / RH) * (ZP / focal);
      shadow.set(nozW.x, padW * 0.06, 0.45 * (1 - Math.min(1, f.lift * 4)) * f.rocket.a, 0);
      renderer.render(padScene, camera);

      // The jet, then the rocket over it, its foot at the engine.
      if (core > 0.001) {
        const jh = f.rocket.h * (0.55 + 1.1 * f.lift) * core;
        jetU.uJet.value.set(nozScreenX, f.rocket.engine, jh, core * f.rocket.a);
        // The deck under the engines in pad.webp (row 478 of 512): the flame stops there.
        jetU.uDeck.value = f.pad.y + 478 * f.pad.s;
        renderer.render(jetScene, flat);
      }
      if (f.rocket.a > 0.001 && f.rocket.h > 0.5) {
        rocket.position.copy(nozW);
        rocket.scale.setScalar(rocketWorld);
        rocketU.uA.value = f.rocket.a;
        renderer.clearDepth();
        renderer.render(rocketScene, camera);
      }

      // The low steam in front, then the core's glow.
      drawSteam('front');
      if (core > 0.001) {
        glowU.uGlow.value.set(
          nozScreenX,
          f.rocket.engine,
          f.pad.s * sh.padImg.h * 0.9,
          core * f.rocket.a,
        );
        renderer.render(glowScene, flat);
      }
      renderer.autoClear = true;
    },
    dispose() {
      half.dispose();
      for (const [s] of this.scenes())
        s.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          (m.material as THREE.Material | undefined)?.dispose();
        });
    },
  };
}

/**
 * The steam's noise volume (vapor-32.webp, Astra's): 32 slices of 32 by 32 in a 256 by 128 image,
 * slice z at column z % 8 and row floor(z / 8), from the top left. Decoded as it is stored (no
 * colour conversion, no flip), linear and repeating.
 */
export async function loadVolume(url: string): Promise<THREE.Data3DTexture> {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    imageOrientation: 'none',
  });
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2d context');
  ctx.drawImage(bmp, 0, 0);
  const width = bmp.width;
  const src = ctx.getImageData(0, 0, width, bmp.height).data;
  bmp.close();
  const N = 32;
  const data = new Uint8Array(N * N * N * 4);
  for (let z = 0; z < N; z++) {
    const ox = (z % 8) * N;
    const oy = Math.floor(z / 8) * N;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const s = ((oy + y) * width + ox + x) * 4;
        const d = ((z * N + y) * N + x) * 4;
        data[d] = src[s] ?? 0;
        data[d + 1] = src[s + 1] ?? 0;
        data[d + 2] = src[s + 2] ?? 0;
        data[d + 3] = 255;
      }
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
