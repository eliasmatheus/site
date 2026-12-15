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
import { HANDOFF_MS, HEADING, STANCE, walkPose, type Stance, type WalkPose } from './walk';
import { createLedge } from './ledge';
import { FRONT, HERO_EXT } from './front';
import {
  holdFor,
  launchFrame,
  shotFor,
  type DriveAt,
  type LaunchFrame,
  type Screen,
} from './launch';
import { createCoast3D, loadVolume } from './coast3d';
import { BASE, LIFT, START_AUTOPILOT } from './stops';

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
  /** How bright the base's lights are (1 the dusk's). */
  glow?: number;
  /**
   * A night painting (the coastal night): no sunset veil, a cold mist, the sea's random glints
   * nearly gone.
   */
  night?: boolean;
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
    // The coastal night (Astra, 15/12/2026): the six towers' beacons, the lamps, the ships.
    lights: [
      [981, 634, 0.1, 1],
      [1080, 578, 0.3, 1],
      [1108, 565, 0.8, 1],
      [1249, 568, 0.5, 1],
      [1270, 582, 0.0, 1],
      [1358, 644, 0.7, 1],
      [1134, 667, -1, 0.7],
      [1211, 664, -1, 0.7],
      [1026, 649, -1, 0.6],
      [1321, 659, -1, 0.6],
      [946, 665, -1, 0.5],
      [1377, 459, -1, 0.35],
      [1589, 483, -1, 0.35],
      [1498, 440, -1, 0.3],
    ],
    // The base stays small at night: its lights at 40% of the dusk's.
    glow: 0.4,
    night: true,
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

const FRAGMENT = (lights: number, night = false, glow = 1): string => `
precision highp float;
uniform sampler2D uBg, uMasks, uStars, uWater, uFoam, uFlow;
uniform float uSea;
uniform vec2 uRes;
uniform vec4 uLand;   // offset x, offset y, scale, depth (device px, y down)
uniform vec2 uPar;    // parallax, device px at depth 1
uniform float uTime, uPx, uTopFade;
uniform vec4 uLights[${lights}];
// Behind the coast (launch.ts): its land above the coast's horizon (px, y down) gives way to its
// own sky, and the dusk dims to the night (1 the dusk, 0 the night).
uniform float uSkyOnly, uDusk, uHorizonY;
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
  col += band * veil * (0.06 + 0.12 * col) * vec3(1.0, 0.75, 0.55) * ${night ? '0.0' : '1.0'};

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
      float ships = min(min(length(pc - vec2(1377.0, 459.0)), length(pc - vec2(1589.0, 483.0))), length(pc - vec2(1498.0, 440.0)));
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

  // Behind the base its land, above the coast's horizon, gives way to its own sky (its land,
  // and its sea with the Sun's path on it: whatever lies below its own horizon): the row just
  // over its horizon, sharp where it meets the clouds and more and more blurred down to the
  // coast's horizon. Below that line the coast covers it.
  float junction = uLand.y + 400.0 * uLand.z;
  float lead = max(0.0, uHorizonY - junction);
  float below = max(m.b, smoothstep(396.0, 410.0, pc.y)) * step(screen.y, uHorizonY);
  float ext = uSkyOnly * below;
  if (ext > 0.001) {
    float t = clamp((screen.y - junction) / max(lead, 1.0), 0.0, 1.0);
    float lod = 0.5 + 6.5 * t;
    // Across the Sun's part, blurred, what lies on either side: a band, not a pillar of light.
    float sunL = 477.0;
    float sunR = 997.0;
    float inSun = smoothstep(sunL - 60.0, sunL, pc.x) * (1.0 - smoothstep(sunR, sunR + 60.0, pc.x));
    float across = clamp((pc.x - sunL) / (sunR - sunL), 0.0, 1.0);
    float px = clamp(pc.x, 1.0, IMG.x - 1.0);
    vec3 row = textureLod(uBg, tex(vec2(px, 398.0)), lod).rgb;
    vec3 sides = mix(textureLod(uBg, tex(vec2(sunL, 398.0)), lod).rgb, textureLod(uBg, tex(vec2(sunR, 398.0)), lod).rgb, across);
    vec3 skyRow = mix(row, sides, inSun * smoothstep(0.0, 0.3, t));
    col = mix(col, skyRow, ext);
  }
  // A tall screen: the painting's top dissolves into a night that goes on above it.
  float night = uTopFade * smoothstep(uTopFade * 240.0, 0.0, plateImg.y);
  vec3 nightCol = mix(${night ? 'vec3(0.008, 0.078, 0.114)' : 'vec3(0.07, 0.08, 0.17)'}, ${night ? 'vec3(0.004, 0.035, 0.059)' : 'vec3(0.008, 0.012, 0.035)'},
    smoothstep(0.0, 1.0, -plateImg.y / (IMG.y * 0.7)));
  col = mix(col, nightCol, night);
  float starMask = max(max(m.r, night), (1.0 - uDusk) * (1.0 - m.b * (1.0 - ext)));

  // Mist breathing in the valley, drifting slowly to the left.
  float valley = smoothstep(560.0, 640.0, plateImg.y) * smoothstep(800.0, 690.0, plateImg.y) * m.b;
  float mist = fb(plateImg * vec2(0.006, 0.02) + vec2(uTime * 0.025, 0.0));
  // (none of it, nor the glints and the lights below, where its land gave way to its sky)
  float keep = 1.0 - ext;
  col = mix(col, ${night ? 'vec3(0.08, 0.2, 0.23)' : 'vec3(0.78, 0.7, 0.72)'}, valley * smoothstep(0.45, 0.85, mist) * ${night ? '0.1' : '0.28'} * keep);

  // The sea glints.
  float glint = smoothstep(0.93, 1.0, n2(plateImg * vec2(0.22, 1.1) + vec2(uTime * 0.5, uTime * 0.12)));
  col += max(m.g, seaA) * glint * vec3(1.0, 0.85, 0.65) * ${night ? '0.12' : '0.8'} * keep;

  // The base's lights: red beacons on the towers blink, the lamps glow.
  for (int i = 0; i < ${lights}; i++) {
    vec4 L = uLights[i];
    float d = length(landImg - L.xy) / L.w;
    float on = L.z < 0.0 ? 0.55 : (sin(uTime * 2.4 + L.z * 6.283) > 0.2 ? 1.0 : 0.08);
    vec3 c = L.z < 0.0 ? vec3(1.0, 0.78, 0.45) : vec3(1.0, 0.22, 0.12);
    col += c * on * (exp(-d * d * 0.35) * 0.9 + exp(-d * 0.35) * 0.12) * ${glow.toFixed(2)} * keep;
  }

  // The Sun sets for good: as the dusk goes out its column of glow takes the sky beside it.
  float sunGone = (1.0 - uDusk) * (1.0 - m.b) * exp(-pow((pc.x - 737.0) / 85.0, 2.0)) * smoothstep(180.0, 360.0, pc.y);
  if (sunGone > 0.001) {
    vec3 beside = texture2D(uBg, tex(clamp(pc + vec2(230.0, 0.0), vec2(1.0), IMG - 1.0))).rgb;
    col = mix(col, beside, sunGone);
  }

  // From the dusk to the night: the sunset's clouds lose their light, the blue deepens.
  float lumD = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(0.012, 0.022, 0.06) + lumD * vec3(0.2, 0.28, 0.52), col, uDusk);

  // The real sky: stars, meteors and satellites, where the painted sky is dark.
  vec3 stars = texture2D(uStars, gl_FragCoord.xy / uRes).rgb;
  // ... and they twinkle.
  float tw = 0.65 + 0.7 * n2(gl_FragCoord.xy * 0.35 + vec2(uTime * 2.3, uTime * 1.7));
  col += pow(clamp(stars, 0.0, 1.0), vec3(1.0 / 2.2)) * starMask * tw;

  // The vignette, the grain and the colour are the finish's, once, over everything (FINISH).
  gl_FragColor = vec4(col, 1.0);
}`;

/**
 * The finish, once, after everything is composed (Astra, 15/12/2026): one colour correction (the
 * coast warmed towards the dusk at B), a soft vignette and one fine grain.
 */
const FINISH = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime, uDip;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 col = texture2D(uTex, gl_FragCoord.xy / uRes).rgb;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  vec2 c = gl_FragCoord.xy / uRes - 0.5;
  col *= mix(1.0, 0.7, smoothstep(0.3, 0.85, length(c * vec2(uRes.x / uRes.y, 1.0)) / max(uRes.x / uRes.y, 1.0) * 1.3));
  col += (h1(gl_FragCoord.xy + fract(uTime * 7.0)) - 0.5) * 0.03;
  // The dip to black at the cut to the launch.
  col *= 1.0 - uDip;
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
  /**
   * The picture shows the progress last set: not held back for want of layers, nor still playing
   * on towards it after they came (`onArrive` in mountStart says when it gets there).
   */
  arrived(): boolean;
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
  onArrive?: () => void,
): StartScreen | null {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-painted]');
  if (!canvas) return null;
  try {
    return start(root, canvas, drive, onFirstFrame, onSlow, onArrive);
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
  onArrive?: () => void,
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
  /** Its heading at the first frame: the lens tilting down to the coast turns it from there. */
  const skyRest = skyCamera.quaternion.clone();
  const skyTurn = new THREE.Quaternion();
  const skyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const skyTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  /** The plateau, the coast and the front, composed here; then the finish puts it on screen. */
  const composed = new THREE.WebGLRenderTarget(1, 1);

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

  /**
   * An image into `t`, tried again twice when the network drops it (a reset connection, a
   * flaky mobile link): before, one failed request left the scene on its waiting plate for
   * good. Past that the stills take over (onSlow), as without WebGL.
   */
  const images = new THREE.ImageLoader();
  /**
   * The stills took over for good (a layer that never came, or too slow a machine): from then on
   * this mount draws nothing and never marks the scene caught again, or it would hide the stills
   * while the canvas stays hidden under data-still, a black screen.
   */
  let gaveUp = false;
  const handOver = (): void => {
    if (gaveUp || disposed) return;
    gaveUp = true;
    cancelAnimationFrame(raf);
    raf = 0;
    onSlow?.();
  };
  const giveUp = (): void => {
    handOver();
  };
  const loadInto = (t: THREE.Texture, url: string, done: () => void, tries = 3): void => {
    images.load(
      url,
      (img) => {
        if (disposed) return;
        t.image = img;
        t.needsUpdate = true;
        done();
      },
      undefined,
      () => {
        if (disposed) return;
        if (tries > 1) setTimeout(() => loadInto(t, url, done, tries - 1), 700);
        else giveUp();
      },
    );
  };
  let pending = (HERO_3D ? 5 : 4) + (P.sea ? 3 : 0);
  const load = (name: string, alpha: boolean, ext = 'webp'): THREE.Texture => {
    const t = new THREE.Texture();
    loadInto(t, `${P.dir}/${name}.${ext}`, () => {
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
    uHeroExp: { value: num('hexp', NIGHT.exposure) },
    uPaint: { value: num('hpaint', 1) },
    uOnlyHero: { value: SILHOUETTE ? 1 : 0 },
    uHeroRes: { value: hero3D.size },
    uFeet: { value: new THREE.Vector2(P.heroX, IH) },
    // The path (src/start/front.ts), off until the visitor walks past the lip.
    // The plateau behind the coast.
    uSkyOnly: { value: 0 },
    uDusk: { value: 1 },
    uHorizonY: { value: 0 },
    uFgA: { value: 1 },
  };
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAGMENT(P.lights.length, P.night, P.glow),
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
  const finishU = {
    uTex: { value: composed.texture },
    uRes: uniforms.uRes,
    uTime: uniforms.uTime,
    uDip: { value: 0 },
  };
  const finishQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FINISH,
      uniforms: finishU,
      depthTest: false,
      depthWrite: false,
    }),
  );
  finishQuad.frustumCulled = false;
  const finishScene = new THREE.Scene();
  finishScene.add(finishQuad);
  /** The coast and its launch, through the traveller's lens (src/start/coast3d.ts). */
  const coast3d = createCoast3D();

  // The launch's layers (Astra's, 14/12/2026 and 15/12/2026): only the shape of screen at hand,
  // and only once the visitor has walked to the lip; the coast, the path, the pad and the rocket
  // first, then the ignition (the light atlas and the steam's noise volume). One that fails to
  // load hands the scene to the stills.
  const launch = { asked: false, shape: '', path: false, fire: false };
  const launchTex = (name: string, onLoad: () => void): THREE.Texture => {
    const t = new THREE.Texture();
    loadInto(t, `/models/start/launch/${name}.webp`, () => {
      // Upload it now, while the picture still holds the last step it can draw.
      renderer.initTexture(t);
      onLoad();
    });
    t.colorSpace = THREE.NoColorSpace;
    t.premultiplyAlpha = true;
    t.anisotropy = 4;
    // The light atlas (the jet): soft gradients side by side, read eight texels inside its
    // cell (coast3d.ts), so the first mips do not bleed and the jet does not alias.

    return t;
  };
  const askLaunch = (): void => {
    const shape = tallShape ? 'tall' : 'wide';
    if (launch.asked && launch.shape === shape) return;
    launch.asked = true;
    launch.shape = shape;
    launch.path = launch.fire = false;
    const first = [`coast-${shape}`, 'pad', 'rocket'];
    let left = first.length;
    const [coast, pad, rocket] = first.map((n) =>
      launchTex(n, () => {
        if (--left > 0 || launch.shape !== shape || disposed) return;
        const base = {
          coast: coast as THREE.Texture,
          pad: pad as THREE.Texture,
          rocket: rocket as THREE.Texture,
        };
        coast3d.setTextures(base);
        launch.path = true;
        dirty = true;
        kick();
        let light: THREE.Texture | null = null;
        let vapor: THREE.Data3DTexture | null = null;
        const both = (): void => {
          if (!light || !vapor || launch.shape !== shape || disposed) return;
          coast3d.setTextures({ ...base, light, vapor });
          launch.fire = true;
          dirty = true;
          kick();
        };
        const atlas = launchTex('light', () => {
          light = atlas;
          both();
        });
        const volume = (tries: number): void => {
          loadVolume('/models/start/launch/vapor-32.webp').then(
            (v) => {
              if (disposed) return;
              renderer.initTexture(v);
              vapor = v;
              both();
            },
            () => {
              if (tries > 1) setTimeout(() => volume(tries - 1), 700);
              else giveUp();
            },
          );
        };
        volume(3);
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
  /**
   * The progress the picture shows. A step whose layers are still loading holds where it can
   * draw; once they come, it plays on from there at the step's own pace, never all at once.
   */
  let shownP = 0;
  let lag = false;
  let lastStep = 0;
  /** The picture showed the progress last set, at the last frame. */
  let arrivedAt = true;
  let tallShape = false;
  /** The screen as launch.ts reads it, in device px, set on each resize. */
  const geom: Screen = { w: 1, h: 1, base: [0, 0], below: 0 };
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
    composed.setSize(W, H);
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
    coast3d.setSize(W, H, tall);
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
    const f = compose(now);
    skyLife.update(reduced ? 4 : t, skyCamera);
    sky.follow(skyCamera);
    if (HERO_3D) {
      turn.step();
      hero3D.setSpin(turn.angle);
      hero3D.render(reduced ? 4 : t, eased, k);
    }
    if (SILHOUETTE) {
      // Only the traveller, on a clear canvas.
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.autoClear = false;
      renderer.render(frontScene, camera);
      renderer.autoClear = true;
      return;
    }
    // The plateau, always (its sky stays behind the coast until the flight out); then either him
    // and the leaves or, after the cut, the launch through the traveller's lens; then the
    // finish, once, over all of it.
    renderer.setRenderTarget(skyTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(skyScene, skyCamera);
    renderer.setRenderTarget(composed);
    renderer.render(scene, camera);
    // After the cut the launch, before it him and the plateau's foreground: never both.
    if (launchOn)
      coast3d.draw(renderer, composed, f, shotFor(geom.w / geom.h), uniforms.uFlow.value);
    else {
      renderer.setRenderTarget(composed);
      renderer.autoClear = false;
      renderer.render(frontScene, camera);
      renderer.autoClear = true;
    }
    renderer.setRenderTarget(null);
    renderer.render(finishScene, camera);
  };
  /** Each step's pace when the picture plays on after waiting for its layers (per ms). */
  const paceAt = (p: number): number => {
    const step = START_AUTOPILOT.find((a) => p < a.to - 1e-6) ?? START_AUTOPILOT[1];
    return (step.to - step.from) / step.ms;
  };
  /**
   * The progress the picture shows, `now`: with the scroll when every layer is there; held on
   * the last step it can draw while the next one's layers load, and then playing on from that
   * point at the step's own pace (no catching up in one frame). More than a step behind, the
   * stills cover it (data-caught off) and it goes straight to the scroll once it can.
   */
  const showAt = (now: number, cap: number): number => {
    const dt = lastStep ? Math.min(100, now - lastStep) : 0;
    lastStep = now;
    const tgt = Math.min(progress, cap);
    if (progress <= shownP + 1e-6) {
      shownP = progress;
      lag = false;
    } else if (lag) {
      if (progress - shownP > BASE + 1e-6) {
        shownP = tgt;
        lag = progress > cap;
      } else if (shownP < tgt) shownP = Math.min(tgt, shownP + dt * paceAt(shownP));
      if (shownP >= progress - 1e-6) {
        shownP = progress;
        lag = false;
      }
    } else if (progress > cap) {
      lag = drawn && caught && progress - cap <= BASE + 1e-6;
      shownP = cap;
    } else shownP = progress;
    caught = progress - shownP <= (lag ? BASE + 1e-6 : 1e-6);
    const there = !lag && Math.abs(shownP - progress) < 1e-6;
    const came = there && !arrivedAt;
    arrivedAt = there;
    if (came) onArrive?.();
    return shownP;
  };
  /** The launch is on the screen (past the cut), as last composed. */
  let launchOn = false;
  /**
   * The picture at the progress as set (launch.ts), into the uniforms. Until a step's layers are
   * decoded the picture holds the last point it can draw: him gone, just before the cut, then
   * the base without its flame.
   */
  const compose = (now: number): LaunchFrame => {
    // With reduced motion the stills stand for each stop (Start.astro): no layers to fetch.
    if (progress > 0 && !SILHOUETTE && !reduced) askLaunch();
    const cap = !launch.path ? holdFor(shotFor(geom.w / geom.h)) : !launch.fire ? BASE : LIFT;
    const p = showAt(now, cap);
    const out = p >= LIFT ? outward : 0;
    const sh = shotFor(geom.w / geom.h);
    const f = launchFrame(p, out, geom, drive, sh);
    hero3D.setLaunch(f.walk, f.ledge);
    launchOn = launch.path && f.on;
    const on = launchOn ? 1 : 0;
    // Behind the base, the plateau's sky: its base on the coast's.
    const k = on ? f.plate.k : 1;
    const [bx, by] = geom.base;
    const dx = on ? f.plate.dx : 0;
    const dy = on ? f.plate.dy : 0;
    uniforms.uLand.value.set(
      landBase.x + dx + (bx - landBase.x) * (1 - k),
      landBase.y + dy + (by - landBase.y) * (1 - k),
      landBase.z * k,
      landBase.w,
    );
    // The real stars are the same sky: turned and closed on with the painting.
    const fSky = geom.h / 2 / Math.tan((25 * Math.PI) / 180);
    skyEuler.set(Math.atan(dy / fSky), Math.atan(dx / fSky), 0);
    skyCamera.quaternion.copy(skyRest).multiply(skyTurn.setFromEuler(skyEuler));
    const fov = (2 * Math.atan(Math.tan((25 * Math.PI) / 180) / k) * 180) / Math.PI;
    if (Math.abs(skyCamera.fov - fov) > 1e-4) {
      skyCamera.fov = fov;
      skyCamera.updateProjectionMatrix();
    }
    uniforms.uSkyOnly.value = on;
    uniforms.uDusk.value = on ? f.dusk : 1;
    uniforms.uHorizonY.value = f.horizon;
    finishU.uDip.value = reduced ? 0 : f.dip;
    uniforms.uFgA.value = f.fg;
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
    if (gaveUp) return;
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
        if (slow && !still) handOver();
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
    if (gaveUp) return;
    root.toggleAttribute('data-caught', caught);
    if (settled() || slow) return;
    raf = requestAnimationFrame(frame);
  };
  if (HERO_3D)
    hero3D.load(
      uniforms.uBg.value,
      () => {
        pending--;
        if (!still && location.pathname.startsWith('/lab')) clipBar(hero3D);
      },
      giveUp,
    );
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
      [scene, camera, composed],
      // The front pass (the path and him) and the coast's; their own layers wait for their step.
      [frontScene, camera, composed],
      ...coast3d.scenes().map(([s, c]): View => [s, c, composed]),
      [finishScene, camera, null],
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
      composed.dispose();
      coast3d.dispose();
      hero3D.target.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
    arrived() {
      return arrivedAt && Math.abs(shownP - progress) < 1e-6;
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
    if (v instanceof THREE.Texture && !v.isRenderTargetTexture && v.image && v.version > 0)
      found.add(v);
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
 * The coastal night's light on the traveller (Astra, 15/12/2026). Colours in sRGB hex; `at` is
 * where a light comes from, metres from his chest (x right, y up, z towards the camera).
 */
const NIGHT = {
  sky: { color: 0x9c8fb8, ground: 0x3c2a1a, intensity: 0.35 },
  key: { color: 0xffa864, intensity: 9, at: [6, 1.2, -10] as const },
  fill: { color: 0x8f9cd6, intensity: 0.62 },
  bounce: { color: 0xc98a52, intensity: 0.5 },
  rim: { color: 0xffc48a, intensity: 6, at: [6, 2.5, -3] as const },
  /** The environment (the night painting) on the suit and in the visor, and the hero's exposure. */
  env: 0.14,
  exposure: 0.65,
  /** The base's lights in the visor: colour (#FFE1A0 core), strength and how tight the spot is. */
  glint: { color: [1, 0.88, 0.63] as const, strength: 1.2, power: 2000 },
};

/** Where the base is from his eyes: the painting's base, as the hero camera sees it (view space). */
const BASE_DIR = ((): THREE.Vector3 => {
  const t = Math.tan((30 * Math.PI) / 360);
  return new THREE.Vector3(
    ((2 * 1170) / IW - 1) * t * (IW / IH),
    (1 - (2 * BASE_Y) / IH) * t,
    -1,
  ).normalize();
})();

/**
 * The base's lights as a small spot in his visor: a tight reflection, on the visor only, of a
 * light where the base is (no light on the rest of him, no pass). Its strength follows where his
 * head looks: full while the visor turns towards the base, gone once he looks to his left.
 */
function visorGlint() {
  const uGlint = { value: 0 };
  const uGlintDir = { value: BASE_DIR.clone() };
  const fwd = new THREE.Vector3();
  const q = new THREE.Quaternion();
  return {
    on(m: THREE.MeshStandardMaterial): void {
      const before = m.onBeforeCompile;
      m.onBeforeCompile = (shader, r) => {
        before.call(m, shader, r);
        shader.uniforms['uGlint'] = uGlint;
        shader.uniforms['uGlintDir'] = uGlintDir;
        const [cr, cg, cb] = NIGHT.glint.color;
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float uGlint;\nuniform vec3 uGlintDir;',
          )
          .replace(
            '#include <opaque_fragment>',
            `{
  vec3 rv = reflect(normalize(-vViewPosition), normalize(normal));
  float g = pow(max(dot(rv, uGlintDir), 0.0), ${NIGHT.glint.power.toFixed(1)});
  outgoingLight += vec3(${cr.toFixed(3)}, ${cg.toFixed(3)}, ${cb.toFixed(3)}) * g * uGlint;
}
#include <opaque_fragment>`,
          );
      };
      m.needsUpdate = true;
    },
    /** From the head's (or chest's) facing: its forward axis, against the way to the base. */
    aim(head: THREE.Object3D): void {
      head.getWorldQuaternion(q);
      // The Mixamo bones look down their z axis.
      fwd.set(0, 0, 1).applyQuaternion(q);
      fwd.y = 0;
      fwd.normalize();
      // To the camera's right is the base; his left is the screen's left (x < 0).
      const toBase = fwd.x;
      uGlint.value = num('glint', NIGHT.glint.strength) * smoothstep(-0.15, 0.35, toBase);
    },
  };
}

const smoothstep = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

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
  /** The ledge's opacity (it goes with him at the cut). */
  let ledgeA = 1;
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
  /** His Mixamo bones by name (without the prefix), for the turn on his feet. */
  const bones = new Map<string, THREE.Object3D>();
  /** Where his feet stand in his own frame, measured on the model once it is fitted. */
  let stance: Stance = STANCE;
  const restPose = new Map<THREE.Object3D, [THREE.Vector3, THREE.Quaternion]>();
  /** The traveller turned by the visitor (radians), on top of his set turn. */
  let model3: THREE.Object3D | null = null;
  let spin = 0;
  const euler = new THREE.Euler();

  // The coastal night (Astra, 15/12/2026): a cool sky all round and a cold fill, enough for the
  // suit to keep its weave and volume; an amber key low behind him on the base's side; a warm rim
  // that cuts him out of the night. The brightest light is kept for the ignition.
  const sun = new THREE.DirectionalLight(NIGHT.key.color, num('sun', NIGHT.key.intensity));
  const fill = new THREE.DirectionalLight(NIGHT.fill.color, num('fill', NIGHT.fill.intensity));
  const bounce = new THREE.DirectionalLight(NIGHT.bounce.color, NIGHT.bounce.intensity);
  const rim = new THREE.DirectionalLight(NIGHT.rim.color, num('rim', NIGHT.rim.intensity));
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
  scene.add(
    new THREE.HemisphereLight(NIGHT.sky.color, NIGHT.sky.ground, num('hemi', NIGHT.sky.intensity)),
  );
  /** The base in his visor: how much of it there is, by where his head looks (0 to 1). */
  const glint = visorGlint();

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
    /** His model, tried again twice if the network drops it; `failed` past that. */
    load(plate: THREE.Texture, done: () => void, failed?: () => void, tries = 3): void {
      new GLTFLoader().load(
        `/models/${MODEL}.glb`,
        (gltf) => {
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
              if (m.name.includes('Visor')) glint.on(m);
            }
            // What turns towards the visitor: the head, or in the Mixamo suit (whose helmet is fixed to
            // the torso, as a real one is) the upper chest.
            if (o.name === 'head' || o.name === 'mixamorigSpine2') head = o;
            if (o.name.startsWith('mixamorig')) bones.set(o.name.slice(9), o);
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
          // Where he stands at the lip, his back to us: the painting's px (the extended frame's).
          stance = measureStance(model, bones) ?? STANCE;
          // Their pose as loaded: what the turn on his feet changes is set back each frame, so a
          // bone no clip moves does not keep turning.
          for (const b of bones.values())
            restPose.set(b, [b.position.clone(), b.quaternion.clone()]);
          // The key from the base's side, behind him, a little right, low; the fill from the
          // camera's side, high on the left; a warm bounce from the rock under him; the rim.
          const at = new THREE.Vector3(x, feet * dt + h * 0.6, -d);
          sun.position
            .copy(at)
            .add(
              new THREE.Vector3(
                num('sunx', NIGHT.key.at[0]),
                num('suny', NIGHT.key.at[1]),
                NIGHT.key.at[2],
              ),
            );
          sun.target.position.copy(at);
          fill.position.copy(at).add(new THREE.Vector3(-5, 4, 6));
          fill.target.position.copy(at);
          bounce.position.copy(at).add(new THREE.Vector3(1, -6, 3));
          bounce.target.position.copy(at);
          rim.position.copy(at).add(new THREE.Vector3(...NIGHT.rim.at));
          rim.target.position.copy(at);
          // The ground he stands on: a ledge that ends a few metres behind him. Earth and
          // stones only: the plants are the painted foreground's (front.ts).
          ground = createLedge(
            new THREE.Vector3(x, feet * dt, -d),
            new THREE.Vector3(
              num('sunx', NIGHT.key.at[0]),
              num('suny', NIGHT.key.at[1]),
              NIGHT.key.at[2],
            ),
            false,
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
              scene.environmentIntensity = num('env', NIGHT.env);
              pmrem.dispose();
              done();
            });
          };
          setTimeout(withEnv);
        },
        undefined,
        () => {
          if (renderer.getContext().isContextLost()) return;
          if (tries > 1) setTimeout(() => this.load(plate, done, failed, tries - 1), 700);
          else failed?.();
        },
      );
    },
    /** Where he is on his way out of the frame (0 to 1, walk.ts), and the ledge under him. */
    setLaunch(walk: number, ledge: number): void {
      walkP = Math.min(1, Math.max(0, walk));
      ledgeA = ledge;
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
      let pose: WalkPose | null = null;
      if (model3) {
        // He turns to face the tower on his feet, then walks straight ahead (src/start/walk.ts).
        pose = walkPose(walkP, num('ry', 0.85) + spin, stance);
        turned = pose.turned;
        model3.rotation.y = pose.ry;
        pivot.position.x = homeX + pose.dx;
        pivot.position.z = homeZ + pose.dz;
        stride(pose.dist, walkP > 0 ? pose.stride : -1);
      }
      if (head && headRest) head.quaternion.copy(headRest);
      for (const [b, [p, q]] of restPose) {
        b.position.copy(p);
        b.quaternion.copy(q);
      }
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
      // The turn on his feet: gaze and shoulders ahead of the hips, his weight over the foot
      // that holds, his legs reaching for the planted feet.
      if (model3 && pose && walkP > 0)
        turnOnFeet(model3, bones, pose, num('ry', 0.85) + spin, homeX, homeZ);
      // The base in the visor, from where his head looks: it slides as he turns, and goes once
      // he looks to his left, away from it.
      if (head) glint.aim(head as THREE.Object3D);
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

const UP = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();

/** Where his feet stand in his own frame (m, x to his left, z ahead), from the fitted model. */
function measureStance(model: THREE.Object3D, bones: Map<string, THREE.Object3D>): Stance | null {
  const l = bones.get('LeftFoot');
  const r = bones.get('RightFoot');
  if (!l || !r) return null;
  model.updateMatrixWorld(true);
  const at = (b: THREE.Object3D): [number, number] => {
    const p = model.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
    const s = model.scale.x || 1;
    return [p.x * s, p.z * s];
  };
  return { left: at(l), right: at(r) };
}

/** Turn a bone about the world's up by `angle` (radians), after what its clip set. */
function yawBone(b: THREE.Object3D | undefined, angle: number): void {
  if (!b || Math.abs(angle) < 1e-5) return;
  b.getWorldQuaternion(tmpQ).invert();
  tmpV.copy(UP).applyQuaternion(tmpQ);
  b.quaternion.multiply(tmpQ2.setFromAxisAngle(tmpV, angle));
  b.updateMatrixWorld(true);
}

/**
 * Two-bone IK (hip, knee, ankle): the ankle reaches `target` (world), the knee bending in the
 * plane it already bends in, so the suit's folds stay where they are.
 */
function reach(
  up: THREE.Object3D,
  mid: THREE.Object3D,
  end: THREE.Object3D,
  target: THREE.Vector3,
  forward: THREE.Vector3,
): void {
  const a = up.getWorldPosition(new THREE.Vector3());
  const b = mid.getWorldPosition(new THREE.Vector3());
  const c = end.getWorldPosition(new THREE.Vector3());
  const lab = b.distanceTo(a);
  const lcb = c.distanceTo(b);
  const lat = Math.min(Math.max(target.distanceTo(a), 1e-4), lab + lcb - 1e-4);
  const ang = (u: THREE.Vector3, v: THREE.Vector3): number =>
    Math.acos(Math.min(1, Math.max(-1, u.clone().normalize().dot(v.clone().normalize()))));
  const ac = c.clone().sub(a);
  const ab = b.clone().sub(a);
  const ba = a.clone().sub(b);
  const bc = c.clone().sub(b);
  const at = target.clone().sub(a);
  const acAb0 = ang(ac, ab);
  const baBc0 = ang(ba, bc);
  const acAt0 = ang(ac, at);
  const cos = (x: number): number => Math.acos(Math.min(1, Math.max(-1, x)));
  const acAb1 = cos((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat));
  const baBc1 = cos((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb));
  // The bend's axis: the knee's own, or (a straight leg) across his forward.
  let axis0 = ac.clone().cross(ab);
  if (axis0.lengthSq() < 1e-8) axis0 = ac.clone().cross(forward);
  axis0.normalize();
  const axis1 = ac.clone().cross(at);
  const aInv = up.getWorldQuaternion(new THREE.Quaternion()).invert();
  const bInv = mid.getWorldQuaternion(new THREE.Quaternion()).invert();
  const r0 = new THREE.Quaternion().setFromAxisAngle(
    axis0.clone().applyQuaternion(aInv),
    acAb1 - acAb0,
  );
  const r1 = new THREE.Quaternion().setFromAxisAngle(
    axis0.clone().applyQuaternion(bInv),
    baBc1 - baBc0,
  );
  up.quaternion.multiply(r0);
  if (axis1.lengthSq() > 1e-10) {
    up.quaternion.multiply(
      new THREE.Quaternion().setFromAxisAngle(axis1.normalize().applyQuaternion(aInv), acAt0),
    );
  }
  mid.quaternion.multiply(r1);
  up.updateMatrixWorld(true);
}

/**
 * The turn on his feet (walk.ts): his gaze (the helmet, fixed to the chest) and shoulders turn
 * ahead of his hips, his weight goes over the foot that holds, and his legs reach for the feet
 * the pose plants, so the planted one never slides. Applied after the clips, every frame.
 */
function turnOnFeet(
  model: THREE.Object3D,
  bones: Map<string, THREE.Object3D>,
  pose: WalkPose,
  rest: number,
  homeX: number,
  homeZ: number,
): void {
  const turnBy = Math.atan2(Math.sin(HEADING - rest), Math.cos(HEADING - rest));
  const hipsShare = pose.turned;
  model.updateMatrixWorld(true);
  // Gaze first, the shoulders 120 ms later, the hips with the feet. Never more than about 60
  // degrees of twist between them.
  const lim = (x: number): number => Math.max(-1.05, Math.min(1.05, x));
  const twist = lim(turnBy * (pose.chest - hipsShare));
  yawBone(bones.get('Spine'), twist * 0.45);
  yawBone(bones.get('Spine1'), twist * 0.55);
  yawBone(bones.get('Spine2'), lim(turnBy * (pose.look - pose.chest)));

  const hold = pose.feet.hold;
  if (hold <= 0.001) return;
  const hips = bones.get('Hips');
  const left = [bones.get('LeftUpLeg'), bones.get('LeftLeg'), bones.get('LeftFoot')];
  const right = [bones.get('RightUpLeg'), bones.get('RightLeg'), bones.get('RightFoot')];
  // His weight over the foot that holds: the hips a few cm that way, and a little lower.
  if (hips?.parent) {
    const side = new THREE.Vector3(Math.cos(pose.ry), 0, -Math.sin(pose.ry));
    const p = hips.getWorldPosition(new THREE.Vector3());
    p.addScaledVector(side, 0.045 * pose.weight * hold);
    p.y -= 0.012 * Math.abs(pose.weight) * hold;
    hips.position.copy(hips.parent.worldToLocal(p));
    hips.updateMatrixWorld(true);
  }
  const forward = new THREE.Vector3(Math.sin(pose.ry), 0, Math.cos(pose.ry));
  const legs: [
    THREE.Object3D | undefined,
    THREE.Object3D | undefined,
    THREE.Object3D | undefined,
    (typeof pose.feet)['left'],
  ][] = [
    [left[0], left[1], left[2], pose.feet.left],
    [right[0], right[1], right[2], pose.feet.right],
  ];
  for (const [up, mid, end, f] of legs) {
    if (!up || !mid || !end) continue;
    const now = end.getWorldPosition(new THREE.Vector3());
    // The clip's own ankle height over the ground, plus the swing's lift.
    const goal = new THREE.Vector3(homeX + f.x, now.y + f.lift, homeZ + f.z);
    const target = now.clone().lerp(goal, hold);
    const was = end.getWorldQuaternion(new THREE.Quaternion());
    reach(up, mid, end, target, forward);
    // The foot keeps its heading on the ground (the planted one does not twist with the hips).
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, (f.ry - pose.ry) * hold);
    const want = turn.multiply(was);
    const parent = end.parent?.getWorldQuaternion(new THREE.Quaternion()).invert();
    if (parent) end.quaternion.copy(parent.multiply(want));
    end.updateMatrixWorld(true);
  }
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
