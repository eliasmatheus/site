/**
 * The first frame as a 2.5D painting. One painted image, split into layers (sky and land,
 * the traveller, the foreground frame), each moving at its own depth; on top of it, what must be
 * true or alive: the real sky (Yale catalogue stars, meteors, satellites), the base's lights
 * blinking, mist drifting in the valley, the sea glinting, the leaves in the wind.
 *
 * Query, in development and the lab only: ?still (one frame, for screenshots), ?t=4 (time of
 * the still), ?par=0 (no parallax), ?silhouette (only the traveller, on a clear canvas, in the
 * painting's own frame: scripts/start-silhouette.mjs makes the waiting plate's traveller of it).
 */
import * as THREE from 'three';
import { createSky, equatorialToLocal, framedSky } from '../lab/earth/sky';
import { createSkyLife } from '../lab/earth/skylife';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HANDOFF_MS, walkPose } from './walk';
import { createLedge } from './ledge';
import { FRONT, HERO_EXT } from './front';
import { launchFrame, shotFor, type DriveAt, type LaunchFrame, type Screen } from './launch';
import { BOARD, EDGE, LIFT } from './stops';

/** The painting's size, in its own pixels. */
const IW = 1672;
const IH = 941;
/** Where the plateau's launch base stands in the painting (y, px): the seam is anchored on it. */
const BASE_Y = 640;

/** A point in the painting (its pixels): x, y, blink phase (or -1 for a steady lamp), size. */
type Light = [number, number, number, number];

interface Painting {
  dir: string;
  lights: Light[];
  /** Where the base is (x), kept in view on a phone. */
  baseX: number;
  /** The traveller's left edge (x), kept at the phone's left. */
  heroLeft: number;
  /** His centre (x) and the top of his head (y), for the 3D traveller. */
  heroX: number;
  heroTop: number;
  /** Separate sea layers (water without foam, foam, a flow map), aligned with the plate. */
  sea?: boolean;
}

const PAINTINGS: Record<string, Painting> = {
  // The first one-shot, with the painted traveller.
  '1': {
    dir: '/models/lab/painted',
    lights: [
      [945, 632, 0.0, 1],
      [1047, 592, 0.4, 1],
      [1082, 579, 0.9, 1],
      [1200, 580, 0.2, 1],
      [1220, 597, 0.7, 1],
      [1322, 636, 0.5, 1],
      [987, 687, -1, 0.6],
      [1011, 687, -1, 0.6],
      [1280, 697, -1, 0.6],
    ],
    baseX: 1130,
    heroLeft: 330,
    heroX: 560,
    heroTop: 140,
  },
  // The clean plate (no interface), the Sun setting behind him; the traveller is 3D.
  '2': {
    dir: '/models/lab/painted2',
    lights: [
      [977, 630, 0.1, 1],
      [1027, 635, 0.6, 0.8],
      [1082, 579, 0.3, 1],
      [1111, 562, 0.8, 1],
      [1247, 566, 0.5, 1],
      [1269, 585, 0.0, 1],
      [1319, 642, 0.7, 1],
      [1354, 651, 0.25, 1],
      [1137, 632, -1, 0.6],
      [1375, 455, -1, 0.35],
      [1600, 481, -1, 0.35],
    ],
    baseX: 1170,
    heroLeft: 330,
    heroX: 540,
    heroTop: 185,
  },
  // The clean plate (nothing in front of the land), with the second one's tree and bush.
  '3': {
    dir: '/models/lab/painted3',
    lights: [
      [979, 630, 0.1, 1],
      [1081, 576, 0.3, 1],
      [1108, 562, 0.8, 1],
      [1249, 562, 0.5, 1],
      [1270, 581, 0.0, 1],
      [1356, 642, 0.7, 1],
      [1134, 640, 0.45, 0.7],
      [1212, 642, 0.9, 0.7],
      [1026, 646, -1, 0.6],
      [1321, 655, -1, 0.6],
      [946, 664, -1, 0.5],
      [1378, 460, -1, 0.35],
      [1590, 483, -1, 0.35],
      [1497, 440, -1, 0.3],
    ],
    baseX: 1170,
    heroLeft: 330,
    heroX: 640,
    heroTop: 185,
  },
  // The clean plate without the planet; the second painting's whole tree, bush and plants in
  // front (keyed by the difference between the two).
  '4': {
    dir: '/models/start/painting',
    sea: true,
    lights: [
      [979, 630, 0.1, 1],
      [1081, 576, 0.3, 1],
      [1108, 562, 0.8, 1],
      [1249, 562, 0.5, 1],
      [1270, 581, 0.0, 1],
      [1356, 642, 0.7, 1],
      [1134, 640, 0.45, 0.7],
      [1212, 642, 0.9, 0.7],
      [1026, 646, -1, 0.6],
      [1321, 655, -1, 0.6],
      [946, 664, -1, 0.5],
      [1378, 460, -1, 0.35],
      [1590, 483, -1, 0.35],
      [1497, 440, -1, 0.3],
    ],
    baseX: 1170,
    heroLeft: 330,
    heroX: 640,
    heroTop: 185,
  },
};

// The tuning knobs (?v, ?model, ?still, ?sun...) are for development and the lab only. On the
// live site a link cannot swap the painting or the model, or leave the screen half loaded.
const params = new URLSearchParams(
  import.meta.env.DEV || location.pathname.startsWith('/lab') ? location.search : '',
);
const num = (k: string, d: number): number => {
  const v = Number(params.get(k));
  return params.has(k) && Number.isFinite(v) ? v : d;
};
const P: Painting = PAINTINGS[params.get('v') ?? '4'] ?? (PAINTINGS['4'] as Painting);
/** The 3D traveller, unless asked for the painted one (or the painting has nothing else). */
/** Which rigged traveller: Mixamo motion on the suit, or the hand-posed ones. */
const MODEL = params.has('model') ? `lab/${params.get('model') ?? ''}` : 'start/traveller';
/** The Mixamo-rigged suit is modelled in metres; the hand-posed ones are not. */
const MIXAMO = !params.has('model') || MODEL.includes('mixamo');
/** Ground speed of the Stride clip, m/s (bind.py prints it). */
const STRIDE = 1.27;
const HERO_3D = !P.dir.endsWith('/painted') && params.get('hero') !== 'paint';
/** Only the traveller, the painting's pixel for pixel (see the query above). */
const SILHOUETTE = params.has('silhouette');

const FRAGMENT = (lights: number): string => `
precision highp float;
uniform sampler2D uBg, uMasks, uStars, uWater, uFoam, uFlow;
uniform float uSea;
uniform vec2 uRes;
uniform vec4 uLand;   // offset x, offset y, scale, depth (device px, y down)
uniform vec2 uPar;    // parallax, device px at depth 1
uniform float uTime, uPx, uTopFade;
uniform vec4 uLights[${lights}];
const vec2 IMG = vec2(${IW}.0, ${IH}.0);

float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }

vec2 toImg(vec2 screen, vec4 l, float depth) { return (screen - l.xy - uPar * depth) / l.z; }
vec2 tex(vec2 img) { return vec2(img.x / IMG.x, 1.0 - img.y / IMG.y); }
bool inside(vec2 img) { return img.x >= 0.0 && img.y >= 0.0 && img.x <= IMG.x && img.y <= IMG.y; }

void main() {
  vec2 screen = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);

  // 1. Sky and land: one plate, the land a little nearer than the sky.
  vec2 skyImg = toImg(screen, uLand, uLand.w * 0.45);
  vec2 landImg = toImg(screen, uLand, uLand.w);
  vec4 m = texture2D(uMasks, tex(clamp(landImg, vec2(0.0), IMG)));
  vec2 plateImg = mix(skyImg, landImg, m.b);
  // Above the painting (a tall screen): its night continues, blurred out of its top edge.
  vec2 pc = clamp(plateImg, vec2(1.0), IMG - 1.0);
  vec3 col = texture2D(uBg, tex(pc)).rgb;
  float lumP = dot(col, vec3(0.299, 0.587, 0.114));

  // The sky lives, without ghosts: each point of the painted clouds sways a few pixels, slowly
  // (one sample, a warp that evolves), so the clouds billow in place. The comet and the Sun's disc
  // stay still. Over the sunset band, thin warm veils of haze drift to the left: real motion.
  vec2 cA = vec2(925.0, 165.0), cB = vec2(1080.0, 92.0);
  float cT = clamp(dot(pc - cA, cB - cA) / dot(cB - cA, cB - cA), 0.0, 1.0);
  float comet = 1.0 - smoothstep(18.0, 34.0, length(pc - mix(cA, cB, cT)));
  float skyW = (1.0 - m.b) * smoothstep(0.14, 0.3, lumP) * (1.0 - comet)
    * smoothstep(40.0, 90.0, length(pc - vec2(737.0, 382.0)));
  if (skyW > 0.001) {
    vec2 sway = vec2(fb(pc * 0.005 + vec2(uTime * 0.035, 0.0)) - 0.5, fb(pc * 0.005 + vec2(17.0, uTime * 0.028)) - 0.5);
    vec3 billow = texture2D(uBg, tex(clamp(pc + sway * vec2(9.0, 3.0), vec2(1.0), IMG - 1.0))).rgb;
    col = mix(col, billow, skyW);
  }
  float band = (1.0 - m.b) * smoothstep(150.0, 260.0, pc.y) * smoothstep(420.0, 330.0, pc.y);
  float veil = smoothstep(0.52, 0.8, fb(pc * vec2(0.0035, 0.011) + vec2(uTime * 0.02, 0.0)));
  col += band * veil * (0.06 + 0.12 * col) * vec3(1.0, 0.75, 0.55);

  // The sea moves.
  float seaA = 0.0;
  if (uSea > 0.5) {
    // In layers: the water runs towards the sand along the flow map (two phases cross-faded; the
    // water has no hard detail to ghost), less towards the horizon and not at all at the ships;
    // swells roll in along the flow; the foam, its own layer, surges up the beach.
    // A blurred read of the map (a coarser mip): its edge is stepped, and a sharp read stripes the foam.
    vec4 fl = texture2D(uFlow, tex(pc), 2.5);
    fl.a = texture2D(uFlow, tex(pc)).a;
    seaA = fl.a;
    if (seaA > 0.01) {
      vec2 flow = (fl.rg - 0.5) * 2.0;
      float far = smoothstep(425.0, 560.0, pc.y);
      float ships = min(min(length(pc - vec2(1378.0, 460.0)), length(pc - vec2(1590.0, 483.0))), length(pc - vec2(1497.0, 440.0)));
      vec2 d = flow * (4.0 + 14.0 * far) * smoothstep(14.0, 40.0, ships);
      float p0 = fract(uTime * 0.11);
      float p1 = fract(uTime * 0.11 + 0.5);
      vec4 w0 = texture2D(uWater, tex(clamp(pc - d * p0, vec2(1.0), IMG - 1.0)));
      vec4 w1 = texture2D(uWater, tex(clamp(pc - d * p1, vec2(1.0), IMG - 1.0)));
      vec4 water = mix(w0, w1, abs(1.0 - 2.0 * p0));
      vec2 dir = length(flow) > 0.01 ? normalize(flow) : vec2(0.0, 1.0);
      float crest = sin(dot(pc, dir) * (0.25 + 0.25 * far) - uTime * 1.6 + 2.0 * fb(pc * 0.01));
      water.rgb *= 1.0 + 0.08 * crest * far;
      col = col * (1.0 - water.a) + water.rgb;
      float surge = sin(uTime * 1.25 - fl.b * 7.0);
      vec4 foam = texture2D(uFoam, tex(clamp(pc - flow * 3.0 * surge, vec2(1.0), IMG - 1.0)));
      foam *= 0.6 + 0.4 * (0.5 + 0.5 * surge) + 0.25 * smoothstep(0.6, 1.0, fl.b) * max(0.0, sin(uTime * 2.1 - pc.x * 0.03));
      col = col * (1.0 - min(foam.a, 1.0)) + foam.rgb;
    }
  } else if (m.g > 0.01) {
    // One flat painting: a small travelling warp, crests and pulsing foam.
    vec2 w = vec2(sin(pc.y * 0.8 + uTime * 1.4 + sin(pc.x * 0.04)) * 2.6, sin(pc.x * 0.06 - uTime * 0.9) * 0.8);
    vec3 sea = texture2D(uBg, tex(clamp(pc + w, vec2(1.0), IMG - 1.0))).rgb;
    float crest = sin(pc.y * 0.42 + pc.x * 0.018 - uTime * 1.5 + 2.0 * fb(pc * 0.01));
    sea *= 1.0 + 0.09 * crest;
    float foam = smoothstep(0.5, 0.78, dot(sea, vec3(0.299, 0.587, 0.114)));
    sea += foam * (0.5 + 0.5 * sin(pc.x * 0.045 + pc.y * 0.11 - uTime * 2.2)) * 0.16;
    col = mix(col, sea, m.g);
  }

  // A tall screen: the painting's top dissolves into a night that goes on above it.
  float night = uTopFade * smoothstep(uTopFade * 240.0, 0.0, plateImg.y);
  vec3 nightCol = mix(vec3(0.07, 0.08, 0.17), vec3(0.008, 0.012, 0.035),
    smoothstep(0.0, 1.0, -plateImg.y / (IMG.y * 0.7)));
  col = mix(col, nightCol, night);
  float starMask = max(m.r, night);

  // Mist breathing in the valley, drifting slowly to the left.
  float valley = smoothstep(560.0, 640.0, plateImg.y) * smoothstep(800.0, 690.0, plateImg.y) * m.b;
  float mist = fb(plateImg * vec2(0.006, 0.02) + vec2(uTime * 0.025, 0.0));
  col = mix(col, vec3(0.78, 0.7, 0.72), valley * smoothstep(0.45, 0.85, mist) * 0.28);

  // The sea glints.
  float glint = smoothstep(0.93, 1.0, n2(plateImg * vec2(0.22, 1.1) + vec2(uTime * 0.5, uTime * 0.12)));
  col += max(m.g, seaA) * glint * vec3(1.0, 0.85, 0.65) * 0.8;

  // The base's lights: red beacons on the towers blink, the lamps glow.
  for (int i = 0; i < ${lights}; i++) {
    vec4 L = uLights[i];
    float d = length(landImg - L.xy) / L.w;
    float on = L.z < 0.0 ? 0.55 : (sin(uTime * 2.4 + L.z * 6.283) > 0.2 ? 1.0 : 0.08);
    vec3 c = L.z < 0.0 ? vec3(1.0, 0.78, 0.45) : vec3(1.0, 0.22, 0.12);
    col += c * on * (exp(-d * d * 0.35) * 0.9 + exp(-d * 0.35) * 0.12);
  }

  // The real sky: stars, meteors and satellites, where the painted sky is dark.
  vec3 stars = texture2D(uStars, gl_FragCoord.xy / uRes).rgb;
  // ... and they twinkle.
  float tw = 0.65 + 0.7 * n2(gl_FragCoord.xy * 0.35 + vec2(uTime * 2.3, uTime * 1.7));
  col += pow(clamp(stars, 0.0, 1.0), vec3(1.0 / 2.2)) * starMask * tw;

  // Finish: a soft vignette and a fine grain.
  vec2 c = gl_FragCoord.xy / uRes - 0.5;
  col *= mix(1.0, 0.7, smoothstep(0.3, 0.85, length(c * vec2(uRes.x / uRes.y, 1.0)) / max(uRes.x / uRes.y, 1.0) * 1.3));
  col += (h1(gl_FragCoord.xy + fract(uTime * 7.0)) - 0.5) * 0.03;
  gl_FragColor = vec4(col, 1.0);
}`;

/** The running screen, paused while its layer is out of view. */
export interface StartScreen {
  show(): void;
  hide(): void;
  /**
   * Tear it all down and lose the WebGL context (the page keeps one live context at a time).
   * `freeze` runs right after a last frame is drawn, before the context goes, so a still can
   * copy it.
   */
  destroy(freeze: (drew: boolean) => void): void;
  /**
   * The scene's progress, 0 to 1 (src/start/stops.ts: his walk to the lip, the path, the base,
   * the lift-off) and, at 1, how far into the flight out to the Earth (`out`, 0 to 1). The same
   * point shows the same picture going down or back up. Past the lip the new layers are fetched
   * (the path and the coast first, then the ignition); until a step's layers are decoded the
   * picture holds the last one it can draw.
   */
  at(p: number, out: number): void;
}

/**
 * Mount the first frame in `root` (its canvas, its words and its Start link). Without WebGL
 * the screen is still its words and its two ways in: the canvas goes, and this returns null.
 * `onFirstFrame` runs once the first frame is up.
 */
export function mountStart(
  root: HTMLElement,
  drive: DriveAt,
  onFirstFrame?: () => void,
  onSlow?: () => void,
): StartScreen | null {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-painted]');
  if (!canvas) return null;
  try {
    return start(root, canvas, drive, onFirstFrame, onSlow);
  } catch {
    canvas.remove();
    return null;
  }
}

function start(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  drive: DriveAt,
  onFirstFrame?: () => void,
  onSlow?: () => void,
): StartScreen {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Every listener goes with the screen when it is torn down.
  const life = new AbortController();
  const signal = life.signal;
  let disposed = false;
  const pixelRatio = SILHOUETTE ? 1 : Math.min(devicePixelRatio, 2);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    ...(SILHOUETTE && { alpha: true, preserveDrawingBuffer: true }),
  });
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  // The real sky, alone: no dome, only the stars and what crosses them.
  const sky = createSky({
    toLocal: equatorialToLocal(-2.37, 17.05, 48),
    sun: new THREE.Vector3(0, -1, 0),
    fog: new THREE.Color(0),
    pixelRatio,
  });
  const dome = sky.group.children[0];
  if (dome) dome.visible = false;
  const skyLife = createSkyLife(pixelRatio);
  const skyScene = new THREE.Scene();
  skyScene.add(sky.group, skyLife.group);
  const skyCamera = new THREE.PerspectiveCamera(50, 1, 0.5, 9000);
  skyCamera.position.set(0, 0, 0);
  skyCamera.lookAt(new THREE.Vector3(0, Math.tan(0.35), -1));
  const skyTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });

  // Turn the real Milky Way onto the painted one: its core up and right of centre, the band
  // climbing to the upper right.
  const frameStars = (): void => {
    skyCamera.updateMatrixWorld();
    const f = new THREE.Vector3();
    skyCamera.getWorldDirection(f);
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(skyCamera.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(skyCamera.quaternion);
    const ty = Math.tan((skyCamera.fov * Math.PI) / 360);
    const tx = ty * skyCamera.aspect;
    const core = f
      .clone()
      .addScaledVector(r, tx * num('corex', 0.32))
      .addScaledVector(u, ty * num('corey', 0.7));
    const along = r.clone().multiplyScalar(0.67).addScaledVector(u, 0.74);
    sky.setOrientation(framedSky(core, along));
  };

  const hero3D = createHero3D(renderer);

  const loader = new THREE.TextureLoader();
  let pending = (HERO_3D ? 5 : 4) + (P.sea ? 3 : 0);
  const load = (name: string, alpha: boolean, ext = 'webp'): THREE.Texture => {
    const t = loader.load(`${P.dir}/${name}.${ext}`, () => {
      pending--;
    });
    t.colorSpace = THREE.NoColorSpace;
    t.premultiplyAlpha = alpha;
    t.anisotropy = 4;
    return t;
  };

  const lights = P.lights.map(([x, y, p, s]) => new THREE.Vector4(x, y, p, s * 4));
  const uniforms = {
    uBg: { value: load('bg', false) },
    uHero: { value: load('hero', true) },
    uFg: { value: load('fg', true) },
    uMasks: { value: load('masks', false) },
    // The sea in layers (Gemini, from our brief): water, foam, and where the water runs.
    uWater: { value: P.sea ? load('sea-water', true) : new THREE.Texture() },
    uFoam: { value: P.sea ? load('sea-foam', true) : new THREE.Texture() },
    uFlow: { value: P.sea ? load('sea-flow', false, 'png') : new THREE.Texture() },
    uSea: { value: P.sea ? 1 : 0 },
    uStars: { value: skyTarget.texture },
    uRes: { value: new THREE.Vector2(1, 1) },
    uLand: { value: new THREE.Vector4() },
    uFront: { value: new THREE.Vector4() },
    uPar: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uPx: { value: pixelRatio },
    uTopFade: { value: 0 },
    uLights: { value: lights },
    uHero3D: { value: hero3D.target.texture },
    uUse3D: { value: HERO_3D ? 1 : 0 },
    uHeroExp: { value: num('hexp', 0.78) },
    uPaint: { value: num('hpaint', 1) },
    uOnlyHero: { value: SILHOUETTE ? 1 : 0 },
    uHeroRes: { value: hero3D.size },
    uFeet: { value: new THREE.Vector2(P.heroX, IH) },
    // The launch (src/start/front.ts), off until the visitor walks past the lip.
    uCoast: { value: new THREE.Texture() },
    uPath: { value: new THREE.Texture() },
    uPad: { value: new THREE.Texture() },
    uRocket: { value: new THREE.Texture() },
    uLight: { value: new THREE.Texture() },
    uSteamB: { value: new THREE.Texture() },
    uSteamF: { value: new THREE.Texture() },
    uCoastP: { value: new THREE.Vector4() },
    uPathP: { value: new THREE.Vector4() },
    uPadP: { value: new THREE.Vector4() },
    uCoastSize: { value: new THREE.Vector2(1, 1) },
    uPathSize: { value: new THREE.Vector2(1, 1) },
    uWarm: { value: 0 },
    uBush: { value: -1 },
    uFgA: { value: 1 },
    uFgShift: { value: new THREE.Vector2() },
    uLaunchOn: { value: 0 },
    uHeroT: { value: new THREE.Vector4() },
    uHeroK: { value: new THREE.Vector2(1, 1) },
    uRocketP: { value: new THREE.Vector4() },
    uIgn: { value: new THREE.Vector4() },
    uRefl: { value: new THREE.Vector2() },
  };
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAGMENT(P.lights.length),
      uniforms,
      depthTest: false,
      depthWrite: false,
    }),
  );
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  // The front pass, over the plateau: premultiplied, so the plateau shows where it draws nothing.
  const frontQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRONT(IW, IH),
      uniforms,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  frontQuad.frustumCulled = false;
  const frontScene = new THREE.Scene();
  frontScene.add(frontQuad);

  // The launch's layers (Astra's, 14/12/2026): only the shape of screen at hand, and only once
  // the visitor has walked to the lip; the path and the coast first, then the ignition.
  const launch = { asked: false, shape: '', path: false, fire: false };
  const launchTex = (name: string, onLoad: () => void): THREE.Texture => {
    const t = loader.load(`/models/start/launch/${name}.webp`, () => {
      // Upload it now, while the picture still holds the last step it can draw.
      renderer.initTexture(t);
      onLoad();
    });
    t.colorSpace = THREE.NoColorSpace;
    t.premultiplyAlpha = true;
    t.anisotropy = 4;
    // The light atlas: soft gradients side by side, read without mips so no cell bleeds.
    if (name === 'light') {
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
    }
    return t;
  };
  const askLaunch = (): void => {
    const shape = tallShape ? 'tall' : 'wide';
    if (launch.asked && launch.shape === shape) return;
    launch.asked = true;
    launch.shape = shape;
    launch.path = launch.fire = false;
    const first = [`coast-${shape}`, `path-${shape}`, 'pad', 'rocket'];
    let left = first.length;
    const [coast, path, pad, rocket] = first.map((n) =>
      launchTex(n, () => {
        if (--left > 0 || launch.shape !== shape) return;
        uniforms.uCoast.value = coast as THREE.Texture;
        uniforms.uPath.value = path as THREE.Texture;
        uniforms.uPad.value = pad as THREE.Texture;
        uniforms.uRocket.value = rocket as THREE.Texture;
        launch.path = true;
        dirty = true;
        kick();
        let more = 3;
        const fire = ['light', 'steam-back', 'steam-front'].map((n) =>
          launchTex(n, () => {
            if (--more > 0 || launch.shape !== shape) return;
            [uniforms.uLight.value, uniforms.uSteamB.value, uniforms.uSteamF.value] = fire as [
              THREE.Texture,
              THREE.Texture,
              THREE.Texture,
            ];
            launch.fire = true;
            dirty = true;
            kick();
          }),
        );
      }),
    );
  };
  /** Where the scene is (stops.ts) and how far into the flight out, as last set. */
  let progress = 0;
  let outward = 0;
  /** A new step's layers came in: draw it even if the progress has not moved. */
  let dirty = false;
  /** The last frame drew the step asked for, not a step it held for want of its layers. */
  let caught = false;
  let tallShape = false;
  /** The screen as launch.ts reads it, in device px, set on each resize. */
  const geom: Screen = { w: 1, h: 1, hero: { feet: [0, 0], h: 1 }, base: [0, 0], below: 0 };
  const landBase = new THREE.Vector4();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /** Depth of the nearest layer, in device px of parallax at full tilt. */
  let reach = 0;
  const resize = (): void => {
    const w = SILHOUETTE ? IW : canvas.clientWidth;
    const h = SILHOUETTE ? IH : canvas.clientHeight;
    renderer.setSize(w, h, false);
    const W = w * pixelRatio;
    const H = h * pixelRatio;
    skyTarget.setSize(W, H);
    uniforms.uRes.value.set(W, H);
    skyCamera.aspect = w / h;
    skyCamera.updateProjectionMatrix();
    frameStars();
    const tall = w / h < 0.8;
    reach = (tall ? 6 : 10) * pixelRatio;
    if (!tall) {
      // Cover, with a little overscan for the parallax.
      const s = SILHOUETTE ? 1 : Math.max(W / IW, H / IH) * 1.03;
      const ox = (W - IW * s) / 2;
      const oy = (H - IH * s) / 2;
      uniforms.uLand.value.set(ox, oy, s, 0.45);
      uniforms.uFront.value.set(ox, oy, s, 1);
      uniforms.uTopFade.value = 0;
      hero3D.setScale(s);
    } else {
      // A phone: the painting sits low, under a sky that goes on; the land slides left so the
      // base shows beside the traveller, who keeps the left.
      const s = (H * num('ph', 0.6)) / IH;
      const oy = H - IH * s;
      uniforms.uLand.value.set(W * num('bx', 0.84) - P.baseX * s, oy, s, 0.45);
      uniforms.uFront.value.set(W * num('hx', -0.02) - P.heroLeft * s, oy, s, 1);
      uniforms.uTopFade.value = 1;
      hero3D.setScale(s);
    }
    landBase.copy(uniforms.uLand.value);
    // The painted plateau's launch base on the screen, and how far the painting reaches below it.
    const l = uniforms.uLand.value;
    geom.w = W;
    geom.h = H;
    geom.base = [l.x + P.baseX * l.z, l.y + BASE_Y * l.z];
    geom.below = l.y + IH * l.z - H;
    const sh = shotFor(w / h);
    uniforms.uCoastSize.value.set(sh.coast.w, sh.coast.h);
    uniforms.uPathSize.value.set(sh.path.w, sh.path.h);
    if (tall !== tallShape) {
      tallShape = tall;
      // Another shape of screen (a tablet turned): its own layers, once they are wanted.
      if (launch.asked) askLaunch();
    }
    dirty = true;
  };
  resize();
  addEventListener('resize', resize, { signal });

  // Turn him: drag across him (mouse, or a sideways swipe on a phone; an up-down swipe still
  // scrolls). Let go and he spins on a little and stays where he stops.
  const turn = {
    angle: num('spin', 0),
    velocity: 0,
    dragging: false,
    lastX: 0,
    releasedAt: -1e9,
    step(): void {
      if (this.dragging) return;
      this.angle += this.velocity;
      this.velocity *= 0.92;
    },
  };
  /** Is the pointer over him? (a box around him in the painting's pixels) */
  const overHero = (x: number, y: number): boolean => {
    const f = uniforms.uFront.value;
    const ix = (x * pixelRatio - f.x - uniforms.uPar.value.x) / f.z;
    const iy = (y * pixelRatio - f.y - uniforms.uPar.value.y) / f.z;
    return Math.abs(ix - P.heroX) < 190 && iy > P.heroTop - 30;
  };
  const release = (): void => {
    if (!turn.dragging) return;
    turn.dragging = false;
    turn.releasedAt = performance.now();
    // With reduced motion he stays where the finger leaves him: no spin after.
    if (reduced) turn.velocity = 0;
    document.body.style.cursor = '';
  };
  canvas.style.touchAction = 'pan-y';
  let visible = true;
  addEventListener(
    'pointerdown',
    (e) => {
      if (
        !visible ||
        !HERO_3D ||
        hero3D.walking ||
        (e.target as Element).closest('a, button, .card')
      )
        return;
      if (!overHero(e.clientX, e.clientY)) return;
      turn.dragging = true;
      turn.lastX = e.clientX;
      turn.velocity = 0;
      document.body.style.cursor = 'grabbing';
    },
    { signal },
  );
  addEventListener(
    'pointermove',
    (e) => {
      // A drag whose release was missed (outside the window, a lost event): let go here.
      if (turn.dragging && e.buttons === 0 && e.pointerType === 'mouse') release();
      if (turn.dragging) {
        const d = (e.clientX - turn.lastX) * 0.012;
        turn.angle += d;
        turn.velocity = d;
        turn.lastX = e.clientX;
        dirty = true;
        kick();
      } else if (visible && HERO_3D && e.pointerType === 'mouse') {
        const over =
          overHero(e.clientX, e.clientY) && !(e.target as Element).closest('a, button, .card');
        document.body.style.cursor = over ? 'grab' : '';
      }
    },
    { signal },
  );
  addEventListener('pointerup', release, { signal });
  addEventListener('pointercancel', release, { signal });
  addEventListener('mouseup', release, { signal });
  addEventListener('blur', release, { signal });

  // Parallax: the pointer on a desktop, a slow drift always.
  const pointer = new THREE.Vector2();
  const eased = new THREE.Vector2();
  addEventListener(
    'pointermove',
    (e) => {
      pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    },
    { signal },
  );

  const still = params.has('still');
  const parallax = num('par', 1);
  const t0 = performance.now();
  // Too slow to animate (no GPU, or a very weak one): paint one frame and stop, so the page and
  // its links stay responsive. A software renderer is slow from the start; otherwise judge by
  // the frames after the first few (those compile shaders).
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  let slow = /swiftshader|llvmpipe|software/i.test(gpu);
  /** Times between frames (ms), after the first few. */
  const gaps: number[] = [];
  let frames = 0;
  let prev = 0;
  let raf = 0;
  let loaded = false;
  let drawn = false;
  /**
   * Over the painted plate (Start.astro), his first frames fade in: until the fade is over he
   * holds the plate's pose, still, with no parallax, so one visor stays one visor. Then his
   * clips, his head and the parallax ease in. Coming back over a still of his own, no fade.
   */
  const handoff = !still && !root.hasAttribute('data-ready');
  let firstAt = -1;
  const calm = (now: number): number => {
    if (!handoff) return 1;
    if (firstAt < 0) return 0;
    const x = Math.min(1, Math.max(0, (now - firstAt - HANDOFF_MS) / 700));
    return x * x * (3 - 2 * x);
  };
  /** One frame, drawn now. */
  const paint = (): void => {
    const now = performance.now();
    const t = still ? num('t', 4) : (now - t0) / 1000;
    const k = calm(now);
    eased.lerp(pointer, 0.05);
    const drift = new THREE.Vector2(Math.sin(t * 0.13) * 0.5, Math.sin(t * 0.09) * 0.25);
    uniforms.uPar.value
      .copy(eased)
      .multiplyScalar(-1)
      .add(still || reduced ? new THREE.Vector2() : drift)
      .multiplyScalar(reach * parallax * k * (reduced ? 0 : 1));
    uniforms.uTime.value = reduced ? 4 : t;
    const f = compose();
    skyLife.update(reduced ? 4 : t, skyCamera);
    sky.follow(skyCamera);
    if (HERO_3D) {
      turn.step();
      hero3D.setSpin(turn.angle);
      hero3D.render(reduced ? 4 : t, eased, k);
    }
    // The plateau, while any of it shows: once the coast covers it, only the front pass draws.
    const plateau = !SILHOUETTE && !(uniforms.uLaunchOn.value > 0.5 && f.coast.a >= 0.999);
    if (plateau) {
      renderer.setRenderTarget(skyTarget);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(skyScene, skyCamera);
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, SILHOUETTE ? 0 : 1);
    if (plateau) renderer.render(scene, camera);
    else renderer.clear();
    renderer.autoClear = false;
    renderer.render(frontScene, camera);
    renderer.autoClear = true;
  };
  /**
   * The launch at the progress as set (launch.ts), into the uniforms. Until a step's layers are
   * decoded the picture holds the last step it can draw (the lip, then boarding).
   */
  const compose = (): LaunchFrame => {
    // With reduced motion the stills stand for each stop (Start.astro): no layers to fetch.
    if (progress > 0 && !SILHOUETTE && !reduced) askLaunch();
    const cap = !launch.path ? EDGE : !launch.fire ? BOARD : LIFT;
    caught = progress <= cap;
    const p = Math.min(progress, cap);
    const out = p >= LIFT ? outward : 0;
    const a = hero3D.anchor();
    const fr = uniforms.uFront.value;
    geom.hero = {
      feet: [fr.x + a.feet[0] * fr.z, fr.y + a.feet[1] * fr.z],
      h: Math.max(1, a.h * fr.z),
    };
    const sh = shotFor(geom.w / geom.h);
    const f = launchFrame(p, out, geom, drive, sh);
    hero3D.setLaunch(f.walk, f.further, f.stride, f.ledge);
    const on = launch.path && p > EDGE ? 1 : 0;
    uniforms.uLaunchOn.value = on;
    uniforms.uLand.value.set(
      landBase.x + f.plate.dx,
      landBase.y + f.plate.dy,
      landBase.z,
      landBase.w,
    );
    uniforms.uFgShift.value.set(f.plate.dx, f.plate.dy);
    uniforms.uFgA.value = f.fg;
    uniforms.uCoastP.value.set(f.coast.x, f.coast.y, f.coast.s, on * f.coast.a);
    uniforms.uPathP.value.set(f.path.x, f.path.y, f.path.s, on * f.path.a);
    uniforms.uPadP.value.set(f.pad.x, f.pad.y, f.pad.s, on * f.pad.a);
    uniforms.uRocketP.value.set(f.rocket.x, f.rocket.engine, f.rocket.h, on * f.rocket.a);
    const fire = launch.fire ? on : 0;
    uniforms.uIgn.value.set(f.ignite * fire, f.steam * fire, f.reflect * fire, f.lift);
    uniforms.uRefl.value.set(f.reflection.top, f.reflection.bottom);
    uniforms.uWarm.value = f.warm;
    uniforms.uBush.value = f.bush;
    uniforms.uHeroT.value.set(geom.hero.feet[0], geom.hero.feet[1], f.hero.feet[0], f.hero.feet[1]);
    uniforms.uHeroK.value.set(f.hero.k, f.hero.a);
    return f;
  };
  /**
   * A picture that only moves with the scroll (reduced motion, ?still): one frame per change.
   * With reduced motion past the first frame the stills cover it (Start.astro): none at all.
   */
  const settled = (): boolean => still || reduced;
  const kick = (): void => {
    if (slow && !still) return;
    if (reduced && progress > 0) return;
    if (dirty && loaded && visible && !disposed && !raf) raf = requestAnimationFrame(frame);
  };
  const frame = (): void => {
    raf = 0;
    if (!visible || disposed) return;
    dirty = false;
    paint();
    const now = performance.now();
    // Only back-to-back frames count, not the gap while the layer was hidden. The median, so a
    // few stalls (the next scene compiling its shaders) do not read as a slow machine.
    if (prev && ++frames > 3 && gaps.length < 15) {
      gaps.push(now - prev);
      if (gaps.length === 15) {
        slow = (gaps.sort((x, y) => x - y)[7] ?? 0) > 120;
        // Too slow to draw the launch with the scroll: the stills take over (Start.astro).
        if (slow && !still) onSlow?.();
      }
    }
    prev = now;
    if (!drawn) {
      drawn = true;
      firstAt = now;
      if (SILHOUETTE) root.dataset['silhouette'] = canvas.toDataURL('image/png');
      onFirstFrame?.();
    }
    root.dataset['ready'] = '';
    // The picture shows the step asked for: the stills that stood in (Start.astro) give way.
    root.toggleAttribute('data-caught', caught);
    if (settled() || slow) return;
    raf = requestAnimationFrame(frame);
  };
  if (HERO_3D)
    hero3D.load(uniforms.uBg.value, () => {
      pending--;
      if (!still && location.pathname.startsWith('/lab')) clipBar(hero3D);
    });
  /**
   * Drawn cold, the first frame uploaded every texture and waited for every shader to link, in
   * one task: a stall of about 200 ms each time the coast came on screen (issue #114). Here
   * first, a texture per task, the shaders linking off the main thread
   * (KHR_parallel_shader_compile), so the first frame only draws. The plate covers the wait.
   * Torn down or its context lost on the way, it stops where it is.
   */
  const gone = (): boolean => disposed || renderer.getContext().isContextLost();
  /**
   * Until every program of `materials` has linked, asked every 10 ms without blocking. Not
   * three's compileAsync: its poll goes on after the renderer is disposed and throws there.
   * After about 2 s it lets the first frame wait for them, as it did before.
   */
  const linked = async (materials: Set<THREE.Material>): Promise<void> => {
    for (let tries = 0; tries < 200; tries++) {
      if (gone()) return;
      let all = true;
      for (const m of materials) {
        const props = renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } };
        if (props.currentProgram?.isReady() === false) all = false;
      }
      if (all) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
  const warm = async (): Promise<void> => {
    const views: View[] = [
      [skyScene, skyCamera, skyTarget],
      [scene, camera, null],
      // The front pass (the launch's layers and him); its own layers wait for their step.
      [frontScene, camera, null],
      ...hero3D.views(),
    ];
    for (const t of texturesOf(views.map(([s]) => s))) {
      if (gone()) return;
      renderer.initTexture(t);
      await nextTask();
    }
    for (const [s, c, target] of views) {
      if (gone()) return;
      // A program depends on where it draws (a target draws linear colour, the screen sRGB).
      renderer.setRenderTarget(target);
      const materials = renderer.compile(s, c);
      renderer.setRenderTarget(null);
      await linked(materials);
    }
    // The shadow pass's programs are made as it first draws: drawing him once, off screen, in
    // a task of its own.
    if (gone() || !HERO_3D) return;
    // At t -1, his clips do not run on from this frame: the first real one starts them.
    hero3D.render(-1, eased, 0);
    renderer.setRenderTarget(null);
    await nextTask();
  };
  const whenLoaded = (): void => {
    if (disposed) return;
    if (pending > 0) setTimeout(whenLoaded, 100);
    else
      // A warm-up that fails (a bad image, a lost context) leaves it to the first frame, as before.
      void warm()
        .catch(() => undefined)
        .then(() => {
          if (disposed) return;
          loaded = true;
          // Give the star catalogue a moment on a still render.
          if (still) setTimeout(frame, 900);
          else if (visible && !raf) raf = requestAnimationFrame(frame);
        });
  };
  whenLoaded();

  return {
    show() {
      visible = true;
      prev = 0;
      if (loaded && !still && !slow && !raf) raf = requestAnimationFrame(frame);
    },
    hide() {
      visible = false;
      cancelAnimationFrame(raf);
      raf = 0;
      release();
    },
    destroy(freeze) {
      if (disposed) return;
      disposed = true;
      // Its last frame stays as a still, but the stills of the stops stand in from now on:
      // coming back, nothing older shows while the painting is built again.
      root.removeAttribute('data-caught');
      cancelAnimationFrame(raf);
      raf = 0;
      release();
      life.abort();
      if (drawn) paint();
      freeze(drawn);
      skyTarget.dispose();
      hero3D.target.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
    at(p, out) {
      if (p !== progress || out !== outward) dirty = true;
      progress = Math.min(1, Math.max(0, p));
      outward = Math.min(1, Math.max(0, out));
      kick();
    },
  };
}

/** A scene, the camera it is drawn with, and where it is drawn (null: the screen). */
type View = [THREE.Object3D, THREE.Camera, THREE.WebGLRenderTarget | null];

/** Resolves in a later task, so the page can draw a frame in between. */
const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** The images the scenes' materials sample, not yet on the GPU's side (render targets aside). */
function texturesOf(scenes: THREE.Object3D[]): THREE.Texture[] {
  const found = new Set<THREE.Texture>();
  const add = (v: unknown): void => {
    if (v instanceof THREE.Texture && !v.isRenderTargetTexture && v.image) found.add(v);
  };
  for (const s of scenes) {
    s.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        Object.values(mat).forEach(add);
        if (mat instanceof THREE.ShaderMaterial)
          Object.values(mat.uniforms).forEach((u) => add(u.value));
      }
    });
  }
  return [...found];
}

/**
 * The traveller in 3D ("Astronaut" by Jungle Jim, CC BY 4.0, rigged in Blender), helmet closed,
 * rendered in the painting's own frame so it moves with the front layer. Lit like the painting:
 * the Sun setting behind him and a little to the right (a warm rim), the dusk sky in front (a
 * cool fill), the painting itself in the visor.
 */
function createHero3D(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, IW / IH, 0.1, 100);
  // The painting's frame, longer at the bottom: his feet are below it, and past the lip, once he
  // is small on the path, all of him shows (front.ts, HERO_EXT).
  camera.setViewOffset(IW, IH, 0, 0, IW, IH * HERO_EXT);
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  const size = new THREE.Vector2(2, 2);
  const pivot = new THREE.Group();
  /** The walk to the tower, 0 to 1 (walk.ts), and the spot he walks from. */
  let walkP = 0;
  let homeX = 0;
  let homeZ = 0;
  /** Past the lip: metres walked on (his clip only), his clip's weight, the ledge's opacity. */
  let further = 0;
  let onward = 0;
  let ledgeA = 1;
  /** His hips' x in the model, the ground's height and his own (world units), once fitted. */
  let hipX = 0;
  let groundY = 0;
  let tallM = 1.8;
  /** Where he stands at the lip, in the painting's px (his feet, his height). */
  const anchorAt = { feet: [P.heroX, 1190] as [number, number], h: 1005 };
  const probe = new THREE.Vector3();
  /** The walk has taken over his clips (the idle ones wait until he is back on his spot). */
  let walkOn = false;
  scene.add(pivot);
  let mixer: THREE.AnimationMixer | null = null;
  const actions = new Map<string, THREE.AnimationAction>();
  let current: THREE.AnimationAction | null = null;
  let last = -1;
  /** Left to itself he mostly breathes; now and then he settles (Neutral), more rarely he looks
   * around at the place. A click on the lab's clip bar takes over. */
  let auto = !params.has('clip') && !params.has('still');
  let until = 0;
  const pick = (t: number): void => {
    const name = current?.getClip().name;
    let next = 'Breathing';
    let hold = 16 + Math.random() * 14;
    if (name === 'Breathing') {
      next = Math.random() < 0.7 ? 'Neutral' : 'LookAround';
      hold = actions.get(next)?.getClip().duration ?? 8;
    }
    if (!actions.has(next)) return;
    play(next);
    until = t + hold;
  };
  let head: THREE.Object3D | null = null;
  let hips: THREE.Object3D | null = null;
  let headRest: THREE.Quaternion | null = null;
  let ground: ReturnType<typeof createLedge> | null = null;
  const look = new THREE.Quaternion();
  /** The traveller turned by the visitor (radians), on top of his set turn. */
  let model3: THREE.Object3D | null = null;
  let spin = 0;
  const euler = new THREE.Euler();

  const sun = new THREE.DirectionalLight(0xffa864, num('sun', 11));
  const fill = new THREE.DirectionalLight(0x8f9cd6, num('fill', 0.35));
  const bounce = new THREE.DirectionalLight(0xc98a52, 0.5);
  // A grazing light from behind on the Sun's side: the bright edge that cuts him out of the sky.
  const rim = new THREE.DirectionalLight(0xffc48a, num('rim', 9));
  scene.add(sun, sun.target, fill, fill.target, bounce, bounce.target, rim, rim.target);
  for (const l of [sun, rim]) {
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    const c = l.shadow.camera;
    c.left = c.bottom = -4;
    c.right = c.top = 4;
    c.near = 1;
    c.far = 30;
  }
  scene.add(new THREE.HemisphereLight(0x9c8fb8, 0x3c2a1a, num('hemi', 0.25)));

  /**
   * The walk's clip, set by the distance walked (the clip covers STRIDE m/s), so his feet never
   * slide and the walk plays back on the way up. `w` is its weight over the idle clip; below 0
   * he is back on his spot and the idle clips are his again.
   */
  const stride = (dist: number, w: number): void => {
    const walk = actions.get('Stride') ?? actions.get('Walk');
    if (!walk || !mixer) return;
    if (w < 0) {
      if (!walkOn) return;
      walkOn = false;
      walk.stop();
      current?.setEffectiveWeight(1);
      auto = !params.has('clip') && !params.has('still');
      until = 0;
      return;
    }
    if (!walkOn) {
      walkOn = true;
      auto = false;
      // A cross-fade under way ends now, as it would have ended: the clip fading out stops, the
      // breathing one is fully in. Only the stride and the breath share his weight on the walk.
      const idle = actions.get('Breathing') ?? current;
      for (const a of actions.values()) if (a !== idle) a.stop();
      if (idle) {
        if (idle !== current) idle.reset();
        idle.stopFading().setEffectiveWeight(1).play();
        current = idle;
      }
      walk.reset().play();
      walk.timeScale = 0;
    }
    walk.time = (dist / STRIDE) % walk.getClip().duration;
    walk.setEffectiveWeight(w);
    current?.setEffectiveWeight(1 - w);
  };

  /** Cross-fade to another clip. */
  const play = (name: string): void => {
    const next = actions.get(name);
    if (!next || next === current) return;
    next.reset().setEffectiveWeight(1).fadeIn(0.8).play();
    current?.fadeOut(0.8);
    current = next;
  };

  return {
    target,
    /** What it draws, each scene with its camera and target (to warm up before the first frame). */
    views(): View[] {
      return ground
        ? [
            [scene, camera, target],
            [ground.scene, camera, target],
          ]
        : [[scene, camera, target]];
    },
    /** Device px per painting px. */
    size,
    setScale(s: number): void {
      const k = Math.min(s, 2600 / IW);
      size.set(Math.round(IW * k), Math.round(IH * HERO_EXT * k));
      target.setSize(size.x, size.y);
    },
    load(plate: THREE.Texture, done: () => void): void {
      new GLTFLoader().load(`/models/${MODEL}.glb`, (gltf) => {
        const model = gltf.scene;
        model.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.frustumCulled = false;
            o.castShadow = true;
            o.receiveShadow = true;
            // The helmet lamps are off: dusk, not a night walk.
            const m = o.material as THREE.MeshStandardMaterial;
            if (m.name.includes('lamps')) m.emissiveIntensity = 0.15;
            if (/Suit|Shell|Harness|Rubber/.test(m.name)) worn(m);
          }
          // What turns towards the visitor: the head, or in the Mixamo suit (whose helmet is fixed to
          // the torso, as a real one is) the upper chest.
          if (o.name === 'head' || o.name === 'mixamorigSpine2') head = o;
          if (o.name === 'hips' || o.name === 'mixamorigHips') hips = o;
        });
        if (head) headRest = (head as THREE.Object3D).quaternion.clone();
        // The hand-rigged suits are 1 unit tall; the Mixamo one is already in metres.
        model.scale.setScalar(MIXAMO ? 1 : 1.8);
        model.rotation.y = num('ry', 0.85);
        model3 = model;
        pivot.add(model);
        // Every clip ready to play; the one asked for (?clip=, any case) starts, or the first.
        if (params.get('clip') !== 'rest' && gltf.animations.length) {
          mixer = new THREE.AnimationMixer(model);
          for (const c of gltf.animations) actions.set(c.name, mixer.clipAction(c));
          const asked = (params.get('clip') ?? '').toLowerCase();
          const first =
            gltf.animations.find((a) => a.name.toLowerCase() === asked) ??
            gltf.animations.find((a) => a.name === 'Breathing') ??
            gltf.animations[0];
          if (first) {
            current = actions.get(first.name) ?? null;
            current?.play();
          }
          mixer.setTime(0);
        }
        // Fit: the top of the helmet on the painted head, the feet below the frame.
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const h = box.max.y - box.min.y;
        const t = Math.tan((camera.fov * Math.PI) / 360);
        const top = 1 - (2 * num('htop', P.heroTop)) / IH;
        const feet = 1 - (2 * num('hfeet', 1190)) / IH;
        const dt = h / (top - feet);
        const d = dt / t;
        const x = ((2 * num('hcx', P.heroX)) / IW - 1) * dt * camera.aspect;
        // Centred on his hips: the bind pose's box (arms out in a T) is wider than he stands.
        const cx = hips
          ? (hips as THREE.Object3D).getWorldPosition(new THREE.Vector3()).x
          : (box.min.x + box.max.x) / 2;
        pivot.position.set(x - cx, feet * dt - box.min.y, -d);
        homeX = pivot.position.x;
        homeZ = pivot.position.z;
        hipX = cx;
        groundY = feet * dt;
        tallM = h;
        // Where he stands at the lip, his back to us: the painting's px (the extended frame's).
        const end = walkPose(1, num('ry', 0.85));
        const toImg = (y: number): [number, number] => {
          probe.set(homeX + hipX + end.dx, y, homeZ + end.dz).project(camera);
          return [((probe.x + 1) / 2) * IW, ((1 - probe.y) / 2) * IH * HERO_EXT];
        };
        const foot = toImg(groundY);
        anchorAt.feet = foot;
        anchorAt.h = foot[1] - (toImg(groundY + tallM)[1] ?? 0);
        // Light from the painting's Sun: behind him, a little right, low; the fill from the
        // camera's side, high on the left; a warm bounce from the rock under him.
        const at = new THREE.Vector3(x, feet * dt + h * 0.6, -d);
        sun.position.copy(at).add(new THREE.Vector3(num('sunx', 3), num('suny', 1.6), -10));
        sun.target.position.copy(at);
        fill.position.copy(at).add(new THREE.Vector3(-5, 4, 6));
        fill.target.position.copy(at);
        bounce.position.copy(at).add(new THREE.Vector3(1, -6, 3));
        bounce.target.position.copy(at);
        rim.position.copy(at).add(new THREE.Vector3(6, 2.5, -3));
        rim.target.position.copy(at);
        // The ground he stands on: a ledge that ends a few metres behind him.
        ground = createLedge(
          new THREE.Vector3(x, feet * dt, -d),
          new THREE.Vector3(num('sunx', 3), num('suny', 1.6), -10),
        );
        // The painting as the world around him, for the visor and the sheen of the suit.
        const withEnv = (): void => {
          // Torn down in the meantime (the context went to another scene).
          if (renderer.getContext().isContextLost()) return;
          const img = plate.image as HTMLImageElement | undefined;
          if (!img?.complete) {
            setTimeout(withEnv, 50);
            return;
          }
          const env = new THREE.Texture(img);
          env.mapping = THREE.EquirectangularReflectionMapping;
          env.colorSpace = THREE.SRGBColorSpace;
          env.needsUpdate = true;
          // Uploaded on its own, then filtered in the next task: together with the model's
          // setup they made one long task (issue #114).
          renderer.initTexture(env);
          setTimeout(() => {
            if (renderer.getContext().isContextLost()) return;
            const pmrem = new THREE.PMREMGenerator(renderer);
            scene.environment = pmrem.fromEquirectangular(env).texture;
            // Filtered into the environment map: the plate-sized copy is no longer needed.
            env.dispose();
            if (ground) {
              ground.scene.environment = scene.environment;
              ground.scene.environmentIntensity = 0.12;
            }
            scene.environmentIntensity = num('env', 0.25);
            pmrem.dispose();
            done();
          });
        };
        setTimeout(withEnv);
      });
    },
    /**
     * Where he is: his walk to the lip (0 to 1, walk.ts), then the metres he walks on down the
     * path (only his clip: the front pass moves him), his clip's weight there, and how much of
     * the ledge under him shows (launch.ts).
     */
    setLaunch(walk: number, more: number, stride: number, ledge: number): void {
      walkP = Math.min(1, Math.max(0, walk));
      further = more;
      onward = stride;
      ledgeA = ledge;
    },
    /** Where he stands at the lip, in the painting's px: his feet and his height. */
    anchor(): { feet: readonly [number, number]; h: number } {
      return anchorAt;
    },
    get walking(): boolean {
      return walkP > 0;
    },
    /** Turn him by `angle` radians from his set pose (not while he walks). */
    setSpin(angle: number): void {
      if (walkP > 0) return;
      spin = angle;
    },
    clips(): { names: string[]; playing: string } {
      return { names: [...actions.keys()], playing: current?.getClip().name ?? '' };
    },
    /** Cross-fade to another clip. */
    play(name: string): void {
      auto = false;
      play(name);
    },
    /** `calm`, 0 to 1: at 0 he holds his pose (his clips wait), his head eases in with it. */
    render(t: number, pointer: THREE.Vector2, calm = 1): void {
      /** How far he has turned to face the tower, 0 to 1. */
      let turned = 0;
      if (model3) {
        // He turns to face the tower, then walks straight ahead (src/start/walk.ts).
        const pose = walkPose(walkP, num('ry', 0.85) + spin);
        turned = pose.turned;
        model3.rotation.y = pose.ry;
        pivot.position.x = homeX + pose.dx;
        pivot.position.z = homeZ + pose.dz;
        stride(pose.dist + further, walkP > 0 ? Math.max(pose.stride, onward) : -1);
      }
      if (head && headRest) head.quaternion.copy(headRest);
      // A still frame is set by time; a live one runs, so clips can cross-fade.
      if (auto && mixer && t > until) {
        if (until === 0) until = t + 16 + Math.random() * 10;
        else pick(t);
      }
      if (params.has('still')) mixer?.setTime(t);
      else mixer?.update(last < 0 || calm === 0 ? 0 : Math.max(0, t - last));
      last = t;
      // He follows the visitor with his head, a little.
      if (head) {
        // While he is being turned, the head stops following the pointer.
        const k = Math.max(0, 1 - Math.abs(spin) * 3);
        const g = MIXAMO ? 0.45 : 1;
        // Turning to the tower, he stops following the visitor: his eyes are on where he goes.
        const f = k * g * (1 - turned) * calm;
        look.setFromEuler(euler.set(pointer.y * 0.12 * f, -pointer.x * 0.3 * f, 0));
        (head as THREE.Object3D).quaternion.multiply(look);
      }
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      if (ground && ledgeA > 0.001) {
        ground.update(t);
        ground.fade(ledgeA);
        renderer.autoClear = false;
        renderer.render(ground.scene, camera);
        renderer.autoClear = true;
      }
    },
  };
}

/**
 * Wear on the suit: dust settled low on the legs, grime in blotches, the white no longer new.
 * In the model's own space (skinned), so it moves with him.
 */
function worn(m: THREE.MeshStandardMaterial): void {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWear;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvWear = transformed;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWear;
float wh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float wn(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float blot = wn(vWear * 22.0) * 0.6 + wn(vWear * 70.0) * 0.4;
  float low = 1.0 - smoothstep(0.08, 0.5, vWear.y);
  float dirt = clamp(low * 0.85 + (blot - 0.45) * 0.9, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.55, 0.44), dirt * 0.75);
  diffuseColor.rgb *= 0.86 + 0.14 * wn(vWear * 140.0);
}`,
      );
  };
  m.needsUpdate = true;
}

/** Lab only: a row of buttons to try his clips, cross-fading from one to the next. */
function clipBar(hero: {
  clips(): { names: string[]; playing: string };
  play(name: string): void;
}): void {
  const { names, playing } = hero.clips();
  if (names.length < 2) return;
  const bar = document.createElement('div');
  bar.setAttribute('aria-label', 'Animation');
  bar.style.cssText =
    'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:10;display:flex;gap:6px;flex-wrap:wrap;justify-content:center;font:12px ui-monospace,monospace';
  const buttons: HTMLButtonElement[] = [];
  const mark = (name: string): void => {
    for (const b of buttons) {
      const on = b.textContent === name;
      b.style.background = on ? 'rgb(240 210 150)' : 'rgb(8 10 16 / 0.7)';
      b.style.color = on ? '#120c06' : 'rgb(244 236 222)';
    }
  };
  for (const name of names) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.style.cssText =
      'padding:6px 10px;border:1px solid rgb(240 210 150 / 0.6);border-radius:3px;cursor:pointer';
    b.addEventListener('click', () => {
      hero.play(name);
      mark(name);
    });
    buttons.push(b);
    bar.append(b);
  }
  mark(playing);
  document.body.append(bar);
}
