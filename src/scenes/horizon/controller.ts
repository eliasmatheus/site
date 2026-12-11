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
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import type { SceneController } from '../registry';
import {
  atQ,
  ARRIVE_END,
  MOUTH_AT,
  CLOSE_SHARE,
  GLOW_Q,
  ORBIT_Q,
  UNDER_SHARE,
  CALM_END,
  FLASH_FROM,
} from './beats';
import { beatAt, horizonFrame, instruments, smooth, type HorizonFrame } from './frame';
import { createFlare } from './flare';
import { departureFragment, HOLE_FRAGMENT, LAYER_SAMPLERS, UNIFORMS, VERTEX } from './shader';
import { loadTunnelLayers } from './layers';
import { createQualityControl, type Quality } from './quality';
import { createStarfield } from './starfield';
import { DEFAULT_TITLE, mouthFor, wormAt, wormSpot, type TitleBox } from './worm';

type Uniform = (typeof UNIFORMS)[number];

type V3 = [number, number, number];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: V3): V3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
const lerp3 = (a: V3, b: V3, t: number): V3 => add(a, scale(sub(b, a), t));
const ease = (t: number): number => t * t * (3 - 2 * t);

/** Saturn's polar radius over its equatorial radius: the planet is visibly squashed. */
const FLAT = 0.902;

/** The camera's right and up for a forward direction, turned by a roll. */
const basis = (fw: V3, roll: number): { rt: V3; up: V3 } => {
  const rt0 = norm(cross(fw, [0, 1, 0]));
  const up0 = cross(rt0, fw);
  return {
    rt: add(scale(rt0, Math.cos(roll)), scale(up0, Math.sin(roll))),
    up: add(scale(up0, Math.cos(roll)), scale(rt0, -Math.sin(roll))),
  };
};
const turnY = (v: V3, a: number): V3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
};

/**
 * Shot one is the film's first view of the ringed planet, matched to the frame: the camera
 * was fitted to the planet's limb and the edges of the rings in a 1280 x 720 still (about
 * 1.5 px off on average). The ship is 6.8 radii out, 6.6° under the plane of the rings,
 * with a 0.7 lens (the frame's height spans 2·atan(0.35), about 39°), aimed left of the
 * planet so it sits cut off at the right edge. The Sun is placed where the film shows it,
 * a little right of center, high, at (690, 148): that puts it 13° above the rings and 27°
 * from the planet, so the planet is backlit. Turned about the pole so the Sun keeps its real
 * direction among the catalogue's stars; only its height above the rings is film license.
 */
const FILM = {
  dist: 6.7863,
  elev: -0.115736,
  fov: 0.7,
  aim: [-0.577455, -0.087885] as const,
  roll: -0.021219,
  /** The Sun in the still, in fractions of the height from the center (y up). */
  sun: [50 / 720, 212 / 720] as const,
  /** The still's aspect: wider screens match its height, narrower ones its width. */
  aspect: 16 / 9,
};
/** A camera in the frame the stills were fitted in (before the turn about the pole). */
interface Key {
  pos: V3;
  fw: V3;
  roll: number;
  fov: number;
}
/** A camera on a line of sight from the planet: distance, height angle, aim, roll. */
const filmKey = (
  dist: number,
  elev: number,
  aim: readonly [number, number],
  roll: number,
  fov: number,
  turn = 0,
): Key => {
  const pos: V3 = [0, dist * Math.sin(elev), dist * Math.cos(elev)];
  const f0 = norm(scale(pos, -1));
  const r0 = norm(cross(f0, [0, 1, 0]));
  const u0 = cross(r0, f0);
  const fw = norm(add(f0, add(scale(r0, aim[0]), scale(u0, aim[1]))));
  return { pos: turnY(pos, turn), fw: turnY(fw, turn), roll, fov };
};
const FIRST = filmKey(FILM.dist, FILM.elev, FILM.aim, FILM.roll, FILM.fov);
/** The turn about the pole that gives the Sun its real direction among the stars. */
const SKY_TURN = (() => {
  const { rt, up } = basis(FIRST.fw, FILM.roll);
  const sun = norm(
    add(FIRST.fw, scale(add(scale(rt, FILM.sun[0]), scale(up, FILM.sun[1])), FILM.fov)),
  );
  // The Sun's real direction seen from Saturn (ecliptic longitude 36.2°, from the catalogue
  // conversion in public/data/bright-stars.bin), in the scene's frame.
  const real: V3 = [-0.6644, 0.3421, -0.6644];
  return { a: Math.atan2(real[2], real[0]) - Math.atan2(sun[2], sun[0]), sun };
})();
const toSky = (k: Key): Key => ({
  ...k,
  pos: turnY(k.pos, SKY_TURN.a),
  fw: turnY(k.fw, SKY_TURN.a),
});
const SHOT1 = { ...toSky(FIRST), sun: turnY(SKY_TURN.sun, SKY_TURN.a) };
/**
 * The end of the slow pan, fitted the same way to the film's frame (2.3 px): the ship has
 * drifted a third of a radius closer, the lens is a touch wider (0.727) and tilted 5.4°, the
 * planet near the middle and the Sun at the left edge (it lands within 8 px of the film's).
 */
const PAN_END_KEY = toSky(
  filmKey(6.45373, -0.11677, [0.050162, 0.055737], -0.094563, 0.72716, (0.75 * Math.PI) / 180),
);

/** The Sun: high, a little right of center in the first shot, behind the planet. */
const SUN: V3 = SHOT1.sun;
/**
 * In the close-up the film's Sun stands lower over the rings, about 8°: that is where their
 * shadows fall on the clouds in its frames (the Cassini Division's shadow lines up). Same
 * direction round the pole, so the terminator stays where it is.
 */
const SUN_LOW: V3 = (() => {
  const h = norm([SUN[0], 0, SUN[2]]);
  const e = (8 * Math.PI) / 180;
  return [h[0] * Math.cos(e), Math.sin(e), h[2] * Math.cos(e)];
})();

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
  /** The ship on screen (fractions of the height) and the Sun's direction there. */
  ship: { x: number; y: number; r: number; lx: number; ly: number } | null;
  /** Where the Sun is, for the light. */
  light: V3;
  /** The lens flare's scale: 1 with the film's lens, smaller with a wider one. */
  unit: number;
  /** Exposure for the planet and for the rings, and the light: 0 the film's backlit
   * crescent, 1 the close-up's falloff. */
  gain: [number, number, number];
}

/**
 * Shot two, after a hard cut: a close-up of the planet's edge from just outside the rings,
 * a hair under their plane, with a long lens. Its first and last frames are fitted to the
 * film's (0.85 px on the edges of the rings, the far side of the rings past the limb and the
 * limb itself): the ship sits 2.70 radii out, 0.081 under the plane, the lens is 0.183, and
 * between the two frames only the camera turns, a very slow pan towards the night side. The
 * terminator falls where the film's does with the ship 191.2° round from the first shot.
 * Then the ship pulls away towards where the wormhole waits.
 */
/** A camera rc radii out, h under the ring plane, a round the pole, aimed off the planet. */
const orbitKey = (
  rc: number,
  h: number,
  aDeg: number,
  aim: readonly [number, number],
  roll: number,
  fov: number,
): Key => {
  const pos = turnY(turnY([rc, -h, 0], (aDeg * Math.PI) / 180), SKY_TURN.a);
  const toP = norm(scale(pos, -1));
  const b = basis(toP, 0);
  return { pos, fw: norm(add(toP, add(scale(b.rt, aim[0]), scale(b.up, aim[1])))), roll, fov };
};
const CLOSE_START = orbitKey(2.70435, 0.08103, 191.2, [0.28435, -0.01816], -0.00016, 0.18302);
const CLOSE_LAST = orbitKey(2.70435, 0.08103, 191.2, [0.39748, -0.02282], -0.00657, 0.18302);
/**
 * Shot three, after another cut: the planet large on the left with its terminator, the rings
 * sweeping out with the planet's shadow across them, and the ship small against it all, for
 * scale. Composed by eye for now (the film's frames are not matched yet): 3.2 radii out, a
 * little above the rings, a 0.42 lens tilted 14°, the same low Sun as the close-up. Again
 * only the camera turns.
 */
/** Where a pixel of a key's frame (film pixels, 1280 x 720) lies, at a distance along its ray. */
const along = (k: Key, px: number, py: number, d: number): V3 => {
  const { rt, up } = basis(k.fw, k.roll);
  const ray = norm(
    add(k.fw, scale(add(scale(rt, (px - 640) / 720), scale(up, (360 - py) / 720)), k.fov)),
  );
  return add(k.pos, scale(ray, d));
};
/** A take's camera: distance, height (negative is above the rings), angle round, aims, roll, lens. */
interface TakeShape {
  rc: number;
  h: number;
  az: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  roll: number;
  fov: number;
}
const take = (o: TakeShape, shipDist: number) => {
  const start = orbitKey(o.rc, o.h, o.az, [o.x0, o.y0], o.roll, o.fov);
  const last = orbitKey(o.rc, o.h, o.az, [o.x1, o.y1], o.roll, o.fov);
  const shipAt = along(start, 1120, 412, shipDist);
  return {
    start,
    last,
    shipAt,
    shipDrift: scale(norm(sub(along(last, 1052, 407, shipDist), shipAt)), shipDist * 0.002),
    /** About 28 film pixels across at the start of the shot, like the film's ship. */
    shipSize: (28 / 720) * start.fov,
    /** The way out: on to the right of the shot, a little up, where the wormhole waits. */
    ahead: norm(add(basis(last.fw, 0).rt, [0, 0.08, 0])),
  };
};
/**
 * Shot three, after another hard cut: an unexpected angle from under the planet, looking up.
 * A first fit to the film's two frames by what each pixel shows (lit planet, rings, black),
 * with the limb as a guide; still loose (the rings overhead show where the film has the limb): the camera sits 1.37 radii from the center, 0.37 under the ring plane,
 * almost beneath the planet just inside the rings, with a wide 0.65 lens rolled about 26°.
 * Only the camera turns. The low Sun again, the camera 173.2° round. The ship is close by,
 * where the film has its own.
 */
const UNDER = take(
  {
    rc: 1.36777,
    h: 0.37349,
    az: 173.2,
    x0: 0.57735,
    y0: -0.18209,
    x1: 0.74228,
    y1: -0.08793,
    roll: 0.47779,
    fov: 0.64694,
  },
  0.25,
);
/** Each take after the first cut, as a share of shot two's time; the rest is the way out. */
const CLOSE_END = CLOSE_SHARE;
const UNDER_END = UNDER_SHARE;
/** In between two keys: position and aim move together, roll and lens with them. */
const between = (a: Key, b: Key, t: number): Key => ({
  pos: lerp3(a.pos, b.pos, t),
  fw: norm(lerp3(a.fw, b.fw, t)),
  roll: a.roll + (b.roll - a.roll) * t,
  fov: a.fov + (b.fov - a.fov) * t,
});

/**
 * Where the wormhole is in the planet's sky: a little above the heading out of the last take,
 * so it shows above the title when it first appears ((phone ? 0.26 : 0.2) of the screen's
 * height with the way out's lens) and comes to the middle as the camera turns to it.
 */
const wormDir = (phone: boolean): V3 => {
  const { ahead } = UNDER;
  const lift = (phone ? 0.26 : 0.2) * 0.52 * (phone ? 1.5 : 1);
  return norm(add(ahead, scale(basis(ahead, 0).up, lift)));
};

/**
 * The camera operator on board: the ship's position is the flight's, but the operator pans
 * and zooms on their own, smoothly and a little late, like a documentary. A cut resets them.
 */
export interface Operator {
  fw: V3;
  fov: number;
  ready: boolean;
  shot: number;
}

function saturnView(
  f: HorizonFrame,
  aspect: number,
  look: { x: number; y: number },
  op: Operator,
  dt: number,
): SaturnView {
  const phone = aspect < 0.8;
  const shot = f.pan < 1 ? 1 : f.shot2 < CLOSE_END ? 2 : 3;
  if (shot !== op.shot) {
    op.shot = shot;
    op.ready = false;
  }
  let pos: V3;
  let want: V3;
  let wantFov: number;
  let roll: number;
  let gain: [number, number, number] = [1, 1, 0];
  // The stills' frame: same height on wide screens, same width on narrower ones.
  const widen = Math.min(Math.max(1, FILM.aspect / aspect), phone ? 2.2 : 2);
  if (shot === 1) {
    // A very slow pan from the film's first frame to its last, both matched to the film.
    const key = between(SHOT1, PAN_END_KEY, ease(f.pan));
    pos = key.pos;
    want = key.fw;
    roll = key.roll;
    wantFov = key.fov * widen;
    if (phone) {
      // A phone cannot hold the still's width: a wider lens and, at first, the Sun high and
      // left of center with its ghosts falling down the middle, the rings coming in from the
      // right edge.
      wantFov = 1.2;
      const b = basis(SHOT1.fw, FILM.roll);
      const start = norm(add(SHOT1.fw, add(scale(b.rt, 0.169), scale(b.up, -0.155))));
      want = norm(lerp3(start, PAN_END_KEY.fw, ease(f.pan)));
    }
  } else if (shot === 2) {
    // Time is slowed, not the ship: it holds still while the camera pans, evenly.
    const key = between(CLOSE_START, CLOSE_LAST, f.shot2 / CLOSE_END);
    pos = key.pos;
    want = key.fw;
    roll = key.roll;
    wantFov = key.fov * widen;
    // Exposure set for the lit clouds, light falling off as in the film; the rings glow
    // through, brighter than from afar.
    gain = [1, 2.7, 1];
  } else if (f.shot2 < UNDER_END) {
    const key = between(UNDER.start, UNDER.last, (f.shot2 - CLOSE_END) / (UNDER_END - CLOSE_END));
    pos = key.pos;
    want = key.fw;
    roll = key.roll;
    wantFov = key.fov * widen;
    // From under the rings they glow with the light coming through.
    gain = [1, 2, 1];
  } else {
    // The way out, then on through the same sky towards the wormhole: it waits a little above
    // the heading, and the camera turns to face it as it grows (beyond).
    const c = ease((f.shot2 - UNDER_END) / (1 - UNDER_END));
    const { last, ahead } = UNDER;
    pos = add(last.pos, scale(ahead, 7 * c * c));
    want = norm(lerp3(last.fw, ahead, c));
    wantFov = (last.fov + (0.52 - last.fov) * c) * (phone ? 1.5 : 1);
    roll = last.roll * (1 - c) - 0.07 * c;
    want = norm(lerp3(want, wormDir(phone), ease(f.beyond)));
    gain = [1, 1, 1 - c];
  }
  want = norm(add(want, [look.x * 0.02, look.y * 0.015, 0]));
  const k = op.ready ? 1 - Math.exp(-dt * 2.2) : 1;
  op.fw = norm(lerp3(op.fw, want, k));
  op.fov += (wantFov - op.fov) * k;
  op.ready = true;
  const fw = op.fw;
  const fov = op.fov;
  // A slight, steady tilt: the horizon of the rings is never quite level.
  const { rt, up } = basis(fw, roll);
  // Where the star lands, and whether the planet or the rings cover it.
  // The Sun of this shot.
  const sun = shot === 1 ? SUN : SUN_LOW;
  const depth = dot(sun, fw);
  let seen = depth > 0.05 ? 1 : 0;
  const ps: V3 = [pos[0], pos[1] / FLAT, pos[2]];
  const ss: V3 = [sun[0], sun[1] / FLAT, sun[2]];
  const aa = dot(ss, ss);
  const bb = dot(ps, ss);
  const hh = bb * bb - aa * (dot(ps, ps) - 1);
  if (hh > 0 && (-bb - Math.sqrt(hh)) / aa > 0) seen = 0;
  const tr = -pos[1] / sun[1];
  if (tr > 0) {
    const q = add(pos, scale(sun, tr));
    const rr = Math.hypot(q[0], q[2]);
    if (rr > 1.24 && rr < 2.27) seen *= 0.35;
  }
  // Exposure set for the planet: the larger it looms in frame, the fewer stars show.
  const dist = Math.hypot(pos[0], pos[1], pos[2]);
  const toPlanet = Math.max(0, dot(norm(scale(pos, -1)), fw));
  const looming = (Math.asin(Math.min(1, 1 / dist)) / fov) * toPlanet;
  // With the Sun itself in frame the exposure is short and no star registers.
  const sunX = dot(sun, rt) / Math.max(depth, 1e-3) / fov;
  const sunY = dot(sun, up) / Math.max(depth, 1e-3) / fov;
  const inFrame =
    depth > 0.05 && Math.abs(sunX) < aspect / 2 + 0.05 && Math.abs(sunY) < 0.55 ? seen : 0;
  const exposure = Math.min(1, Math.max(0, 1 - (looming - 0.05) * 3.2)) * (1 - 0.95 * inFrame);
  return {
    exposure,
    detail: Math.min(1, Math.max(0, (4.6 - dist) / 1.5)),
    pos,
    fw,
    rt,
    up,
    fov,
    sun: { x: sunX, y: sunY, seen },
    ship: (() => {
      if (shot < 3 || f.shot2 >= UNDER_END) return null;
      const t = UNDER;
      const at = add(t.shipAt, scale(t.shipDrift, (f.shot2 - CLOSE_END) / (UNDER_END - CLOSE_END)));
      const v = sub(at, pos);
      const z = dot(v, fw);
      if (z <= 0.01) return null;
      return {
        x: dot(v, rt) / z / fov,
        y: dot(v, up) / z / fov,
        r: (t.shipSize * 0.25) / z / fov / 2,
        // Which way the Sun is, on screen, to light the dish.
        lx: dot(sun, rt),
        ly: dot(sun, up),
      };
    })(),
    light: sun,
    unit: FILM.fov / fov,
    gain,
  };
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
  box: TitleBox,
): Layout {
  const phone = aspect < 0.8;
  const spot = wormSpot(aspect, box);
  const mouth = mouthFor(aspect);
  const saturn = saturnView(f, aspect, look, op, dt);
  // The wormhole in the planet's sky, seen through its camera: from the way out on, a tiny
  // bright point above the title. The camera turns to it as it grows, and it drifts aside to
  // settle beside the title (keyframe 08), never over the text. The plunge then carries it to
  // the middle and opens it into the tunnel's mouth.
  const w = wormDir(phone);
  const z = dot(w, saturn.fw);
  const shows = f.shot2 >= UNDER_SHARE && z > 0.05;
  const seen = {
    x: dot(w, saturn.rt) / Math.max(z, 1e-3) / saturn.fov,
    y: dot(w, saturn.up) / Math.max(z, 1e-3) / saturn.fov,
  };
  return {
    phone,
    saturn,
    worm: shows
      ? wormAt(seen, spot, mouth, box, f.approach, ease(f.beyond), ease(f.enter))
      : { x: 100, y: 100, r: 0 },
    tunnel: { x: mouth.end[0], y: mouth.end[1] },
    tube: { x: mouth.x, y: mouth.y, r: mouth.t },
    // The ship's window frame along the bottom: its top edge's height over the bottom, its
    // half width and center (fractions of the height).
    cockpit: phone ? [0.15, 0.16, 0] : [0.085, 0.5, -0.06],
  };
}

interface Renderer {
  readonly gl: WebGLRenderingContext;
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
  // The painted layers sit on texture units 0 to 3 (layers.ts, in LAYER_SAMPLERS' order).
  gl.useProgram(departure);
  LAYER_SAMPLERS.forEach((name, i) => gl.uniform1i(gl.getUniformLocation(departure, name), i));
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
    return (hole = holeProgram);
  };
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  // The real sky (the catalogue loads on its own; procedural stars stand in until then).
  const starfield = createStarfield(gl, '/data/bright-stars.bin');

  const q = quality;

  return {
    gl,
    dispose() {
      layers.dispose();
      painted = false;
    },
    draw(f, time, clock, flow, lay, flash, tubeV, idle) {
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
      const found = programs.get(program);
      if (!found) return false;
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
      gl.uniform2f(u.uWormC, lay.worm.x, lay.worm.y);
      gl.uniform1f(u.uWormR, lay.worm.r);
      gl.uniform1f(u.uIn, f.inside);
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
      gl.uniform1f(u.uFlow, flow);
      gl.uniform1f(u.uLayers, painted && program === departure ? 1 : 0);
      gl.uniform1f(u.uTubeV, tubeV);
      if (painted && program === departure) layers.bind(0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(loc);
      if (catalog && program === departure) {
        // The real sky stays up from the planet to the wormhole's mouth.
        const gain = sv.exposure * f.dawn * f.warp * (1 - f.inside);
        starfield?.draw(
          { cam: sv.pos, fw: sv.fw, rt: sv.rt, up: sv.up, fov: sv.fov },
          w / h,
          (w / Math.max(1, css.w)) * 1.25,
          gain,
          lay.worm,
        );
      }
      return true;
    },
  };
}

/**
 * The ship, drawn small and simple: an original crewed ship, a ring that turns to give its
 * crew gravity (the old rotating-wheel idea), four spokes to a hub, and a spine through the
 * hub with the drive at one end. Seen a little edge-on, lit from the Sun's side.
 */
function drawShip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  lx: number,
  ly: number,
): void {
  if (r < 0.5) return;
  const lit = Math.hypot(lx, ly) > 1e-3 ? Math.atan2(-ly, lx) : 0;
  const tilt = 0.55;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.2);
  const shade = (a: number): string => {
    const k = 0.45 + 0.55 * Math.max(0, Math.cos(a - lit));
    const v = Math.round(110 + 135 * k);
    return `rgb(${v},${v - 4},${v - 12})`;
  };
  // The spine, through the hub, the drive glowing faintly at its far end.
  ctx.strokeStyle = 'rgb(150,148,142)';
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.lineTo(0, r * 0.75);
  ctx.stroke();
  ctx.fillStyle = 'rgba(170,200,255,0.55)';
  ctx.beginPath();
  ctx.arc(0, r * 0.8, Math.max(0.6, r * 0.09), 0, Math.PI * 2);
  ctx.fill();
  // Four spokes.
  ctx.lineWidth = Math.max(0.5, r * 0.05);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ctx.strokeStyle = shade(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9 * tilt);
    ctx.stroke();
  }
  // The ring, a continuous band, in segments so the lit side is brighter.
  ctx.lineWidth = Math.max(0.8, r * 0.16);
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 1.05) / 24) * Math.PI * 2;
    ctx.strokeStyle = shade((a0 + a1) / 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * tilt, 0, a0, a1);
    ctx.stroke();
  }
  // The hub.
  ctx.fillStyle = shade(lit);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.8, r * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The picture held still this long (s): the page is at rest, not between two frames of a glide. */
const IDLE_S = 0.3;

const horizonScene: SceneController = ({ el, mode }) => {
  const q = <T extends Element>(s: string): T | null => el.querySelector<T>(s);
  const glCanvas = q<HTMLCanvasElement>('[data-gl]');
  const fxCanvas = q<HTMLCanvasElement>('[data-fx]');
  const shake = q<HTMLElement>('[data-shake]');
  const flash = q<HTMLElement>('[data-flash]');
  const vignette = q<HTMLElement>('[data-vignette]');
  const hud = q<HTMLElement>('[data-hud]');
  const hint = q<HTMLElement>('[data-hint]');
  const stillPlanet = q<HTMLElement>('.still.planet');
  const dist = q<HTMLElement>('[data-dist]');
  const time = q<HTMLElement>('[data-time]');
  const hull = q<HTMLElement>('[data-hull]');
  const hullRow = q<HTMLElement>('[data-hull-row]');
  const hullBar = q<HTMLElement>('[data-hull-bar]');
  const beats = [...el.querySelectorAll<HTMLElement>('[data-beat]')];
  // Where the first line sits, so the wormhole settles beside it, never over it: read from
  // its text (not its full-width block), relative to the middle of the picture as the shader
  // sees it. Layout is read here, off the frame loop: on a resize, once the fonts are in and
  // when the scene shows (src/scenes/horizon/worm.ts keeps the sphere clear of it).
  const titleBox: TitleBox = { ...DEFAULT_TITLE };
  /** The scene's size in CSS px, kept by the resize observer so frames never read layout. */
  const size = { w: el.clientWidth, h: el.clientHeight };
  const measureTitle = (): void => {
    const first = beats[0];
    if (!first) return;
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const line of first.children) {
      const range = document.createRange();
      range.selectNodeContents(line);
      const r = range.getBoundingClientRect();
      if (r.width < 1) continue;
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
      top = Math.min(top, r.top);
      bottom = Math.max(bottom, r.bottom);
    }
    if (!Number.isFinite(left)) return;
    // Off, the line waits a few px lower (its fade in slides it up): measure where it rests.
    const lift = first.hasAttribute('data-on')
      ? 0
      : new DOMMatrixReadOnly(getComputedStyle(first).transform).m42;
    const box = el.getBoundingClientRect();
    if (box.height < 1) return;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    titleBox.half = Math.max(cx - left, right - cx) / box.height;
    titleBox.top = (cy - top + lift) / box.height;
    titleBox.bottom = (cy - bottom + lift) / box.height;
  };
  new ResizeObserver((entries) => {
    const box = entries[0]?.contentRect;
    if (box) {
      size.w = box.width;
      size.h = box.height;
    }
    measureTitle();
  }).observe(el);
  void document.fonts?.ready.then(measureTitle);
  document.fonts?.addEventListener('loadingdone', measureTitle);
  const alerts = [...el.querySelectorAll<HTMLElement>('[data-alert]')];
  const bright = (on: boolean): void => {
    document.documentElement.toggleAttribute('data-bright-view', on);
  };
  if (!glCanvas || !fxCanvas) return {};

  const reduce = mode === 'fade';
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const fx = fxCanvas.getContext('2d');
  const slot = createGlSlot(glCanvas);
  const flare = createFlare();

  let p = 0;
  /** How long the picture has held still (s): at rest at a stop once it passes IDLE_S. */
  let held = 0;
  /** The progress the last frame drew, and how fast it moves (progress per second). */
  let drawn = 0;
  let speed = 0;
  let beat = 0;
  let alertsUp = -1;
  let renderer: Renderer | null = null;
  /** The renderer could not be built (no WebGL): the loop still runs the 2D effects. */
  let failed = false;
  /** Turns quality down under 50 fps and back up once frames have room (quality.ts). */
  const control = createQualityControl(
    coarse ? { scale: 0.55, steps: 120, bonus: 0.25 } : { scale: 0.75, steps: 200, bonus: 0.25 },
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
  let clock = 0;
  let diskTime = 0;
  /** How far the disk's clouds have rushed past the camera, in radii along the orbit. */
  let flow = 0;
  let burst = 0;
  const look = { x: 0, y: 0 };
  const operator: Operator = { fw: [0, 0, -1], fov: 0.2, ready: false, shot: 0 };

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
    const f = horizonFrame(shown, w / Math.max(1, h));
    // Moving fast through the wormhole, the sparks rush faster; in the calm they slow away to
    // nothing, and the still sky does not move at all.
    const rush = (1 + f.turbulence * 2) * (1 - f.calm * 0.9) * (1 - f.still);
    clock += dt * (reduce ? 0.3 : (1 + Math.min(5, Math.abs(speed) * 40)) * rush);
    diskTime += dt * (reduce ? 0.25 : 1);
    // Skimming the disk the clouds rush past, faster and faster towards the dive.
    flow += dt * (reduce ? 0.1 : 0.3 + 2.6 * Math.pow(f.rush, 1.5));

    // In the tunnel the view shakes and bright parts of the universe flash past.
    if (!reduce && f.turbulence > 0.3 && Math.random() < dt * 2.5) burst = 1;
    burst = Math.max(0, burst - dt * 4);
    const quake = reduce ? 0 : f.turbulence * 9 + Math.pow(f.fall, 2) * 18;
    if (pointer.active) {
      look.x += ((pointer.x / Math.max(1, w) - 0.5) * 2 - look.x) * 0.05;
      look.y += ((0.5 - pointer.y / Math.max(1, h)) * 2 - look.y) * 0.05;
    }
    const lay = departureLayout(f, w / Math.max(1, h), look, operator, dt, titleBox);
    if (shake) {
      shake.style.transform =
        quake > 0.2
          ? // Scaled up a little so the shaken picture never shows its edge (a dark strip
            // under the header): quake is at most a few px either way.
            `translate(${((Math.random() - 0.5) * quake).toFixed(1)}px, ${((Math.random() - 0.5) * quake).toFixed(1)}px) scale(1.03)`
          : '';
    }
    if (flash) flash.style.opacity = String(smooth(FLASH_FROM, 1, shown));
    if (vignette) vignette.style.opacity = String(f.fall * 0.9);

    if (renderer) {
      const r = renderer;
      // The wall runs as the procedural one does (0.44 of depth per unit of clock, pi of depth
      // to a texture height), and the scroll through the tunnel moves it too, so scrubbing
      // back and forth reads as moving through it.
      const tubeV = (clock * 0.44) / Math.PI + (shown - MOUTH_AT) * 20;
      const args = [f, diskTime, clock, flow, lay, burst * f.turbulence, tubeV, idle] as const;
      if (r.draw(...args)) {
        if (!redraw) slot.drawn();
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
    drawFx(f, w, h, lay);
  };

  function drawFx(f: HorizonFrame, w: number, h: number, lay: Layout): void {
    if (!fx || !fxCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (fxCanvas.width !== Math.round(w * dpr) || fxCanvas.height !== Math.round(h * dpr)) {
      fxCanvas.width = Math.round(w * dpr);
      fxCanvas.height = Math.round(h * dpr);
    }
    fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.clearRect(0, 0, w, h);
    if (!renderer) return;
    const ship = lay.saturn.ship;
    if (ship && f.planet > 0.01)
      drawShip(fx, w / 2 + ship.x * h, h / 2 - ship.y * h, ship.r * h, ship.lx, ship.ly);
    // In the planet's sky (up to the wormhole's mouth) the flare belongs to the Sun; the
    // camera's moves carry it across the lens.
    if (f.inside < 0.99 && f.warp > 0.5) {
      const sun = lay.saturn.sun;
      if (sun.seen > 0.01) {
        flare(
          fx,
          w / 2 + sun.x * h,
          h / 2 - sun.y * h,
          w,
          h,
          (1 - f.inside) * f.dawn * sun.seen,
          lay.saturn.unit * h,
        );
      }
      return;
    }
    // In the still sky the shader draws the star's thin streak alone (keyframe 10), the same
    // at the calm's end and at the next stop. The lens flare grows in as the camera closes in
    // on the star and fades as the point resolves into the disk and the shadow.
    const star = f.star * (1 - f.focus) * f.lens;
    if (star > 0.01) flare(fx, w / 2 + f.sx * h, h / 2 - f.sy * h, w, h, star, 0.5 * h);
  }

  const run = (): void => {
    if (!raf && visible && (renderer || failed)) {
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
      slot.free(false);
      if (noWebgl) noWebgl.hidden = false;
    }
    run();
  };
  /** Give the context back, leaving the last frame as a still over the canvas. */
  const free = (): void => {
    stop();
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
      if (built) settle.wait(start);
      else start();
    },
    onRest() {
      settle.rest();
    },
    onFree() {
      live = false;
      settle.cancel();
      free();
    },
    onShow() {
      visible = true;
      measureTitle();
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
    onProgress(progress) {
      p = progress;
      if (!interacted && p > 1e-4) onFirstSign();
      const b = beatAt(p);
      if (b !== beat) {
        beat = b;
        beats.forEach((node, i) => node.toggleAttribute('data-on', i === b));
      }
      if (hint) hint.style.opacity = p < 0.02 ? '1' : '0';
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
      // The planet's shots are cutscenes; the way out to the wormhole is the visitor's own.
      const f = horizonFrame(p, size.w / Math.max(1, size.h));
      el.toggleAttribute('data-cutscene', !reduce && f.shot2 < UNDER_END && f.planet > 0.5);
      // The still planet follows the film: dark first, then the planet comes up with the dawn,
      // as the shader draws it (planet times dawn). A still lit at the first stop would go dark
      // when the shader took over and come back on the next gesture.
      if (stillPlanet)
        stillPlanet.style.opacity = p < CALM_END ? (f.planet * f.dawn).toFixed(3) : '';
      hud?.toggleAttribute('data-on', f.fall > 0.02 && f.fall < 0.97);
      // The tunnel is bright behind the header: it drops its difference blend for plain text
      // with a shadow while we are in it (Horizon.astro). The landing never sets this.
      bright(f.inside > 0.2 && f.calm < 0.9);
      const ins = instruments(f);
      // Before the fall no alert is up: a cut back from the fall (reduced motion, an anchor)
      // clears them too.
      if (f.fall > 0) {
        if (dist) dist.textContent = `${ins.distance.toFixed(2)} rs`;
        if (time) time.textContent = `×${ins.dilation.toFixed(3)}`;
        if (hull) hull.textContent = `${ins.hull}%`;
        if (hullBar) hullBar.style.transform = `scaleX(${ins.hull / 100})`;
        hullRow?.toggleAttribute('data-bad', ins.hull < 50);
      }
      if (ins.alerts !== alertsUp) {
        alertsUp = ins.alerts;
        alerts.forEach((a, i) => a.toggleAttribute('data-on', i < ins.alerts));
      }
    },
  };
};

export default horizonScene;
