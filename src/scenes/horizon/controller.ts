/**
 * Horizon controller. Scroll (the scene's progress) drives the camera, the copy and the fall,
 * all from the same value, so the picture and the words never part;
 * a render loop draws the shader and the lens flare only while the layer is visible. The
 * shaders live only while the scene owns the page's one WebGL context (onBuild, onFree).
 * They start on the first sign of a visitor (pointer, touch, scroll or key) so the text
 * paints first, and quality drops on its own when frames run slow (under 50 fps).
 *
 * Two full-screen programs, the departure and the black hole, swap by the scene's progress:
 * each frame runs one of them, never both (shader.ts).
 */
import { brightView } from '../../components/header-view';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import type { SceneController } from '../registry';
import {
  atQ,
  ARRIVE_END,
  MOUTH_AT,
  GLOW_Q,
  HORIZON_STOPS,
  PASSAGE_AT,
  TUNNEL_END,
  ORBIT_Q,
  CALM_END,
  DESCENT_Q,
  PLANET_END,
} from './beats';
import {
  beatAt,
  horizonFrame,
  passageLine,
  pointLeft,
  type HorizonFrame,
  TITLE_FADES,
  TITLE_LEAVES,
} from './frame';
import { softwareGl } from '../software-gl';
import {
  cabinAt,
  dustAt,
  HOLE_UNTIL,
  isTall,
  reflectAt,
  shadowCover,
  tesseractPose,
} from '../passage/pose';
import { drawCabin } from '../passage/cabin';
import { createSpray } from '../passage/spray';
import { chaseExposure, DARK, flowAt, planT, SWAP_DOWN, SWAP_UP } from '../passage/timing';
import { adopt, park, worldModule } from '../passage/session';
import { createCue, onStop } from '../passage/cue';
import { T } from '../passage/stops';
import { createStills, fadeMs } from '../the-fall/stills';
import type { Frame, World } from '../the-fall/world';
import { onboardLayer } from './onboard';
import {
  hullShot,
  hullShows,
  onHull,
  passAt,
  passCover,
  passInShip,
  toShip,
  toWorld,
} from './hull';
import { createHullRenderer } from './hull-gl';
import { createFlare } from './flare';
import {
  departureFragment,
  HOLE_FRAGMENT,
  LAYER_SAMPLERS,
  SKY_UNIT,
  UNIFORMS,
  VERTEX,
} from './shader';
import { loadTunnelLayers } from './layers';
import { createFixedQuality, createQualityControl, FLOOR, type Quality } from './quality';
import { TEST_HOOKS, testHooks } from '../../testing/hooks';
import { advanceClocks, startClocks } from './clock';
import { createStarfield } from './starfield';
import { drawShip, ringPhase } from '../ship';
import {
  add,
  basis,
  CUT_AT,
  dot,
  lowSun,
  CABIN,
  FLAT,
  FLY_OUT,
  flyOut,
  wormDir,
  fwOf,
  isPortrait,
  lerp3,
  norm,
  saturnGain,
  saturnPose,
  scale,
  shipAtProgress,
  shotAt,
  smooth,
  SUN,
  type V3,
} from './saturn';
import { mouthFor, wormAt, wormSpot } from './worm';

/** From here to the scene's end the disk runs behind the header (see `bright` below). */
const DISK_BEHIND_HEADER = atQ((ARRIVE_END + (DESCENT_Q[0] ?? ORBIT_Q)) / 2);

type Uniform = (typeof UNIFORMS)[number];

const ease = (t: number): number => t * t * (3 - 2 * t);

/** The camera flying past the planet, and where the star lands on screen. */
export interface SaturnView {
  /** The camera's exposure for the stars, 0 (a bright planet fills the frame) to 1. */
  exposure: number;
  /** How close we are, 0 to 1: closer shows finer detail. */
  detail: number;
  pos: V3;
  fw: V3;
  rt: V3;
  up: V3;
  fov: number;
  /** The star in screen units (fractions of the height), and how much of it shows. */
  sun: { x: number; y: number; seen: number };
  /** Where the Sun is, for the light. */
  light: V3;
  /** The lens flare's scale: 1 with the film's lens, smaller with a wider one. */
  unit: number;
  /** Exposure for the planet and for the rings, and the light: 0 the film's backlit
   * crescent, 1 the close takes' falloff. */
  gain: [number, number, number];
}

/** The film's lens in the first view, the lens flare's reference size. */
const FILM_FOV = 0.7;

/**
 * The camera operator on board, for the way out to the wormhole: the ship's position is the
 * flight's, but the operator pans and zooms on their own, smoothly and a little late, like a
 * documentary. Up to there the takes are framed exactly (saturn.ts): the engine's glide already
 * eases each gesture, and a lag would put the cut somewhere else at each speed.
 */
export interface Operator {
  fw: V3;
  fov: number;
  ready: boolean;
  shot: number;
}

/** How much of the Sun shows from pos: 0 behind the planet, 0.35 through the rings, else 1. */
const sunCover = (pos: V3): number => {
  const sun = SUN;
  const ps: V3 = [pos[0], pos[1] / FLAT, pos[2]];
  const ss: V3 = [sun[0], sun[1] / FLAT, sun[2]];
  const aa = dot(ss, ss);
  const bb = dot(ps, ss);
  const hh = bb * bb - aa * (dot(ps, ps) - 1);
  if (hh > 0 && (-bb - Math.sqrt(hh)) / aa > 0) return 0;
  const tr = -pos[1] / sun[1];
  if (tr > 0) {
    const q = add(pos, scale(sun, tr));
    const rr = Math.hypot(q[0], q[2]);
    if (rr > 1.24 && rr < 2.27) return 0.35;
  }
  return 1;
};

function saturnView(
  f: HorizonFrame,
  aspect: number,
  look: { x: number; y: number },
  op: Operator,
  dt: number,
): SaturnView {
  const phone = isPortrait(aspect);
  const p = f.flight * PLANET_END;
  const flying = p >= FLY_OUT;
  let pos: V3;
  let want: V3;
  let wantFov: number;
  let roll: number;
  let gain = saturnGain(p);
  if (onHull(p)) {
    // On the ring (hull.ts): the sky turns with the camera riding the ship.
    const shot = hullShot(p, aspect);
    const fw = toWorld(shot.frame, shot.fw);
    const rt = toWorld(shot.frame, shot.rt);
    const b0 = basis(fw, 0);
    pos = saturnPose(p, aspect).pos;
    want = fw;
    roll = Math.atan2(dot(rt, b0.up), dot(rt, b0.rt));
    wantFov = shot.fov;
    // The planet and its rings far behind the hull: a faint band, exposed for the lit metal.
    gain = [0.3 * shot.gain, 0.45 * shot.gain, 1];
  } else if (!flying) {
    const key = saturnPose(p, aspect);
    pos = key.pos;
    want = fwOf(key.yaw, key.pitch);
    roll = key.roll;
    wantFov = key.fov;
  } else {
    // The way out, then on through the same sky towards the wormhole: it waits a little above
    // the heading, and the camera turns to face it as it grows (beyond).
    const out = flyOut(p, aspect);
    const { c, last } = out;
    pos = out.pos;
    want = out.fw;
    wantFov = last.fov + ((phone ? 0.78 : 0.52) - last.fov) * c;
    roll = last.roll * (1 - c) - 0.07 * c;
    want = norm(lerp3(want, wormDir(aspect), ease(f.beyond)));
    gain = [0.6 + 0.4 * c, 1.1 - 0.1 * c, 1 - c];
  }
  want = norm(add(want, [look.x * 0.02, look.y * 0.015, 0]));
  const shot = p >= PLANET_END ? 7 : flying ? 6 : shotAt(p);
  if (shot !== op.shot) {
    op.shot = shot;
    op.ready = false;
  }
  // Keep the turn out of the cabin reversible. Lag starts beyond the first wormhole stop.
  const k = op.ready && p >= PLANET_END ? 1 - Math.exp(-dt * 2.2) : 1;
  op.fw = norm(lerp3(op.fw, want, k));
  op.fov += (wantFov - op.fov) * k;
  op.ready = true;
  const fw = op.fw;
  const fov = op.fov;
  const { rt, up } = basis(fw, roll);
  // Where the star lands, and whether the planet or the rings cover it.
  const sun = p < CUT_AT ? SUN : lowSun;
  const depth = dot(sun, fw);
  const seen = p < CUT_AT && depth > 0.05 ? sunCover(pos) : 0;
  // Exposure set for the planet: the larger it looms in frame, the fewer stars show.
  const dist = Math.hypot(pos[0], pos[1], pos[2]);
  const toPlanet = Math.max(0, dot(norm(scale(pos, -1)), fw));
  const looming = (Math.asin(Math.min(1, 1 / dist)) / fov) * toPlanet;
  // With the Sun itself in frame the exposure is short and no star registers.
  const sunX = dot(sun, rt) / Math.max(depth, 1e-3) / fov;
  const sunY = dot(sun, up) / Math.max(depth, 1e-3) / fov;
  const inFrame =
    depth > 0.05 && Math.abs(sunX) < aspect / 2 + 0.05 && Math.abs(sunY) < 0.55 ? seen : 0;
  // Exposed for the lit hull, only the brightest stars register between the spokes.
  const exposure =
    Math.max(0.025, Math.min(1, Math.max(0, 1 - (looming - 0.05) * 3.2)) * (1 - 0.95 * inFrame)) *
    (onHull(p) ? 0.25 : 1);
  return {
    exposure,
    detail: Math.min(1, Math.max(0, (4.6 - dist) / 1.5)),
    pos,
    fw,
    rt,
    up,
    fov,
    sun: { x: sunX, y: sunY, seen },
    light: sun,
    unit: FILM_FOV / fov,
    gain,
  };
}

/**
 * The turn from the black hole's frame to the planet's, for the catalogue's cube map
 * (shader.ts, uSkyRot), column-major: the still sky's camera (shader.ts, FAR_FW, unrolled)
 * looks where the planet's camera looked into the wormhole's mouth, with the same screen axes.
 * So the far side seen through the glass is the planet's own sky, bent, and it keeps one
 * orientation through the tunnel to the black hole and down to its orbit.
 */
const skyTurns = new Map<string, Float32Array>();
function skyTurn(aspect: number): Float32Array {
  const key = aspect.toFixed(2);
  const known = skyTurns.get(key);
  if (known) return known;
  const fh = norm([-0.479, -0.055, 0.876]);
  const rh = norm([fh[2], 0, -fh[0]]);
  const uh: V3 = [
    fh[1] * rh[2] - fh[2] * rh[1],
    fh[2] * rh[0] - fh[0] * rh[2],
    fh[0] * rh[1] - fh[1] * rh[0],
  ];
  const fs = wormDir(aspect);
  const { rt: rs, up: us } = basis(fs, -0.07);
  const m = new Float32Array(9);
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 3; row++) {
      m[col * 3 + row] =
        (rs[row] ?? 0) * (rh[col] ?? 0) +
        (us[row] ?? 0) * (uh[col] ?? 0) +
        (fs[row] ?? 0) * (fh[col] ?? 0);
    }
  }
  skyTurns.set(key, m);
  return m;
}

/** Where the 2D parts of the departure sit, in screen units (fractions of the height). */
export interface Layout {
  phone: boolean;
  saturn: SaturnView;
  /** The wormhole, and once through, the tunnel's mouth. */
  worm: { x: number; y: number; r: number };
  /** The tunnel's frame on screen: its near rim's center and radius. */
  tube: { x: number; y: number; r: number };
  /** The tunnel's far end, in units of the tube's radius from its center. */
  tunnel: { x: number; y: number };
  cockpit: readonly [number, number, number];
}

export function departureLayout(
  f: HorizonFrame,
  aspect: number,
  look: { x: number; y: number },
  op: Operator,
  dt: number,
): Layout {
  const phone = isPortrait(aspect);
  const spot = wormSpot(aspect);
  const mouth = mouthFor(aspect);
  const saturn = saturnView(f, aspect, look, op, dt);
  // The wormhole in the planet's sky, seen through its camera: from the way out on, a tiny
  // bright point. The camera turns to it as it grows, and it drifts aside to its place at the
  // mouth's stop (keyframe 08), clear of the ship. The plunge then carries it to the middle and
  // opens it into the tunnel's mouth.
  const w = wormDir(aspect);
  const z = dot(w, saturn.fw);
  const shows = f.flight * PLANET_END >= FLY_OUT && z > 0.05;
  const seen = {
    x: dot(w, saturn.rt) / Math.max(z, 1e-3) / saturn.fov,
    y: dot(w, saturn.up) / Math.max(z, 1e-3) / saturn.fov,
  };
  const worm = shows
    ? wormAt(seen, spot, mouth, f.approach, ease(f.beyond), f.enter)
    : { x: 100, y: 100, r: 0 };
  // One radial coordinate: the tunnel is drawn in the growing sphere's own frame, its rim at
  // the same share of the sphere as at the mouth, and its far end anchored on the core seen
  // through the glass, moving out to its own place as the border leaves the screen.
  const through = f.enter < 1 && worm.r > 0;
  const k = f.enter;
  return {
    phone,
    saturn,
    worm,
    tunnel: { x: mouth.end[0] * k, y: mouth.end[1] * k },
    tube: through
      ? { x: worm.x, y: worm.y, r: (worm.r * mouth.t) / mouth.r }
      : { x: mouth.x, y: mouth.y, r: mouth.t },
    // The ship's window frame along the bottom: its top edge's height over the bottom, its
    // half width and center (fractions of the height).
    cockpit: phone ? [0.15, 0.16, 0] : [0.085, 0.5, -0.06],
  };
}

interface Renderer {
  readonly gl: WebGLRenderingContext;
  /** The picture's height in rendered pixels. */
  height(): number;
  draw(
    f: HorizonFrame,
    time: number,
    clock: number,
    flow: number,
    lay: Layout,
    flash: number,
    /** How far the tunnel's wall has run, in texture heights (time and progress). */
    tubeV: number,
    /** The page is at rest at a stop: work that would stall a frame can happen now. */
    idle: boolean,
    /** The passage's exposure, shown (eased by real time). */
    gain: number,
  ): boolean;
  /** Let go of what the context holds beyond the programs (the painted layers). */
  dispose(): void;
}

/** A renderer, or null with the context it opened already lost. */
/** The canvas's size in CSS px, kept off the frame loop (no layout reads while drawing). */
type CssSize = Readonly<{ w: number; h: number }>;

function createRenderer(
  canvas: HTMLCanvasElement,
  quality: Quality,
  css: CssSize,
): Renderer | null {
  const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const renderer = buildRenderer(gl, canvas, quality, css);
  if (!renderer) gl.getExtension('WEBGL_lose_context')?.loseContext();
  return renderer;
}

function buildRenderer(
  gl: WebGLRenderingContext,
  canvas: HTMLCanvasElement,
  quality: Quality,
  css: CssSize,
): Renderer | null {
  const compile = (type: number, src: string): WebGLShader | null => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  if (!vs) return null;
  // Both programs are handed to the driver now. Where it compiles in parallel
  // (KHR_parallel_shader_compile) the black hole's is only waited for when first needed;
  // until then the departure program can draw the far-off star on its own.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const link = (src: string): WebGLProgram | null => {
    const fs = compile(gl.FRAGMENT_SHADER, src);
    const program = gl.createProgram();
    if (!fs || !program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    return program;
  };
  // u round the painted tunnel's wall without a seam needs screen-space derivatives.
  const derivatives = gl.getExtension('OES_standard_derivatives') !== null;
  const departure = link(departureFragment(derivatives));
  const holeProgram = link(HOLE_FRAGMENT);
  if (!departure || !gl.getProgramParameter(departure, gl.LINK_STATUS)) return null;
  const locate = (program: WebGLProgram) => ({
    u: Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<
      Uniform,
      WebGLUniformLocation | null
    >,
    loc: gl.getAttribLocation(program, 'p'),
  });
  const programs = new Map<WebGLProgram, ReturnType<typeof locate>>([
    [departure, locate(departure)],
  ]);
  // The painted layers sit on texture units 0 to 2 (layers.ts, in LAYER_SAMPLERS' order), the
  // catalogue's cube map on SKY_UNIT in both programs (a 2D and a cube sampler never share one).
  gl.useProgram(departure);
  LAYER_SAMPLERS.forEach((name, i) => gl.uniform1i(gl.getUniformLocation(departure, name), i));
  gl.uniform1i(gl.getUniformLocation(departure, 'uSky'), SKY_UNIT);
  // Only once the visitor is on the journey (the renderer is built then), never on the landing.
  const layers = loadTunnelLayers(gl);
  /** Drawing with the painted layers: switched on only while the tunnel is off screen. */
  let painted = false;
  /** The black hole's program, once linked; false if it failed. */
  let hole: WebGLProgram | false | null = null;
  const holeReady = (wait: boolean): WebGLProgram | false | null => {
    if (hole !== null || !holeProgram) return hole ?? false;
    if (!wait && parallel && !gl.getProgramParameter(holeProgram, parallel.COMPLETION_STATUS_KHR))
      return null;
    if (!gl.getProgramParameter(holeProgram, gl.LINK_STATUS)) return (hole = false);
    programs.set(holeProgram, locate(holeProgram));
    gl.useProgram(holeProgram);
    gl.uniform1i(gl.getUniformLocation(holeProgram, 'uSky'), SKY_UNIT);
    return (hole = holeProgram);
  };
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  // The real sky (the catalogue loads on its own; procedural stars stand in until then).
  const starfield = createStarfield(gl, '/data/bright-stars.bin');
  // The hull close-up's mesh (hull.ts), built with the rest so no gesture waits on it.
  const hull = createHullRenderer(gl, derivatives);
  /** The catalogue in a cube map, for the bent skies; baked once, the first frame it can be. */
  let sky: WebGLTexture | null = null;
  let skyTried = false;

  const q = quality;

  return {
    gl,
    height: () => canvas.height,
    dispose() {
      layers.dispose();
      hull?.dispose();
      painted = false;
      if (sky) gl.deleteTexture(sky);
      sky = null;
    },
    draw(f, time, clock, flow, lay, flash, tubeV, idle, gain) {
      // The tunnel on screen: from the plunge until the calm has opened onto the still sky.
      const tunnelSeen = f.warp > 0.999 && f.inside > 0 && f.calm < 1;
      if (!tunnelSeen) {
        // One layer a frame, at rest, out of sight: no upload inside a gesture, nothing pops.
        if (idle) layers.upload();
        painted = layers.ready;
      }
      // One program a frame: the black hole's once the departure's sky has gone, and always
      // once it comes into focus (it waits for the link then, rather than show nothing).
      const ready = f.warp < 0.001 || f.focus > 0 ? holeReady(f.focus > 0) : null;
      // The black hole's program would not link: the departure's cannot stand in for it once
      // in focus. Say so, and the scene shows its stills instead.
      if (ready === false && f.focus > 0) return false;
      const program = ready || departure;
      // Past the line the outside is shut: black, nothing to march.
      if (f.s > HOLE_UNTIL || (f.s >= 0 && gain <= 0.0005)) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return true;
      }
      const found = programs.get(program);
      if (!found) return false;
      // Six small draws of points, once: then every bent sky shows the planet's own stars.
      if (!skyTried && starfield?.ready()) {
        skyTried = true;
        sky = starfield.bake(q.scale < 0.7 ? 512 : 1024);
      }
      const { u, loc } = found;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // The planet is cheap to draw: at the departure it gets full resolution, so close up
      // the clouds and the ringlets stay sharp.
      const res = f.warp > 0.999 ? Math.min(1, q.scale + q.bonus) : q.scale;
      const w = Math.max(1, Math.round(css.w * dpr * res));
      const h = Math.max(1, Math.round(css.h * dpr * res));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.uRes, w, h);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uClock, clock);
      gl.uniform1f(u.uDist, f.dist);
      gl.uniform1f(u.uTilt, f.tilt);
      gl.uniform1f(u.uYaw, f.yaw);
      gl.uniform1f(u.uRoll, f.roll);
      gl.uniform1f(u.uFov, f.fov);
      gl.uniform1f(u.uWarp, f.warp);
      gl.uniform1f(u.uSteps, q.steps);
      gl.uniform2f(u.uShift, f.sx, f.sy);
      gl.uniform2f(u.uLook, f.lookX, f.lookY);
      gl.uniform2f(u.uWormC, lay.worm.x, lay.worm.y);
      gl.uniform1f(u.uWormR, lay.worm.r);
      gl.uniform1f(u.uIn, f.inside);
      gl.uniform1f(u.uCabin, f.cabin);
      gl.uniform1f(u.uPhone, Number(lay.phone));
      // Even far away the wormhole shows as a small bright point.
      gl.uniform1f(u.uReveal, 0.4 + 0.6 * f.reveal);
      gl.uniform1f(u.uDawn, f.dawn);
      gl.uniform1f(u.uPlanet, f.planet);
      gl.uniform1f(u.uPan, f.pan);
      const sv = lay.saturn;
      gl.uniform3f(u.uSCam, ...sv.pos);
      gl.uniform3f(u.uSFw, ...sv.fw);
      gl.uniform3f(u.uSRt, ...sv.rt);
      gl.uniform3f(u.uSUp, ...sv.up);
      gl.uniform1f(u.uSFov, sv.fov);
      gl.uniform3f(u.uSunDir, ...sv.light);
      const catalog = starfield?.ready() ?? false;
      gl.uniform1f(u.uStarExp, catalog ? 0 : sv.exposure);
      gl.uniform1f(u.uDetail, sv.detail);
      gl.uniform3f(u.uSExp, sv.gain[0], sv.gain[1], sv.gain[2]);
      gl.uniform2f(u.uTunC, lay.tunnel.x, lay.tunnel.y);
      gl.uniform3f(u.uTube, lay.tube.x, lay.tube.y, lay.tube.r);
      gl.uniform3f(u.uCock, ...lay.cockpit);
      gl.uniform1f(u.uCalm, f.calm);
      gl.uniform1f(u.uStill, f.still);
      gl.uniform1f(u.uFlash, flash);
      gl.uniform1f(u.uStar, f.star);
      gl.uniform1f(u.uFocus, f.focus);
      gl.uniform1f(u.uNear, f.near);
      gl.uniform1f(u.uOuter, f.outer);
      gl.uniform1f(u.uVein, f.vein);
      gl.uniform1f(u.uBent, f.bent);
      gl.uniform1f(u.uFlow, flow);
      gl.uniform1f(u.uLayers, painted && program === departure ? 1 : 0);
      gl.uniform1f(u.uTubeV, tubeV);
      gl.uniform1f(u.uGain, gain);
      gl.uniform1f(u.uSkyOn, sky ? 1 : 0);
      gl.uniformMatrix3fv(u.uSkyRot, false, skyTurn(css.w / Math.max(1, css.h)));
      gl.activeTexture(gl.TEXTURE0 + SKY_UNIT);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, sky);
      gl.activeTexture(gl.TEXTURE0);
      if (painted && program === departure) layers.bind(0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(loc);
      if (catalog && program === departure && f.enter < 1) {
        // The real sky stays up round the sphere until its border leaves the screen; the
        // sphere hides it locally (the lens pushes every star out past its rim), and the
        // cockpit's frame rising at the bottom covers the rest.
        const gain = sv.exposure * f.dawn * f.gain * f.warp;
        starfield?.draw(
          { cam: sv.pos, fw: sv.fw, rt: sv.rt, up: sv.up, fov: sv.fov },
          w / h,
          (w / Math.max(1, css.w)) * 1.25,
          gain,
          lay.worm,
          true,
          [...lay.cockpit, f.cabin],
          h,
        );
      }
      const p = f.flight * PLANET_END;
      if (hull && program === departure && hullShows(p)) {
        const aspect = css.w / Math.max(1, css.h);
        const shot = hullShot(p, aspect);
        // On the ship, the lens is the sky's (with the pointer's small turn); a module passing
        // before or after only needs its own camera.
        if (onHull(p)) {
          shot.fw = toShip(shot.frame, sv.fw);
          shot.rt = toShip(shot.frame, sv.rt);
          shot.up = toShip(shot.frame, sv.up);
        }
        const pass = passAt(p, aspect);
        hull.draw({
          shot,
          aspect,
          ship: onHull(p),
          pass: pass && passInShip(pass, shot),
        });
      }
      return true;
    },
  };
}

/** The picture held still this long (s): the page is at rest, not between two frames of a glide. */
const IDLE_S = 0.3;

const horizonScene: SceneController = ({ el, mode }) => {
  const q = <T extends Element>(s: string): T | null => el.querySelector<T>(s);
  const glCanvas = q<HTMLCanvasElement>('[data-gl]');
  const fxCanvas = q<HTMLCanvasElement>('[data-fx]');
  const shake = q<HTMLElement>('[data-shake]');
  const cue = createCue(q<HTMLElement>('[data-hint]'));
  const beats = [...el.querySelectorAll<HTMLElement>('[data-beat]')];
  const passageViews = q<HTMLElement>('[data-passage-views]');
  /** The scene's size in CSS px, kept by the resize observer so frames never read layout. */
  const size = { w: el.clientWidth, h: el.clientHeight };
  new ResizeObserver((entries) => {
    const box = entries[0]?.contentRect;
    if (box) {
      size.w = box.width;
      size.h = box.height;
      if (failed) updateStill();
      showPassageView();
    }
  }).observe(el);
  const bright = (on: boolean): void => brightView('horizon', on);
  if (!glCanvas || !fxCanvas) return {};

  const reduce = mode === 'fade';
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const fx = fxCanvas.getContext('2d');
  const slot = createGlSlot(glCanvas);
  const flare = createFlare();
  // The cold dust after the last ray: fewer motes on a phone.
  const spray = createSpray(coarse ? 140 : 320, coarse ? 10 : 18, reduce);
  /** Real seconds for the dust's little drift at a stop (none with reduced motion). */
  let drift = 0;

  let p = 0;
  /** How far the flight out past the last stop has gone (0 to 1): the seam. */
  let offset = 0;
  /** How long the picture has held still (s): at rest at a stop once it passes IDLE_S. */
  let held = 0;
  /** The progress the last frame drew, and how fast it moves (progress per second). */
  let drawn = 0;
  /** The bridge, painted once per progress and size (onboard.ts). */
  const onboard = onboardLayer();
  let speed = 0;
  let beat = 0;
  /** A line waiting for the one before it to fade out. */
  let lineWait = 0;
  const LINE_FADE_MS = 700;
  let renderer: Renderer | null = null;
  /** The renderer could not be built (no WebGL): the loop still runs the 2D effects. */
  let failed = false;
  /**
   * The passage's light as shown: each follows its curve, at most so fast in real time. The far
   * world's (the hole and its gas, the lattice) and the near one's (the cabin, the dust and the
   * reflections, the suit): they part between C and D, where only the far one goes out.
   */
  let shownGain = 1;
  let shownLight = 1;

  // ---------- the tesseract's renderer, from the dark before D on ----------
  /** Drawing with the tesseract (from the dark between C and D to the seam). */
  let tess = false;
  let world: World | null = null;
  let worldLast: Frame | null = null;
  let building = false;
  /**
   * A swap under way: the old picture's still (an opaque copy of its last frame, gl-slot.ts)
   * stays over the canvas until the new renderer has drawn a whole frame and the browser has
   * shown it, two frames later, not on its first draw. (A separate CSS cover over the canvas
   * was tried: in Chromium it was composited for a frame as a white sheet.) Going down,
   * the outgoing picture's 2D part (C's spray, the cabin, "Eject") is held at the second it
   * left, so a cut (reduced motion) shows C whole until D is ready, never a dark frame.
   */
  let covering = false;
  let holding: { s: number; gain: number } | null = null;
  const setCover = (on: boolean): void => {
    covering = on;
    el.toggleAttribute('data-covered', on);
    // The new canvas stays out of sight until its picture is on screen, whatever the still.
    slot.canvas.style.visibility = on ? 'hidden' : '';
  };
  /** The new renderer drew: two frames on (it is on screen), the cover and the still go. */
  const uncover = (): void => {
    if (!covering) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!covering) return;
        slot.drawn();
        setCover(false);
        holding = null;
      }),
    );
  };
  /** No GPU, or no WebGL at all: the passage's stills stand in (public/images/passage/). */
  const passageStills = (): boolean => failed || softwareGl();
  const LETTERS = ['a', 'b', 'b1', 'b2', 'c', 'd', 'e'] as const;
  const pictures = passageViews
    ? createStills(
        passageViews,
        () => showPassageView(),
        (letter, shape) => `/images/passage/${letter}-${shape}.webp`,
        () => coverWithStills(true),
      )
    : null;
  /**
   * The stills' layer over the live picture (or the CSS still without WebGL): it comes up only
   * once its first picture is decoded, fading in over what was there, and that one is hidden
   * only when the layer is whole; leaving the passage, the layer fades out over it again.
   */
  let stillsWanted = false;
  let stillsUp = false;
  let stillsTimer = 0;
  function coverWithStills(on: boolean): void {
    const views = passageViews;
    if ((on && !stillsWanted) || on === stillsUp || !views) return;
    stillsUp = on;
    const ms = fadeMs();
    window.clearTimeout(stillsTimer);
    views.style.transition = ms ? `opacity ${ms}ms ease` : 'none';
    if (on) {
      // From transparent, unless it is still fading out (then on from where it is).
      if (!el.hasAttribute('data-passage-still')) {
        views.style.opacity = '0';
        el.toggleAttribute('data-passage-still', true);
        if (ms) void views.offsetWidth;
      }
      views.style.opacity = '1';
      stillsTimer = window.setTimeout(() => el.toggleAttribute('data-passage-covered', true), ms);
    } else {
      el.toggleAttribute('data-passage-covered', false);
      views.style.opacity = '0';
      stillsTimer = window.setTimeout(() => el.toggleAttribute('data-passage-still', false), ms);
    }
  }
  /** The passage's still for the nearest of its stops, A to E, only once the visitor is there. */
  function showPassageView(): void {
    const s = horizonS();
    const on = s >= 0 && passageStills();
    stillsWanted = on;
    if (!on) coverWithStills(false);
    if (!on || !pictures) return;
    const at = [T.A, T.B, T.B1, T.B2, T.C, T.D, T.E];
    let best = 0;
    at.forEach((t, i) => {
      if (Math.abs(t - s) < Math.abs((at[best] ?? 0) - s)) best = i;
    });
    // The fall's last picture may stand in only at D and E, next to the seam: anywhere else
    // it is another place, and the picture under the layer stays until ours is decoded.
    pictures.show(
      LETTERS[best] ?? 'a',
      isTall(size.w / Math.max(1, size.h)) ? 'tall' : 'wide',
      best >= LETTERS.indexOf('d'),
    );
    // Back in the passage with a picture already on: the layer comes up over it again.
    if (pictures.has()) coverWithStills(true);
  }
  const horizonS = (): number => horizonFrame(p, size.w / Math.max(1, size.h), offset).s;

  // Decode before swapping. The previous picture covers a slow connection or a failed
  // request. Never fetch these on a working GPU or while the landing is dormant.
  const planet = q<HTMLElement>('.still.planet');
  let pending = '';
  function updateStill() {
    if (!planet || !failed) return;
    if (noWebgl) noWebgl.hidden = p < CALM_END || horizonS() >= 0;
    if (p >= CALM_END) return;
    const shape = isPortrait(size.w / size.h) ? 'tall' : 'wide';
    const index = HORIZON_STOPS.findIndex(
      (stop, i) => stop === TUNNEL_END || p < (stop + (HORIZON_STOPS[i + 1] ?? 1)) / 2,
    );
    const file = index <= 0 ? 'first-frame' : 'stop-' + index;
    const url = '/images/horizon/' + file + '-' + shape + '.webp';
    if (pending === url) return;
    pending = url;
    const image = new Image();
    image.src = url;
    void image
      .decode()
      .then(() => {
        if (failed && pending === url) planet.style.backgroundImage = 'url(' + url + ')';
      })
      .catch(() => {
        if (pending === url) pending = '';
      });
  }

  /**
   * Turns quality down under 50 fps and back up once frames have room (quality.ts). The E2E
   * tests can hold it at the floor instead (src/testing/hooks.ts), and the layer says so.
   */
  const fixed = TEST_HOOKS && testHooks().fixedQuality === true;
  if (TEST_HOOKS && fixed) el.setAttribute('data-test-quality', 'floor');
  const control =
    TEST_HOOKS && fixed
      ? createFixedQuality(FLOOR)
      : createQualityControl(
          coarse
            ? { scale: 0.55, steps: 120, bonus: 0.25 }
            : { scale: 0.75, steps: 200, bonus: 0.25 },
        );
  const quality = control.quality;
  // A tab coming back is not a slow device.
  document.addEventListener('visibilitychange', () => control.pause());
  /** Built once already: a rebuild waits for the flight to settle, under the still. */
  let built = false;
  const settle = createSettle();
  const noWebgl = q<HTMLElement>('[data-no-webgl]');
  /** The engine gave this scene the page's one WebGL context. */
  let live = false;
  /** Draws the last frame again, into the still, when the context goes. */
  let redraw: (() => void) | null = null;
  let visible = false;
  let raf = 0;

  // ---------- the pointer (or finger) turns the camera a little ----------
  const pointer = { x: 0, y: 0, active: false };
  const aim = (x: number, y: number): void => {
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
  };
  window.addEventListener('pointermove', (e) => aim(e.clientX, e.clientY), { passive: true });
  const onTouch = (e: TouchEvent): void => {
    const t = e.touches[0];
    if (t) aim(t.clientX, t.clientY);
  };
  window.addEventListener('touchstart', onTouch, { passive: true });
  window.addEventListener('touchmove', onTouch, { passive: true });

  // ---------- loop ----------
  let last = performance.now();
  /** The shader's clocks (clock.ts); the E2E tests can freeze them (src/testing/hooks.ts). */
  let clocks = startClocks();
  const frozen = TEST_HOOKS && testHooks().frozenClock === true;
  let burst = 0;
  const look = { x: 0, y: 0 };
  const operator: Operator = { fw: [0, 0, -1], fov: 0.2, ready: false, shot: 0 };
  /** The last second drawn: a jump far from it (a cut, an anchor) sets the light at once. */
  let lastS = -1;

  /** The last second (and light) the ray marcher's part of the passage was drawn at. */
  let lastHoleS = -1;
  let lastHoleGain = 0;

  /**
   * The passage's one line, the point of no return on A, by the picture actually on screen:
   * held with C's picture while D builds. Called by the loop too.
   */
  function passageCopy(sec: number): void {
    const shownAt = tess ? (holding ? planT(holding.s) : -2) : sec;
    if (sec >= 0 || shownAt >= 0)
      beats[2]?.style.setProperty(
        '--line-alpha',
        (shownAt === -2 ? 0 : passageLine(shownAt)).toFixed(3),
      );
  }

  /** The ray marcher or the tesseract, by the passage's second, swapped only in the dark. */
  const wantTess = (s: number): boolean => (tess ? s > SWAP_UP : s >= SWAP_DOWN);

  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    // Slow frames still keep the film's time (up to a tenth of a second per frame).
    const dt = Math.min(0.1, raw);
    last = now;
    const { w, h } = size;
    // The picture is the scroll, like the copy: the engine's glide (src/engine/pacing.ts)
    // gives each beat its time. A far jump (an anchor, the scroll bar) is a cut.
    const shown = p;
    const cut = Math.abs(shown - drawn) > 0.05;
    if (reduce || cut) operator.ready = false;
    const moved = cut ? 0 : (shown - drawn) / Math.max(dt, 1e-3);
    held = shown === drawn ? held + dt : 0;
    const idle = held > IDLE_S;
    speed += (moved - speed) * Math.min(1, dt * 8);
    drawn = shown;
    const aspect = w / Math.max(1, h);
    const f = horizonFrame(shown, aspect, offset);
    // The light follows the curve by real time: turning back fast, it never jumps.
    const jump = reduce || Math.abs(f.s - lastS) > 1.2;
    // The ray marcher and the tesseract swap only in the dark. A rewind faster than the light
    // takes the light down first (no new pulse until it has settled), then swaps; a cut (an
    // anchor, the scroll bar, reduced motion) swaps at once.
    const want = f.s >= 0 && wantTess(f.s);
    const pending = live && !passageStills() && want !== tess;
    // Before the orbit the plunge's own E is drawn as it is (#135); the limiter is the passage's.
    shownGain =
      f.s < 0 && lastS < 0
        ? f.gain
        : chaseExposure(shownGain, pending ? 0 : f.gain, dt, jump, f.s < lastS);
    shownLight =
      f.s < 0 && lastS < 0 ? f.light : chaseExposure(shownLight, f.light, dt, jump, f.s < lastS);
    lastS = f.s;
    // Moving fast through the wormhole, the sparks rush faster; in the calm they slow away to
    // nothing, and the still sky does not move at all.
    const rush = (1 + f.turbulence * 2) * (1 - f.calm * 0.9) * (1 - f.still);
    // Skimming the disk the clouds rush past at the passage's flow. With reduced motion the
    // tunnel stands still at each stop (clock.ts).
    clocks = advanceClocks(clocks, { dt, reduce, shown, speed, rush, dive: f.rush, frozen });
    const { clock, disk: diskTime, flow } = clocks;

    // In the tunnel the view shakes and bright parts of the universe flash past; past the
    // line, a little at the fastest of the dive.
    if (!reduce && f.turbulence > 0.3 && Math.random() < dt * 2.5) burst = 1;
    burst = Math.max(0, burst - dt * 4);
    const v = f.t >= 0 ? flowAt(f.t) : 0;
    const dive = f.s > 0.8 && f.s < 3.4 ? Math.max(0, v - 7) * 1.2 : 0;
    const quake = reduce ? 0 : f.turbulence * 9 + dive;
    /** The picture grows just enough to hide its edge as it shakes, with the shake itself. */
    const overscan = 1 + (quake * 1.1) / Math.max(1, Math.min(w, h));
    if (pointer.active && !reduce) {
      look.x += ((pointer.x / Math.max(1, w) - 0.5) * 2 - look.x) * 0.05;
      look.y += ((0.5 - pointer.y / Math.max(1, h)) * 2 - look.y) * 0.05;
    }
    const lay = departureLayout(f, aspect, look, operator, dt);
    if (shake) {
      shake.style.transform =
        quake > 0.01
          ? // Scaled up with the shake so the shaken picture never shows its edge (a dark
            // strip under the header), and never steps in or out.
            `translate(${((Math.random() - 0.5) * quake).toFixed(2)}px, ${((Math.random() - 0.5) * quake).toFixed(2)}px) scale(${overscan.toFixed(4)})`
          : '';
    }

    // Before A the tesseract has no picture to give: a jump back there (from The fall, say,
    // with the renderer adopted at the seam) goes back to the ray marcher at once, as a cut.
    const before = f.s < 0;
    if (pending && (jump || before || shownGain < DARK)) {
      swap(want);
      if (jump || before) {
        shownGain = f.gain;
        shownLight = f.light;
      }
    }
    if (world && tess) {
      // D, E and the seam: the tesseract's renderer, the same pose The fall draws there. A
      // rewind faster than the light holds D's sphere, dimming, until the dark lets it swap.
      worldLast = {
        fall: 0,
        through: 0,
        lookX: 0,
        lookY: 0,
        speed: 0,
        now,
        pose: tesseractPose(f.s, aspect),
        gain: shownGain,
        near: shownLight,
        flow: flowAt(f.t) / 10,
        lens: 0,
      };
      world.draw(worldLast);
      if (!el.hasAttribute('data-ready')) el.setAttribute('data-ready', '');
      if (covering) uncover();
      else slot.drawn();
    } else if (renderer && !tess && !(f.s >= 0 && passageStills())) {
      // (Without a GPU the passage is its stills: nothing is marched under them.)
      const r = renderer;
      // The wall runs as the procedural one does (0.44 of depth per unit of clock, pi of depth
      // to a texture height), and the scroll through the tunnel moves it too, so scrubbing
      // back and forth reads as moving through it.
      const tubeV = (clock * 0.44) / Math.PI + (shown - MOUTH_AT) * 20;
      const args = [
        f,
        diskTime,
        clock,
        flow,
        lay,
        burst * f.turbulence,
        tubeV,
        idle,
        shownGain,
      ] as const;
      if (r.draw(...args)) {
        if (covering) uncover();
        else if (!redraw) slot.drawn();
        redraw = () => r.draw(...args);
        if (!el.hasAttribute('data-ready')) el.setAttribute('data-ready', '');
        if (noWebgl) noWebgl.hidden = true;
        // Under 50 fps for a while, draw less; with room to spare again, draw more.
        control.frame(raw, f.warp > 0.999);
      } else {
        // Nothing to draw this part with (the black hole's program would not link): the
        // stills stand in, as without WebGL.
        el.removeAttribute('data-ready');
        if (noWebgl) noWebgl.hidden = false;
      }
    }
    drawFx(f, w, h, lay, now, dt);
    passageCopy(f.t);
  };

  /** Into the tesseract (going down) or back to the ray marcher (going up), in the dark. */
  function swap(toTess: boolean): void {
    // The outgoing picture stays whole (its still, and C's 2D part held) until the new one
    // has drawn and is on screen; the new canvas stays out of sight until then.
    holding = toTess ? { s: lastHoleS, gain: lastHoleGain } : null;
    tess = toTess;
    el.toggleAttribute('data-tesseract', toTess);
    if (toTess) {
      if (renderer) {
        // The screen is black here: the still that covers the build is that black.
        redraw?.();
        renderer.dispose();
        slot.free(redraw !== null, renderer.gl);
        renderer = null;
        redraw = null;
      }
      setCover(true);
      buildWorld();
    } else {
      dropWorld();
      setCover(true);
      start();
    }
  }

  function buildWorld(): void {
    if (world || building || !live) return;
    building = true;
    void worldModule()
      .then(({ createWorld }) => {
        building = false;
        if (!live || !tess || world) return;
        world = createWorld({ canvas: slot.canvas, coarse, still: reduce });
        if (!world) throw new Error('no webgl');
        control.pause();
        run();
      })
      .catch(() => {
        building = false;
        failed = true;
        updateStill();
        showPassageView();
      });
  }

  /** Let the tesseract's renderer go here, its last frame left as a still. */
  function dropWorld(): void {
    if (!world) return;
    if (worldLast) world.draw(worldLast);
    slot.free(worldLast !== null);
    world.dispose();
    world = null;
    worldLast = null;
  }

  function drawFx(
    f: HorizonFrame,
    w: number,
    h: number,
    lay: Layout,
    now: number,
    dt: number,
  ): void {
    if (!fx || !fxCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (fxCanvas.width !== Math.round(w * dpr) || fxCanvas.height !== Math.round(h * dpr)) {
      fxCanvas.width = Math.round(w * dpr);
      fxCanvas.height = Math.round(h * dpr);
    }
    fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.clearRect(0, 0, w, h);
    // The passage: the cabin round the view (the ray marcher's: a swap down holds it at the
    // second it left until D has drawn), and over either renderer the cold dust and the
    // reflections, the one light layer both share, so the swap is never an empty screen.
    if (f.s >= 0) {
      if (passageStills()) return;
      const tall = isTall(w / Math.max(1, h));
      const hs = !tess ? f.s : holding ? holding.s : -1;
      const hl = !tess ? shownLight : holding ? holding.gain : 0;
      if (!tess) {
        lastHoleS = f.s;
        lastHoleGain = shownLight;
      }
      const lt = holding ? planT(holding.s) : f.t;
      if (!reduce) drift += dt;
      spray.draw(
        fx,
        w,
        h,
        lt,
        dustAt(lt),
        reflectAt(lt),
        holding ? holding.gain : shownLight,
        drift,
      );
      // The window's reflection dims as the shadow takes the light out of the view.
      if (hs >= 0) drawCabin(fx, w, h, cabinAt(hs, hl, shadowCover(planT(hs))), tall);
      return;
    }
    if (!renderer) return;
    // In the planet's sky (up to the wormhole's mouth) the flare belongs to the Sun; the
    // camera's moves carry it across the lens.
    if (f.inside < 0.99 && f.warp > 0.5) {
      const sun = lay.saturn.sun;
      // A Sun far off the edge throws no ghosts across the picture.
      const off = Math.max(Math.abs(sun.x) - w / h / 2, Math.abs(sun.y) - 0.5);
      const seen = sun.seen * (1 - smooth(0, 0.35, off));
      if (seen > 0.01) {
        flare(
          fx,
          w / 2 + sun.x * h,
          h / 2 - sun.y * h,
          w,
          h,
          (1 - f.inside) * f.dawn * seen,
          lay.saturn.unit * h,
        );
      }
      // The ship over the flare, so its drive never drowns in it.
      drawTraveller(f, w, h, lay, now);
      return;
    }
    // In the still sky the shader draws the star's thin streak alone (keyframe 10), the same
    // at the calm's end and at the next stop. The lens flare grows in as the camera closes in
    // on the star and fades as the point resolves into the disk and the shadow.
    const star = f.star * pointLeft(f, renderer.height()) * f.lens;
    if (star > 0.01) flare(fx, w / 2 + f.sx * h, h / 2 - f.sy * h, w, h, star, 0.5 * h);
  }

  /**
   * The ship, from the first stop to the plunge: carried on from the Earth departure with the
   * same ring turning, seen first from afar, then from the docking collar and on to the
   * wormhole. At the plunge it grows a little and falls out of the bottom of the picture, and
   * the view is the visitor's own.
   */
  function drawTraveller(f: HorizonFrame, w: number, h: number, lay: Layout, now: number): void {
    if (!fx) return;
    // On the ring, the ship is the picture (hull.ts): no ship far off.
    if (onHull(drawn)) return;
    if (drawn >= CABIN && drawn < PLANET_END)
      return onboard.draw(fx, w, h, 1 - smooth(0.233, PLANET_END, drawn));
    onboard.release();
    // The ship sinks out of the bottom over the plunge's first gesture of progress, at the
    // scroll's own pace (the bars go with it, see onProgress).
    const out = f.aboard;
    const alpha = 1 - smooth(0.7, 1, f.aboard);
    if (alpha <= 0.01) return;
    // Not in the first take: the planet from afar is the planet's alone.
    const s = shipAtProgress(Math.min(drawn, MOUTH_AT), w, h);
    if (!s) return;
    const x = w / 2 + s.x * h;
    const y = h / 2 - s.y * h;
    // A module passing the lens hides it, like the sky behind it.
    const seen = 1 - passCover(drawn, w / Math.max(1, h), s.x, s.y, s.r * 2);
    if (seen <= 0.01) return;
    fx.save();
    fx.globalAlpha = alpha * seen;
    drawShip(
      fx,
      x,
      y + (1.08 * h - y) * out,
      s.r * h * (1 + 0.12 * out),
      lay.saturn.sun.x,
      lay.saturn.sun.y,
      {
        compact: true,
        spin: ringPhase(now, reduce),
        tilt: s.tilt,
        roll: s.roll,
        lit: s.lit,
        pulse: reduce ? 0 : 0.5 + 0.5 * Math.sin(now / 600),
      },
    );
    fx.restore();
  }

  const run = (): void => {
    if (!raf && visible && (renderer || failed || world || tess)) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const stop = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  // The shader waits for a visitor, for the scene to be on screen and for the page's one
  // WebGL context: the first paint is text over the still planet, and below the landing
  // nothing compiles until the journey is reached.
  // The scene's code loads late (when the camera gets near), so a sign given before that is
  // not heard by the listeners below. Two things stand in for it: the visitor has already
  // clicked, tapped or typed on the page, or the camera is already past the scene's first
  // frame (onProgress), which only a visitor (or a link they followed) can have done.
  let interacted = navigator.userActivation?.hasBeenActive === true;
  const start = (): void => {
    if (renderer || failed || !interacted || !visible || !live) return;
    // From the dark before D on, the tesseract's renderer draws, not the ray marcher.
    const s = horizonS();
    if (s >= 0 && (tess || s >= SWAP_DOWN)) {
      if (passageStills()) {
        showPassageView();
        return;
      }
      tess = true;
      el.toggleAttribute('data-tesseract', true);
      buildWorld();
      run();
      return;
    }
    renderer = createRenderer(slot.canvas, quality, size);
    redraw = null;
    // Building stalls a frame or two; that is not the device being slow.
    control.pause();
    if (renderer) {
      built = true;
      if (noWebgl) noWebgl.hidden = true;
    } else {
      // Only until the context comes back: a later build may work (memory pressure on a
      // phone right after another scene let go of its context). A fresh canvas for it.
      failed = true;
      updateStill();
      showPassageView();
      slot.free(false);
    }
    run();
  };
  /** Give the context back, leaving the last frame as a still over the canvas. */
  const free = (): void => {
    stop();
    onboard.release();
    if (world) {
      // The seam: The fall takes this very renderer (src/scenes/passage/session.ts). Not
      // taken, it goes the usual way.
      const w = world;
      const lastFrame = worldLast;
      world = null;
      worldLast = null;
      park({
        world: w,
        slot,
        release: () => {
          if (lastFrame) w.draw(lastFrame);
          slot.free(lastFrame !== null);
          w.dispose();
        },
      });
      return;
    }
    if (!renderer) return;
    redraw?.();
    renderer.dispose();
    slot.free(redraw !== null, renderer.gl);
    renderer = null;
    redraw = null;
  };
  const onFirstSign = (): void => {
    interacted = true;
    start();
  };
  for (const type of ['pointermove', 'pointerdown', 'scroll', 'keydown', 'touchstart'] as const) {
    window.addEventListener(type, onFirstSign, { once: true, passive: true });
  }

  return {
    onBuild() {
      live = true;
      failed = false;
      // Coming back up from The fall: its renderer comes back with the context.
      const taken = adopt(slot);
      if (taken) {
        world = taken;
        tess = true;
        el.toggleAttribute('data-tesseract', true);
        run();
        return;
      }
      if (built) settle.wait(start);
      else start();
    },
    onRest() {
      settle.rest();
      // At rest on a stop of the passage, never inside a glide: the lattice, once.
      if (horizonS() >= 0 && !passageStills())
        void worldModule().then((m) => window.setTimeout(() => m.warm(coarse), 50));
    },
    onFree() {
      live = false;
      settle.cancel();
      free();
    },
    onShow() {
      visible = true;
      control.pause();
      drawn = p;
      speed = 0;
      operator.ready = false;
      start();
      run();
    },
    onHide() {
      visible = false;
      stop();
      bright(false);
    },
    onProgress(progress, d) {
      p = progress;
      offset = Math.max(0, d);
      if (failed) updateStill();
      if (!interacted && p > 1e-4) onFirstSign();
      // The first line fades with the first gesture itself, tied to the progress (#109).
      beats[0]?.style.setProperty(
        '--first-alpha',
        (1 - smooth(TITLE_FADES, TITLE_LEAVES, p)).toFixed(3),
      );
      const b = beatAt(p);
      if (b !== beat) {
        const from = beat;
        beat = b;
        beats.forEach((node, i) => {
          if (i !== b) node.removeAttribute('data-on');
        });
        // One line at a time: the next one waits for the last one's fade out (0.7 s, the CSS
        // transition). With reduced motion there is no fade, so no wait.
        clearTimeout(lineWait);
        const show = (): void => {
          beats[b]?.toggleAttribute('data-on', beat === b);
        };
        if (from >= 0 && b >= 0 && !reduce) lineWait = window.setTimeout(show, LINE_FADE_MS);
        else show();
      }
      const f = horizonFrame(p, size.w / Math.max(1, size.h), offset);
      // The passage's lines ride its clock: the point of no return leaves by 0.25 s, the line
      // past it shows on the way to B and leaves by 1.18 s, "Eject" from 2.65 s to 3.32 s.
      passageCopy(f.t);
      // From the dark before D on the layer is see-through, whether or not this scene drew the
      // tesseract: at the seam The fall may be the one drawing it (a link straight to it).
      el.toggleAttribute('data-tesseract', tess || f.s >= SWAP_DOWN);
      // See-through only in the flight to The fall, where the picture moves to its layer.
      el.toggleAttribute('data-seam', offset > 0);
      if (f.s >= 0) {
        // Before the passage's first stop the descent decides; from it on, the clock.
        if (live && !tess && !renderer && !world) start();
        showPassageView();
        // Coming close to the dark: three.js, ready before it is needed (the lattice waits for
        // a stop, onRest: building it takes a fifth of a second).
        if (!passageStills()) void worldModule();
      } else if (stillsWanted) showPassageView();
      // The cue: at the opening, and at rest on each of the passage's stops (A to E).
      cue.set(p < 0.02 || (offset === 0 && onStop(p, PASSAGE_AT)));
      // Which still stands behind the text without the shader: the ringed planet, the star,
      // the black hole, the disk from above.
      el.dataset['still'] =
        p < CALM_END
          ? 'planet'
          : p < atQ((GLOW_Q + ARRIVE_END) / 2)
            ? 'star'
            : p < atQ((ARRIVE_END + ORBIT_Q) / 2)
              ? 'hole'
              : 'disk';
      // Act I is a film from the Earth departure on (keyframes 05b to 08): cinema bars from the
      // first stop, the same as the Earth's, until the plunge into the tunnel (09), first person.
      el.toggleAttribute('data-cutscene', !reduce && f.aboard < 1);
      // The bars slide away with the ship as the plunge starts, by the same progress.
      el.style.setProperty('--bars-out', f.aboard.toFixed(4));
      // Saturn's rings, the tunnel, and the black hole's disk from the way down on, are bright
      // or mid tones behind the header: it drops its difference blend for plain light text with
      // a shadow and a dark base under its controls (Header.astro). It switches on as the
      // cut reveals the rings and switches off in the dark sky before the wormhole and between "Meet
      // Elias." and the first step down, where both looks are the same. It stays on into The
      // fall (header-view.ts).
      bright(
        (p >= CUT_AT && p < PLANET_END) ||
          (f.inside > 0.2 && f.calm < 0.9) ||
          p >= DISK_BEHIND_HEADER,
      );
    },
  };
};

export default horizonScene;
