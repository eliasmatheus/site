/**
 * Horizon camera and effects at a point of the scene's progress (beats.ts holds the stops):
 * the departure, the star that turns out to be a black hole, the orbit over its disk and, from
 * there, the passage's first stops (src/scenes/passage): past the line, the dive and the dark.
 * Pure functions, no DOM. Only the scene loads this module.
 */
import { flowAt, exposureAt, horizonS } from '../passage/timing';
import { holeFraming, HOLE_UNTIL, isTall } from '../passage/pose';
import {
  ARRIVE_END,
  atQ,
  CALM_END,
  DEPARTURE_END,
  GLOW_Q,
  MOUTH_AT,
  ORBIT_Q,
  PLANET_END,
  Q_START,
  TUNNEL_END,
} from './beats';

/**
 * The first stop is already lit (a rim of the planet against the Sun from the first paint); the
 * first gesture opens the exposure the rest of the way by DAWN_END.
 */
export const DAWN_END = 0.03;
/** The first line is on from the start; coming from the landing it waits for the stage (CSS). */
export const TITLE_AT = 0;
/** The film's frame holds for a moment once the planet is up, then the slow pan starts. */
export const PAN_FROM = 0.042;
/**
 * The first line rides only the first stop: it fades out over the first gesture (from
 * TITLE_FADES to TITLE_LEAVES, tied to the progress, not to a clock), while the planet opens up.
 * The planet's takes then read whole, with no line over any of them (#109).
 */
export const TITLE_FADES = 0.012;
export const TITLE_LEAVES = 0.036;
/** The ringed planet against the light: the camera pans until it sits in the middle. */
export const PAN_END = 0.1;

/** Black hole timeline at scene progress p (Q_START before the departure ends). */
const qAt = (p: number): number =>
  p <= DEPARTURE_END
    ? Q_START
    : Q_START + ((p - DEPARTURE_END) / (1 - DEPARTURE_END)) * (1 - Q_START);

export interface Framing {
  /** Camera distance from the hole, in Schwarzschild radii. */
  dist: number;
  tilt: number;
  yaw: number;
  roll: number;
  /** Where the hole sits on screen, as a fraction of the height. */
  sx: number;
  sy: number;
  fov: number;
}

export interface HorizonFrame extends Framing {
  /**
   * 1 while the departure's program draws, 0 once the black hole's takes over: in the still
   * sky, which both draw the same, just before the star's stop.
   */
  warp: number;
  /** The far-off star that turns out to be the hole: 0 unseen, 1 bright. */
  star: number;
  /** 0 the hole is a point of light, 1 it has resolved into the disk and the shadow. */
  focus: number;
  /**
   * The lens flare round the star (flare.ts), 0 to 1: none in the still sky, which keeps
   * keyframe 10's thin streak only, so the rest after the tunnel and the still sky are the same
   * image; it grows as the camera closes in on the star.
   */
  lens: number;
  /** Close over the disk: 0 far, 1 skimming it (its clouds show up close). */
  near: number;
  /** How fast the clouds rush under the camera, 0 to 1. */
  rush: number;
  /** The exposure: 0.68 at the first stop, opening to 1 with the first gesture. */
  dawn: number;
  /** The ringed planet: 1 in view, 0 gone. */
  planet: number;
  /** The camera's pan until the planet is in the middle, 0 to 1. */
  pan: number;
  /** The zoom and the flight under the rings, 0 to 1. */
  zoom: number;
  /** The whole flight past the planet, linear, 0 to 1 (the camera eases it as one move). */
  flight: number;
  /** Approaching the wormhole, 0 far to 1 at its mouth. */
  approach: number;
  /** Past the planet to the wormhole's mouth, linear, 0 to 1 (the camera turns to face it). */
  beyond: number;
  /** How much of the wormhole shows, 0 (a faint lens) to 1 (all its light). */
  reveal: number;
  /**
   * The plunge, past the mouth's stop: 0 the sphere waits beside the title (keyframe 08), 1 it
   * fills the view and we are through.
   */
  enter: number;
  /** 0 outside the sphere, 1 in the tunnel. */
  inside: number;
  /** Shaking and flashes in the tunnel, 0 to 1. */
  turbulence: number;
  /** The calm after it: 1 once the tunnel has slowed and opened. */
  calm: number;
  /** A still sky, 1 at the end of the departure. */
  still: number;
  /** The passage's second (src/scenes/passage/timing.ts), -1 before its first stop (A). */
  s: number;
  /** The exposure's gain before tone mapping: 1 in orbit, 0 black (the passage's E). */
  gain: number;
}

// The Off-axis view; then down over the disk, skimming it ever faster along the orbit (yaw is
// the camera's place round the hole); then a dive to the center.
const OFF: Framing = { dist: 15, tilt: 0.055, yaw: 0.5, roll: -0.48, sx: 0.3, sy: 0.12, fov: 0.95 };
const ORBIT: Framing = {
  dist: 7.2,
  tilt: 0.16,
  yaw: 1.1,
  roll: -0.14,
  sx: -0.04,
  sy: 0.2,
  fov: 1.3,
};
/** The orbit's lens, the passage's reference: 62° wide, 78° upright (pose.ts, A). */
const orbitFov = (aspect: number): number => holeFraming(0, aspect).fov;
/**
 * How far the star is when it first shows (the whole disk under a pixel) and at the next stop
 * (a few pixels: the lens has started to bend the stars round it), in radii.
 */
const STAR_DIST = 12000;
/** Where the black hole's program takes over: the still sky is all there is by then. */
export const SKY_SWAP = DEPARTURE_END - 0.01;
const GLOW_DIST = 350;
/**
 * The plunge, in the autopilot's first second (src/engine/pacing.ts eases it out of the stop):
 * the sphere moves towards the middle from ENTER_FROM, about 0.45 s in, and fills the view by
 * ENTER_END, about 1 s in. The first line is long gone by then (TITLE_LEAVES).
 * worm.test.ts checks the timing.
 */
export const ENTER_FROM = MOUTH_AT + 0.003;
export const ENTER_END = MOUTH_AT + 0.016;
/** Between these distances the point of light gives way to the ray-marched hole. */
const POINT_UNTIL = 4000;
const RESOLVED_AT = 250;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixLog = (a: number, b: number, t: number): number => a * Math.pow(b / a, t);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Camera and effects at progress p, for a screen of the given width over height. `offset` is
 * how far past the last stop the flight out has gone (0 to 1): the seam, drawn by the
 * tesseract's renderer.
 */
export function horizonFrame(p: number, aspect: number, offset = 0): HorizonFrame {
  // The black hole's own timeline ends at the orbit: past it, the passage's clock runs.
  const q = Math.min(qAt(p), ORBIT_Q);
  const s = horizonS(p, offset);
  // Linear: the way down is three gestures, and the engine's glide eases each one.
  const orbit = clamp((q - ARRIVE_END) / (ORBIT_Q - ARRIVE_END), 0, 1);
  const pass = s >= 0 ? holeFraming(Math.min(s, HOLE_UNTIL), aspect) : null;
  const at = (key: keyof Framing): number => {
    if (pass) return pass[key];
    if (key === 'fov') return mix(OFF.fov, orbitFov(aspect), orbit);
    return mix(OFF[key], ORBIT[key], orbit);
  };
  // The star is so far that it is a point; as it closes in the lens shows round it, then the
  // disk and the shadow resolve, at the Off-axis view.
  // It sits where the hole will be, so the reveal happens in place.
  const swell = smooth(Q_START, GLOW_Q, q);
  const sharpen = smooth(GLOW_Q, ARRIVE_END, q);
  const far =
    q < ARRIVE_END
      ? sharpen > 0
        ? mixLog(GLOW_DIST, OFF.dist, sharpen)
        : mixLog(STAR_DIST, GLOW_DIST, swell)
      : 0;
  const focus =
    q < ARRIVE_END
      ? smooth(Math.log(POINT_UNTIL), Math.log(RESOLVED_AT), Math.log(far || OFF.dist))
      : 1;
  // On narrow screens the hole moves less off-center and the camera stays a bit farther.
  const narrow = Math.min(1, aspect / 1.2);
  // The flow V (0 to 10) rushes the disk's clouds past: 5 at the orbit, as before it.
  const flow = s >= 0 ? flowAt(s) / 7.5 : smooth(ARRIVE_END, ORBIT_Q, q) * 0.67;
  return {
    dist: (far || at('dist')) * (isTall(aspect) ? 1.2 : 1),
    tilt: at('tilt'),
    yaw: at('yaw'),
    roll: at('roll'),
    sx: at('sx') * narrow,
    // Upright, the hole sits lower so the orbit's view of it is not cut off at the top.
    sy: at('sy') * (aspect < 0.8 ? 0.6 : 1),
    fov: at('fov'),
    warp: p < SKY_SWAP ? 1 : 0,
    // It shows as the tunnel opens onto the still sky (keyframe 10), full by the calm's end,
    // where the visitor gets the scroll back.
    star: smooth(TUNNEL_END + 0.01, CALM_END, p),
    focus,
    lens: smooth(DEPARTURE_END, atQ(GLOW_Q), p),
    near: smooth(ARRIVE_END + 0.02, ORBIT_Q - 0.02, q),
    rush: flow,
    // Lit from the first paint (a rim against the Sun), the exposure opening with the first move.
    dawn: 0.68 + 0.32 * smooth(0, DAWN_END, p),
    // No fade in: the planet comes into view because we fly towards it.
    planet: 1 - smooth(PLANET_END - 0.01, PLANET_END + 0.01, p),
    // The film's frame holds for a moment once it is up, then the slow pan.
    pan: smooth(PAN_FROM, PAN_END, p),
    zoom: smooth(PAN_END, PLANET_END, p),
    flight: clamp(p / PLANET_END, 0, 1),
    approach: smooth(PLANET_END - 0.01, MOUTH_AT, p),
    beyond: clamp((p - PLANET_END) / (MOUTH_AT - PLANET_END), 0, 1),
    reveal: smooth(PLANET_END, MOUTH_AT - 0.015, p),
    // The mouth's stop holds the whole sphere; the autopilot then plunges into it (about
    // three quarters of a second). The sphere becomes the tunnel's mouth: the tunnel shows
    // through it as it grows, so the way in keeps its perspective, with no fade over the view.
    enter: smooth(ENTER_FROM, ENTER_END, p),
    inside: smooth(ENTER_FROM + 0.002, ENTER_END - 0.004, p),
    turbulence:
      smooth(ENTER_END - 0.006, ENTER_END + 0.012, p) *
      (1 - smooth(TUNNEL_END - 0.02, TUNNEL_END, p)),
    calm: smooth(TUNNEL_END, CALM_END, p),
    still: smooth(CALM_END, DEPARTURE_END - 0.02, p),
    s,
    gain: s >= 0 ? exposureAt(s) : 1,
  };
}

/** Which copy beat is on at progress p (index into the content beats), or -1. */
// The first line rides the departure; the others keep their place on the black hole's own
// timeline (q).
const BEAT_RANGES_Q: readonly (readonly [number, number])[] = [
  [0.33, 0.43],
  [0.43, 1.01],
];
export const BEAT_RANGES: readonly (readonly [number, number])[] = [
  // The first line rides the first stop only and is gone before the pan (beats.ts).
  [TITLE_AT, TITLE_LEAVES],
  ...BEAT_RANGES_Q.map(([a, b]) => [atQ(a), atQ(b)] as const),
];

/**
 * The passage's lines in its seconds (stops.ts): the point of no return on A, gone by 0.25 s;
 * past the line on B, in on the way there and gone by 1.18 s; "Eject" on the window's arc,
 * 2.65 s to 3.32 s. Each is an opacity, tied to the clock, not a toggle.
 */
export function passageLines(s: number): [noReturn: number, pastLine: number, eject: number] {
  if (s < 0) return [1, 0, 0];
  return [
    1 - smooth(0.05, 0.25, s),
    smooth(0.45, 0.8, s) * (1 - smooth(1.0, 1.18, s)),
    smooth(2.62, 2.72, s) * (1 - smooth(3.22, 3.32, s)),
  ];
}

export function beatAt(p: number): number {
  return BEAT_RANGES.findIndex(([from, to]) => p >= from && p < to);
}
