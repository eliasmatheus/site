/**
 * The cloud he gets lost in: a stack of thin noise layers (a cheap volume that still has depth
 * when you fly through it), lit from inside by his lamp, and a few soft puffs drifting past him
 * so the dark has something to move against. Seen from above, the same layers are a sea of cloud.
 *
 * Owner: Opus (round 2, carried over). Its colours are Astra's to tune.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { bridgeSunAt } from '../image/sky';
import { createCumulus } from './cumulus';
import { bakeCloudSea, createCloudBackdrop } from './cloudsea';
import { createFrameArcs } from './frame-arcs';

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
uniform float uTime, uSeed, uOpacity, uCover, uFogDensity;
uniform vec3 uLampPos, uLampColor, uBase, uTop, uFogColor, uHole;
uniform float uLamp, uTopLight;
varying vec3 vWorld;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.07 + 13.1; a *= 0.5; } return s; }
void main() {
  vec2 p = vWorld.xz * 0.018 + vec2(uSeed * 7.3, uSeed * 3.1) + vec2(uTime * 0.004, uTime * 0.002);
  float d = fbm(p) + 0.35 * fbm(p * 3.3 - uTime * 0.01);
  float a = smoothstep(uCover, uCover + 0.45, d);
  // Fade out where the camera is about to cross the layer, so it never cuts the screen.
  float cam = abs(cameraPosition.y - vWorld.y);
  a *= smoothstep(1.0, 6.0, cam);
  // And far away, so the layers never show an edge.
  a *= 1.0 - smoothstep(140.0, 380.0, length(vWorld.xz - cameraPosition.xz));
  // An opening over the bridge on the way down (xy: its centre on the sea, z: its radius).
  if (uHole.z > 0.0) a *= smoothstep(uHole.z * 0.45, uHole.z, length(vWorld.xz - uHole.xy) * (0.8 + 0.4 * d));
  a *= uOpacity;
  float dist = distance(vWorld, uLampPos);
  float lit = uLamp * 0.45 / (1.0 + dist * dist * 0.08);
  vec3 col = uBase + uLampColor * lit * (0.6 + 0.4 * d);
  col += uTop * uTopLight * smoothstep(0.4, 1.1, d);
  float fd = length(cameraPosition - vWorld);
  col = mix(col, uFogColor, 1.0 - exp(-(uFogDensity * fd * 0.6) * (uFogDensity * fd * 0.6)));
  gl_FragColor = vec4(col * a, a);
  #include <colorspace_fragment>
}`;

const PUFF_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aSeed;
uniform float uPx, uTime;
uniform vec3 uLampPos;
varying float vLit;
varying float vSeed;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.07 + aSeed * 30.0) * 2.0;
  p.y += sin(uTime * 0.05 + aSeed * 17.0) * 1.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = distance((modelMatrix * vec4(p, 1.0)).xyz, uLampPos);
  vLit = 1.0 / (1.0 + dist * dist * 0.05);
  vSeed = aSeed;
  gl_PointSize = uPx * aSize * 500.0 / max(1.0, -mv.z);
}`;

const PUFF_FRAGMENT = /* glsl */ `
uniform vec3 uLampColor, uBase;
uniform float uLamp, uOpacity;
varying float vLit;
varying float vSeed;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a = exp(-dot(q, q) * 9.0) * smoothstep(0.5, 0.3, length(q)) * uOpacity * 0.32;
  vec3 col = uBase + uLampColor * uLamp * vLit * 0.9;
  gl_FragColor = vec4(col * a, a);
}`;

interface LayerUniforms {
  [name: string]: THREE.IUniform;
  uTime: { value: number };
  uSeed: { value: number };
  uOpacity: { value: number };
  uCover: { value: number };
  uFogDensity: { value: number };
  uLampPos: { value: THREE.Vector3 };
  uLampColor: { value: THREE.Color };
  uBase: { value: THREE.Color };
  uTop: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uHole: { value: THREE.Vector3 };
  uLamp: { value: number };
  uTopLight: { value: number };
}

export interface Clouds {
  group: THREE.Group;
  update(o: {
    time: number;
    camera: THREE.Camera;
    opacity: number;
    lampPos: THREE.Vector3;
    lampColor: THREE.Color;
    lamp: number;
    fogDensity: number;
    fogColor: THREE.Color;
    /** Light from above on the cloud tops, 0 to 1. */
    topLight: number;
    /** The opening over the bridge (x, z, radius; radius 0 is none) and the dusk's colours, 0 to 1. */
    hole?: THREE.Vector3;
    dusk?: number;
  }): void;
}

const BASE_NIGHT = new THREE.Color(0.052, 0.071, 0.12);
const TOP_NIGHT = new THREE.Color(0.46, 0.23, 0.37);
/** The dusk of the first job: grey blue undersides, silver tops warmed by a low sun. */
const BASE_DUSK = new THREE.Color(0.1, 0.12, 0.16);
const TOP_DUSK = new THREE.Color(0.42, 0.44, 0.5);
const baseNow = new THREE.Color();
const topNow = new THREE.Color();

export function createClouds(pixelRatio: number, mobile: boolean): Clouds {
  const group = new THREE.Group();
  const layers: { mesh: THREE.Mesh; u: LayerUniforms }[] = [];
  const count = mobile ? 9 : 14;
  const plane = new THREE.PlaneGeometry(900, 900, 1, 1).rotateX(-Math.PI / 2);
  for (let i = 0; i < count; i++) {
    const y = 36 + (36 * i) / (count - 1);
    const u = {
      uTime: { value: 0 },
      uSeed: { value: i * 1.37 },
      uOpacity: { value: 0 },
      uCover: { value: 0.34 + 0.06 * Math.sin(i * 1.7) },
      uFogDensity: { value: 0 },
      uLampPos: { value: new THREE.Vector3() },
      uLampColor: { value: new THREE.Color() },
      uBase: { value: new THREE.Color(0.052, 0.071, 0.12) },
      uTop: { value: new THREE.Color(0.46, 0.23, 0.37) },
      uFogColor: { value: new THREE.Color() },
      uHole: { value: new THREE.Vector3() },
      uLamp: { value: 1 },
      uTopLight: { value: 0 },
    };
    const mesh = new THREE.Mesh(
      plane,
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    mesh.position.y = y;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    layers.push({ mesh, u });
  }

  // Puffs inside the cloud, around his way up.
  const n = mobile ? 90 : 160;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const seed = new Float32Array(n);
  let r = 11;
  const rand = (): number => {
    r = (r * 16807) % 2147483647;
    return r / 2147483647;
  };
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rand() - 0.5) * 60;
    pos[i * 3 + 1] = 34 + rand() * 40;
    pos[i * 3 + 2] = -150 + (rand() - 0.3) * 60;
    size[i] = 4 + rand() * 9;
    seed[i] = rand();
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const pu = {
    uPx: { value: pixelRatio },
    uTime: { value: 0 },
    uLampPos: { value: new THREE.Vector3() },
    uLampColor: { value: new THREE.Color() },
    uBase: { value: new THREE.Color(0.074, 0.09, 0.127) },
    uLamp: { value: 1 },
    uOpacity: { value: 0 },
  };
  const puffs = new THREE.Points(
    pg,
    new THREE.ShaderMaterial({
      vertexShader: PUFF_VERTEX,
      fragmentShader: PUFF_FRAGMENT,
      uniforms: pu,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  puffs.frustumCulled = false;
  puffs.renderOrder = 3;
  group.add(puffs);

  return {
    group,
    update(o) {
      group.visible = o.opacity > 0.002;
      if (!group.visible) return;
      const dusk = o.dusk ?? 0;
      baseNow.copy(BASE_NIGHT).lerp(BASE_DUSK, dusk);
      topNow.copy(TOP_NIGHT).lerp(TOP_DUSK, dusk);
      for (const { mesh, u } of layers) {
        if (o.hole) u.uHole.value.copy(o.hole);
        else u.uHole.value.z = 0;
        u.uBase.value.copy(baseNow);
        u.uTop.value.copy(topNow);
        mesh.position.x = o.camera.position.x;
        mesh.position.z = o.camera.position.z;
        u.uTime.value = o.time;
        u.uOpacity.value = o.opacity;
        u.uFogDensity.value = o.fogDensity;
        u.uFogColor.value.copy(o.fogColor);
        u.uLampPos.value.copy(o.lampPos);
        u.uLampColor.value.copy(o.lampColor);
        u.uLamp.value = o.lamp;
        u.uTopLight.value = o.topLight;
      }
      pu.uTime.value = o.time;
      pu.uLampPos.value.copy(o.lampPos);
      pu.uLampColor.value.copy(o.lampColor);
      pu.uLamp.value = o.lamp;
      // The puffs belong inside the cloud only.
      const inside =
        THREE.MathUtils.smoothstep(o.camera.position.y, 26, 38) *
        (1 - THREE.MathUtils.smoothstep(o.camera.position.y, 66, 76));
      pu.uOpacity.value = o.opacity * inside;
    },
  };
}

export const distance: StageModule = {
  id: 'distance',
  owner: 'opus',
  async create({ renderer, mobile }) {
    const clouds = createClouds(renderer.getPixelRatio(), mobile);
    // The climb's clouds by Cloud Lab (stages/cloudsea.ts), baked here at the gate; if the engine
    // cannot run, or takes too long, the ray marched cumulus below stands in.
    const sea = await Promise.race([
      bakeCloudSea(mobile),
      new Promise<null>((done) => setTimeout(() => done(null), 9000)),
    ]);
    const backdrop = sea ? createCloudBackdrop(sea) : null;
    // The climb's cumulus (stages/cumulus.ts): from just after the click, through the deck, to
    // well above it, until the boards of No net take the frame.
    const cumulus = createCumulus(renderer, mobile);
    const group = new THREE.Group();
    group.add(clouds.group, cumulus.object);
    if (backdrop) group.add(backdrop.object);
    const arcs = createFrameArcs();
    group.add(arcs.object);
    const kGate3 = knotIndex('gate3');
    const kBurst = knotIndex('burst');
    const kAbove = knotIndex('above');
    const kIn = knotIndex('click');
    const kRuns = knotIndex('runs');
    const kOut = knotIndex('gate3');
    const kGone = knotIndex('pages');
    const kTest = knotIndex('test');
    const kDescend = knotIndex('descend');
    const kArrive = knotIndex('rebuildIn');
    const hole = new THREE.Vector3(-6, -318, 0);
    const diveLane = new THREE.Vector2();
    const duskSun = new THREE.Vector3();
    const lane = new THREE.Vector2(0.6, -152);
    return {
      group,
      update(f) {
        const deck =
          THREE.MathUtils.smoothstep(f.k, kIn + 0.02, kRuns - 0.4) *
          (1 - THREE.MathUtils.smoothstep(f.k, kOut - 0.4, kGone - 0.6));
        arcs.update({
          body: f.body,
          camera: f.camera,
          opacity:
            THREE.MathUtils.smoothstep(f.k, kAbove - 0.4, kAbove) *
            (1 - THREE.MathUtils.smoothstep(f.k, kGate3, kGate3 + 0.5)),
          time: f.time,
        });
        backdrop?.update({
          camera: f.camera,
          opacity: deck,
          mix: THREE.MathUtils.smoothstep(f.k, kBurst - 0.3, kAbove),
          time: f.time,
        });
        // The dive to the first job goes down through the same cumulus, drawn over the frame.
        const dive =
          THREE.MathUtils.smoothstep(f.k, kTest + 0.15, kTest + 0.5) *
          (1 - THREE.MathUtils.smoothstep(f.k, kDescend + 0.35, kArrive));
        cumulus.update({
          renderer,
          camera: f.camera,
          opacity: dive > 0.003 ? dive * 0.75 : backdrop ? 0 : deck,
          time: f.time,
          // The clear lane follows him: no cloud is ever drawn over him.
          lane: dive > 0.003 ? diveLane.set(f.body.x, f.body.z) : lane,
          over: dive > 0.003,
          dusk: dive > 0.003 ? 1 : 0,
          duskSun: bridgeSunAt(f.k, duskSun),
          laneRadius: dive > 0.003 ? 20 : 5,
          sea: dive > 0.003 ? 0.25 : 1,
        });
        clouds.update({
          time: f.time,
          camera: f.camera,
          // Not at the bottom: the tide is at sea level, under an open sky that closes in.
          // Not on the dive to the bridge either: there the cumulus takes over (below).
          opacity:
            f.mood.clouds *
            (1 - f.half) *
            (1 - deck) *
            (1 - THREE.MathUtils.smoothstep(f.k, kTest + 0.1, kTest + 0.4)),
          lampPos: f.lampPos,
          lampColor: f.lampColor,
          lamp: f.lamp,
          fogDensity: f.fog,
          fogColor: f.fogColor,
          topLight: f.colour,
          // On the way down to the first job the deck opens over the bridge, and the clouds
          // take the dusk's colours.
          hole: hole.setZ(
            120 *
              THREE.MathUtils.smoothstep(f.k, kTest, kDescend) *
              (1 - THREE.MathUtils.smoothstep(f.k, kArrive, kArrive + 1)),
          ),
          dusk: THREE.MathUtils.smoothstep(f.k, kTest + 0.2, kDescend),
        });
      },
    };
  },
};
