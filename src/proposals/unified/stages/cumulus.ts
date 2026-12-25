/**
 * The clouds of the climb: a deck of cumulus he rises through just after the click, bright and lit
 * from the side by a low sun, and then sees from above. Ray marched through a slab of air, at a
 * fraction of the screen's resolution, into a target of its own, then laid over the sky before
 * anything else is drawn (so he and his light stay in front of it).
 *
 * The technique follows Cloud Lab by Lovis Odin (github.com/lovisdotio/cloud-lab, MIT): a density
 * built from a low-frequency shape eroded by finer cellular noise, a few samples towards the sun
 * for self-shadowing, a two-lobe phase for the silver rim and a powder term for the dark folds. No
 * code of it is copied: its engine owns a WebGL context of its own and a 3.5 MB volume, and costs
 * more than the phone has to spare (see the round's report), so this is the same idea, small.
 *
 * Owner: Opus. The light and the colours are the climb's; Astra may tune them in the uniforms below.
 */
import * as THREE from 'three';

/** Edge of the noise volume, in voxels. 48³, two channels: 221 kB, made once. */
const N = 48;

let volume: THREE.Data3DTexture | null = null;

/** Tileable cellular noise (1 at a feature point, 0 far from it), `cells` per edge. */
function worleyAt(x: number, y: number, z: number, cells: number, pts: Float32Array): number {
  const fx = x * cells;
  const fy = y * cells;
  const fz = z * cells;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const iz = Math.floor(fz);
  let best = 9;
  for (let dz = -1; dz <= 1; dz++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx;
        const cy = iy + dy;
        const cz = iz + dz;
        const w =
          (((cx % cells) + cells) % cells) +
          cells * ((((cy % cells) + cells) % cells) + cells * (((cz % cells) + cells) % cells));
        const px = cx + (pts[w * 3] ?? 0) - fx;
        const py = cy + (pts[w * 3 + 1] ?? 0) - fy;
        const pz = cz + (pts[w * 3 + 2] ?? 0) - fz;
        best = Math.min(best, px * px + py * py + pz * pz);
      }
  return Math.max(0, 1 - Math.sqrt(best));
}

/** Tileable value noise, `cells` per edge, smooth. */
function valueAt(x: number, y: number, z: number, cells: number, lattice: Float32Array): number {
  const fx = x * cells;
  const fy = y * cells;
  const fz = z * cells;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const iz = Math.floor(fz);
  const s = (t: number): number => t * t * (3 - 2 * t);
  const tx = s(fx - ix);
  const ty = s(fy - iy);
  const tz = s(fz - iz);
  const at = (a: number, b: number, c: number): number =>
    lattice[(a % cells) + cells * ((b % cells) + cells * (c % cells))] ?? 0;
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(
      l(at(ix, iy, iz), at(ix + 1, iy, iz), tx),
      l(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx),
      ty,
    ),
    l(
      l(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx),
      l(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx),
      ty,
    ),
    tz,
  );
}

/**
 * The volume: red is the billowing shape (smooth noise remapped by cellular noise, Perlin-Worley),
 * green the finer cellular detail that erodes its edges. Seeded, the same every visit.
 */
function* volumeSlices(): Generator<void, THREE.Data3DTexture> {
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const points = (cells: number): Float32Array =>
    Float32Array.from({ length: cells * cells * cells * 3 }, rnd);
  const lattice = (cells: number): Float32Array =>
    Float32Array.from({ length: cells * cells * cells }, rnd);
  const w4 = points(4);
  const w8 = points(8);
  const w16 = points(16);
  const v4 = lattice(4);
  const v8 = lattice(8);
  const data = new Uint8Array(N * N * N * 2);
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const v = y / N;
        const w = z / N;
        const smooth = 0.65 * valueAt(u, v, w, 4, v4) + 0.35 * valueAt(u, v, w, 8, v8);
        const cells = 0.62 * worleyAt(u, v, w, 4, w4) + 0.38 * worleyAt(u, v, w, 8, w8);
        // Remap the smooth field by the cells: rounded billows with soft valleys between.
        const shape = Math.min(
          1,
          Math.max(0, (smooth - (1 - cells)) / Math.max(0.05, cells) + 0.35),
        );
        const detail = 0.6 * worleyAt(u, v, w, 8, w8) + 0.4 * worleyAt(u, v, w, 16, w16);
        const i = (x + N * (y + N * z)) * 2;
        data[i] = Math.round(shape * 255);
        data[i + 1] = Math.round(detail * 255);
        // A pause point after every few slices (makeVolume runs them all at once).
        if (x === N - 1 && y === N - 1 && z % 6 === 5) yield;
      }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

function makeVolume(): THREE.Data3DTexture {
  const slices = volumeSlices();
  for (;;) {
    const step = slices.next();
    if (step.done) return step.value;
  }
}

/**
 * The volume made ahead, a few slices per task with `pause` between them, so building it at the
 * gate never holds the main thread for long (a tap there answers at once). Later calls to
 * cloudVolume() find it made.
 */
export async function prepareCloudVolume(pause: () => Promise<void>): Promise<void> {
  if (volume) return;
  const slices = volumeSlices();
  for (;;) {
    const step = slices.next();
    if (step.done) {
      volume ??= step.value;
      return;
    }
    await pause();
  }
}

const MARCH_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}`;

const MARCH_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform mat4 uInvViewProj;
uniform vec3 uCam, uSun, uSunColor, uSkyTop, uSkyLow, uHaze;
uniform vec2 uLane;
uniform float uBase, uTop, uTime, uCover, uDensity, uLaneRadius, uHazeRate, uSea, uDive;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// Density at a point of the slab, 0 to about 1.
float density(vec3 p, bool cheap) {
  float h = (p.y - uBase) / (uTop - uBase);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 q = p + vec3(uTime * 1.6, 0.0, uTime * 0.7);
  vec2 s = texture(uNoise, q / 260.0).rg;
  // Flat bases, round tops that rise higher where the cell is strong.
  float profile = smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.35 + 0.4 * s.g, h);
  // Towers stand around the lane he climbs, so he rises between clouds, not in clear air.
  float r = distance(p.xz, uLane);
  float towers = smoothstep(uLaneRadius * 2.4, uLaneRadius * 4.5, r) * (1.0 - smoothstep(45.0, 110.0, r));
  // Far off the deck closes into a sea of cloud: seen from above, no water between.
  float sea = smoothstep(50.0, 170.0, r) * uSea;
  float d = s.r * profile * (1.0 + 0.55 * towers + 0.5 * sea) - (1.0 - uCover - 0.18 * towers - 0.3 * sea);
  // A clear lane where he climbs.
  d *= smoothstep(uLaneRadius, uLaneRadius * 2.6, r);
  if (d <= 0.0) return 0.0;
  if (!cheap) {
    float e = texture(uNoise, q / 64.0 + vec3(0.0, uTime * 0.004, 0.0)).g;
    d -= (1.0 - e) * 0.34 * (1.0 - 0.5 * h);
  }
  return clamp(d * uDensity, 0.0, 1.0);
}

float hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5) * 0.0796;
}

void main() {
  // In the dive the bank parts around the sightline to the bridge. Skip clear rays entirely.
  float edge = uDive > 0.5 ? smoothstep(0.69, 1.16, length((vUv - 0.5) * vec2(1.95, 2.3))) : 1.0;
  if (edge < 0.001) {
    gl_FragColor = vec4(0.0);
    return;
  }
  vec4 near = uInvViewProj * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
  vec4 far = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(far.xyz / far.w - near.xyz / near.w);
  vec3 ro = uCam;
  // Where the ray is inside the slab.
  float t0 = 0.0;
  float t1 = 900.0;
  if (abs(rd.y) > 1e-4) {
    float a = (uBase - ro.y) / rd.y;
    float b = (uTop - ro.y) / rd.y;
    t0 = max(0.0, min(a, b));
    t1 = min(t1, max(a, b));
  } else if (ro.y < uBase || ro.y > uTop) {
    t1 = -1.0;
  }
  if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }
  float span = min(t1 - t0, 520.0);
  float dt = span / float(STEPS);
  float t = t0 + dt * hash(gl_FragCoord.xy);
  float c = dot(rd, uSun);
  float phase = mix(hg(c, 0.62), hg(c, -0.18), 0.35) * 9.0;
  vec3 col = vec3(0.0);
  float T = 1.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * t;
    float d = density(p, false);
    if (d > 0.004) {
      // Self-shadow: two steps towards the sun.
      float od = density(p + uSun * 9.0, true) + density(p + uSun * 26.0, true) * 1.4;
      float sun = exp(-od * 2.6);
      float powder = 1.0 - exp(-d * 5.0);
      float h = clamp((p.y - uBase) / (uTop - uBase), 0.0, 1.0);
      vec3 ambient = mix(uSkyLow, uSkyTop, h);
      vec3 lit = uSunColor * sun * (0.35 + phase) * (0.45 + 0.55 * powder) + ambient * (0.55 + 0.45 * h);
      // Far cloud melts into the haze of the horizon.
      float haze = 1.0 - exp(-t * uHazeRate);
      lit = mix(lit, uHaze, haze);
      float a = 1.0 - exp(-d * dt * 0.14);
      col += T * a * lit;
      T *= 1.0 - a;
      if (T < 0.03) break;
    }
    t += dt;
  }
  gl_FragColor = vec4(col, 1.0 - T) * edge;
}`;

const LAY_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 1.0, 1.0);
}`;

const LAY_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  gl_FragColor = c * uOpacity;
}`;

export interface Cumulus {
  /** Laid over the sky; add it to the stage's group. */
  object: THREE.Object3D;
  /** Draws the clouds for this frame (into their own target) and sets how much they show. */
  update(o: {
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    opacity: number;
    time: number;
    lane: THREE.Vector2;
    /**
     * The dive to the bridge (terço do meio): drawn over the frame instead of behind it (all that
     * is below the deck is behind the cloud, and he stays in the clear lane), in the dusk's light,
     * with a wider lane and less of the closed sea far off. Defaults: the climb.
     */
    over?: boolean;
    dusk?: number;
    /**
     * Where the dusk sun is (image/sky.ts, bridgeSunAt): the cumulus is lit from a little above
     * it, so the tops catch it.
     */
    duskSun?: THREE.Vector3;
    laneRadius?: number;
    sea?: number;
  }): void;
}

/** The cloud noise volume (made once, shared): the ad's doorway draws its daylight with it too. */
export function cloudVolume(): THREE.Data3DTexture {
  volume ??= makeVolume();
  return volume;
}

const SUN_DAY = new THREE.Color(2.6, 1.95, 1.3);
const TOP_DAY = new THREE.Color(0.62, 0.74, 0.92);
const LOW_DAY = new THREE.Color(0.3, 0.34, 0.42);
const HAZE_DAY = new THREE.Color(0.66, 0.68, 0.72);
/** The first job's dusk: a low orange sun, cold grey blue undersides. */
const SUN_DUSK = new THREE.Color(2.1, 0.9, 0.42);
const TOP_DUSK = new THREE.Color(0.36, 0.42, 0.52);
const LOW_DUSK = new THREE.Color(0.11, 0.13, 0.18);
const HAZE_DUSK = new THREE.Color(0.28, 0.31, 0.38);

/** The sun when no dusk sun is given, and how much higher than it the dusk light comes from. */
const DUSK_SUN = new THREE.Vector3(-0.22, 0.035, -1).normalize();
const DUSK_LIFT = 0.085;
/** The dive's march, a share of the screen's resolution (the climb's is `scale` below). */
const DIVE_SCALE = 0.22;

export function createCumulus(renderer: THREE.WebGLRenderer, mobile: boolean): Cumulus {
  volume ??= makeVolume();
  const steps = mobile ? 26 : 40;
  const scale = mobile ? 0.42 : 0.4;
  // One target per resolution, the climb's and the dive's (DIVE_SCALE), so going in and out of
  // the dive only swaps the texture laid over the frame and never reallocates one in flight.
  const makeTarget = (): THREE.WebGLRenderTarget => {
    const t = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    t.texture.minFilter = THREE.LinearFilter;
    t.texture.magFilter = THREE.LinearFilter;
    return t;
  };
  const climbTarget = makeTarget();
  const diveTarget = makeTarget();
  const sun = new THREE.Vector3(-0.62, 0.22, -0.75).normalize();
  const uniforms = {
    uNoise: { value: volume },
    uInvViewProj: { value: new THREE.Matrix4() },
    uCam: { value: new THREE.Vector3() },
    // A copy: the update lerps it towards the dusk sun and must not move `sun` itself.
    uSun: { value: sun.clone() },
    uSunColor: { value: new THREE.Color(2.6, 1.95, 1.3) },
    uSkyTop: { value: new THREE.Color(0.62, 0.74, 0.92) },
    uSkyLow: { value: new THREE.Color(0.3, 0.34, 0.42) },
    uHaze: { value: new THREE.Color(0.66, 0.68, 0.72) },
    uLane: { value: new THREE.Vector2(0.8, -145) },
    uBase: { value: 28 },
    uTop: { value: 78 },
    uTime: { value: 0 },
    uCover: { value: 0.58 },
    uDensity: { value: 1.6 },
    uLaneRadius: { value: 5 },
    uHazeRate: { value: 0.0028 },
    uSea: { value: 1 },
    uDive: { value: 0 },
  };
  const march = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      vertexShader: MARCH_VERTEX,
      fragmentShader: MARCH_FRAGMENT,
      uniforms,
      defines: { STEPS: steps },
      depthTest: false,
      depthWrite: false,
    }),
  );
  march.frustumCulled = false;
  const marchScene = new THREE.Scene();
  marchScene.add(march);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const layUniforms = { uMap: { value: climbTarget.texture }, uOpacity: { value: 0 } };
  const lay = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      vertexShader: LAY_VERTEX,
      fragmentShader: LAY_FRAGMENT,
      uniforms: layUniforms,
      // Premultiplied: what the march left in colour, over what the sky drew.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthTest: false,
      depthWrite: false,
      // In the opaque list on purpose, right after the sky (-2) and the stars (-1): he and
      // everything else are drawn over it.
      transparent: false,
    }),
  );
  lay.frustumCulled = false;
  lay.renderOrder = -0.5;
  // Its own scene is never part of the main one: compile its program here, at the gate.
  {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(climbTarget);
    renderer.compile(marchScene, flat);
    renderer.setRenderTarget(before);
  }
  const viewProj = new THREE.Matrix4();
  const lit = new THREE.Vector3();
  const size = new THREE.Vector2();
  const clear = new THREE.Color();

  return {
    object: lay,
    update({
      renderer,
      camera,
      opacity,
      time,
      lane,
      over,
      dusk = 0,
      duskSun = DUSK_SUN,
      laneRadius = 5,
      sea = 1,
    }) {
      lay.visible = opacity > 0.003;
      layUniforms.uOpacity.value = opacity;
      if (!lay.visible) return;
      lay.renderOrder = over ? 7 : -0.5;
      lay.material.transparent = !!over;
      uniforms.uLaneRadius.value = laneRadius;
      uniforms.uSea.value = sea;
      uniforms.uDive.value = over ? 1 : 0;
      uniforms.uSunColor.value.copy(SUN_DAY).lerp(SUN_DUSK, dusk);
      uniforms.uSkyTop.value.copy(TOP_DAY).lerp(TOP_DUSK, dusk);
      uniforms.uSkyLow.value.copy(LOW_DAY).lerp(LOW_DUSK, dusk);
      uniforms.uHaze.value.copy(HAZE_DAY).lerp(HAZE_DUSK, dusk);
      lit
        .copy(duskSun)
        .setY(duskSun.y + DUSK_LIFT)
        .normalize();
      uniforms.uSun.value.copy(sun).lerp(lit, dusk).normalize();
      renderer.getDrawingBufferSize(size);
      const drawn = over ? diveTarget : climbTarget;
      const resolution = over ? DIVE_SCALE : scale;
      const w = Math.max(32, Math.round(size.x * resolution));
      const h = Math.max(32, Math.round(size.y * resolution));
      // Only when the screen itself changes size.
      if (drawn.width !== w || drawn.height !== h) drawn.setSize(w, h);
      layUniforms.uMap.value = drawn.texture;
      viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.uInvViewProj.value.copy(viewProj).invert();
      uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld);
      uniforms.uTime.value = time;
      uniforms.uLane.value.copy(lane);
      const before = renderer.getRenderTarget();
      const auto = renderer.autoClear;
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha();
      renderer.setRenderTarget(drawn);
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = true;
      renderer.render(marchScene, flat);
      renderer.setRenderTarget(before);
      renderer.setClearColor(clear, alpha);
      renderer.autoClear = auto;
    },
  };
}
