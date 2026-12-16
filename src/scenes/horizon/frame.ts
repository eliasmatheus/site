/**
 * Horizon camera and effects at a point of the scene's progress (beats.ts holds the stops):
 * the departure, the star that turns out to be a black hole, the orbit over its disk and, from
 * there, the passage's first stops (src/scenes/passage): past the line, the dive and the dark.
 * Pure functions, no DOM. Only the scene loads this module.
 */
import { flowAt, exposureAt, horizonT, legacy, worldAt } from '../passage/timing';
import { holeFraming, isTall } from '../passage/pose';
import { T } from '../passage/stops';
import {
  ARRIVE_END,
  atQ,
  CALM_END,
  DEPARTURE_END,
  DESCENT_Q,
  GLOW_Q,
  MOUTH_AT,
  ORBIT_Q,
  PLANET_END,
  Q_START,
  TUNNEL_END,
} from './beats';
import { ENTRY_P, entryAt, monotone } from './worm';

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
  /** The view turned off the hole, right and up (radians): 0 faces it (passage, pose.ts). */
  lookX: number;
  lookY: number;
}

export interface HorizonFrame extends Framing {
  /** The skim's local gain on the gas (shader.ts, uVein), 0 to 1. */
  vein: number;
  /** How much of the light bent round the hole shows (shader.ts, uBent): 1 in orbit. */
  bent: number;
  /**
   * The near light's gain (E, timing.ts): the cabin, the last reflection, the suit. `gain` is
   * the far world's; they part only between C and D.
   */
  light: number;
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
  /** Close over the disk: 0 far, 1 skimming it (its clouds show up close); past 1, a wider patch. */
  near: number;
  /** The disk's outer edge, in radii: 14, smaller as the camera falls in (sky at the sides). */
  outer: number;
  /** How fast the clouds rush under the camera, 0 to 1. */
  rush: number;
  /** The exposure: 0.68 at the first stop, opening to 1 with the first gesture. */
  dawn: number;
  /**
   * Linear gain before the tone mapping (E in the handoff of 15/12/2026): it closes a little
   * through the plunge and on the way to the star, and is 1 at every stop. From the orbit on
   * it is the passage's E (src/scenes/passage/timing.ts): 0 is black.
   */
  gain: number;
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
   * The plunge, past the mouth's stop: 0 the sphere waits at its spot (keyframe 08), 1 its
   * border has left the screen. One radial coordinate (worm.ts, entryAt).
   */
  enter: number;
  /**
   * How far the opening onto the tunnel has spread from the sphere's core, 0 closed to 1 past
   * its border: the glass and the wall share the sphere in between.
   */
  inside: number;
  /** The ship leaving the bottom of the picture at the plunge, 0 to 1 (the bars go with it). */
  aboard: number;
  /**
   * How far the cockpit's window frame has risen from under the bottom edge, 0 to 1: with the
   * opening, and down again in the calm. It rises, it never fades in.
   */
  cabin: number;
  /** Shaking and flashes in the tunnel, 0 to 1. */
  turbulence: number;
  /** The calm after it: 1 once the tunnel has slowed and opened. */
  calm: number;
  /** A still sky, 1 at the end of the departure. */
  still: number;
  /** The passage's second on the older clock (src/scenes/passage/timing.ts), -1 before A. */
  s: number;
  /** The same moment on the plan's clock (T, with B1 and B2), -1 before A. */
  t: number;
}

// The Off-axis view; then down over the disk, skimming it ever faster along the orbit (yaw is
// the camera's place round the hole); then a dive to the center.
const OFF: Framing = {
  dist: 15,
  tilt: 0.055,
  yaw: 0.5,
  roll: -0.48,
  sx: 0.3,
  sy: 0.12,
  fov: 0.95,
  lookX: 0,
  lookY: 0,
};
/** The Off-axis view as the screen frames it: farther upright, the hole less off center. */
const offOn = (aspect: number): Framing => ({
  ...OFF,
  dist: OFF.dist * (isTall(aspect) ? 1.2 : 1),
  sx: OFF.sx * Math.min(1, aspect / 1.2),
  sy: OFF.sy * (isTall(aspect) ? 0.6 : 1),
});
/** The lens the descent closed in with (#135), before it eases into A's. */
const DESCENT_FOV = 1.3;
/** Where the clouds' rush would have reached full speed on the old skim (#135's curve). */
const DIVE_RUSH = 0.6;
/**
 * How far the star is when it first shows (the whole disk under a pixel) and at the next stop
 * (a few pixels: the lens has started to bend the stars round it), in radii.
 */
const STAR_DIST = 12000;
/** Where the black hole's program takes over: the still sky is all there is by then. */
export const SKY_SWAP = DEPARTURE_END - 0.01;
/** At the glow's stop the hole is already close enough to tell its shadow from its gold arc. */
const GLOW_DIST = 60;
/**
 * The plunge, in the autopilot's first two seconds (src/engine/pacing.ts eases it out of the
 * stop): the sphere grows from its spot at ENTER_FROM until its border leaves the screen at
 * ENTER_END, about 1.9 s in (worm.ts, ENTRY_P). The first line is long gone by then.
 */
export const ENTER_FROM = MOUTH_AT;
export const ENTER_END = ENTRY_P[3];
/** The ship has left the bottom of the picture, and the bars have gone with it. */
export const ABOARD_AT = 0.372;
/**
 * Out of the tunnel to the Off-axis view in two gestures (no stop at DEPARTURE_END any more):
 * the camera holds its distance until the programs swap, then closes in on a log scale, a
 * monotone cubic through the marks.
 */
const GLOW_P = atQ(GLOW_Q);
const ARRIVE_P = atQ(ARRIVE_END);
const farLog = monotone(
  [CALM_END, SKY_SWAP, GLOW_P, ARRIVE_P],
  [Math.log(STAR_DIST), Math.log(STAR_DIST), Math.log(GLOW_DIST), Math.log(OFF.dist)],
);
/** The streaks of the tunnel are gone in the first fifth of the way to the glow. */
const STILL_AT = CALM_END + (GLOW_P - CALM_END) / 5;
/** E at each mark, from the mouth to the Off-axis view (handoff of 15/12/2026). */
const gainAt = monotone(
  [MOUTH_AT, 0.362, 0.378, 0.393, TUNNEL_END, CALM_END, SKY_SWAP, GLOW_P, ARRIVE_P],
  [1, 0.98, 0.88, 0.82, 0.85, 1, 1, 0.92, 1],
);
/** Between these distances the point of light gives way to the ray-marched hole. */
const POINT_UNTIL = 4000;
const RESOLVED_AT = 250;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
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
  // The passage on the plan's clock (t) and on the older one (s) its later curves use.
  const t = horizonT(p, offset);
  const s = t < 0 ? -1 : legacy(t);
  // Linear: the way down is three gestures, and the engine's glide eases each one.
  const orbit = clamp((q - ARRIVE_END) / (ORBIT_Q - ARRIVE_END), 0, 1);
  // The passage frames the hole for the screen (pose.ts). Down to A the camera comes from the
  // Off-axis view over three gestures, its distance on a log scale: it gets low over the gas
  // and turns its view off the hole on the way, so A is already the skim.
  const A = holeFraming(Math.max(t, 0), aspect);
  const off = offOn(aspect);
  const at = (key: keyof Framing): number => {
    if (t >= 0) return A[key];
    if (key === 'dist') return Math.exp(mix(Math.log(off.dist), Math.log(A.dist), orbit));
    // The lens as before (#135) down to the orbit, eased into A's responsive lens (62° wide,
    // 78° upright) over the last step down.
    if (key === 'fov') {
      const toA = smooth(atQ(DESCENT_Q[1] ?? ORBIT_Q), atQ(ORBIT_Q), p);
      return mix(mix(OFF.fov, DESCENT_FOV, orbit), A.fov, toA);
    }
    return mix(off[key], A[key], orbit);
  };
  // The star is so far that it is a point; as it closes in the lens shows round it, then the
  // disk and the shadow resolve, at the Off-axis view.
  // It sits where the hole will be, so the reveal happens in place.
  const far = p < ARRIVE_P ? Math.exp(farLog(p)) : 0;
  const focus =
    q < ARRIVE_END
      ? smooth(Math.log(POINT_UNTIL), Math.log(RESOLVED_AT), Math.log(far || OFF.dist))
      : 1;
  // The descent's way into the skim, 0 at the first step down, 1 at A.
  const skim = smooth(atQ(DESCENT_Q[0] ?? ORBIT_Q), atQ(ORBIT_Q), p);
  // The flow V (0 to 10) rushes the disk's clouds past: 5 at the orbit, as before it.
  // Down to the orbit the clouds speed up as before (#135); over the last step down they
  // reach the passage's flow at A, so the stop and the pilot after it start from the same.
  const toA = smooth(atQ(DESCENT_Q[1] ?? ORBIT_Q), atQ(ORBIT_Q), p);
  const flow =
    t >= 0 ? flowAt(t) / 7.5 : mix(smooth(ARRIVE_END, DIVE_RUSH, q), flowAt(0) / 7.5, toA);
  return {
    dist: far ? far * (isTall(aspect) ? 1.2 : 1) : at('dist'),
    tilt: at('tilt'),
    yaw: at('yaw'),
    roll: at('roll'),
    sx: at('sx'),
    sy: at('sy'),
    fov: at('fov'),
    lookX: at('lookX'),
    lookY: at('lookY'),
    warp: p < SKY_SWAP ? 1 : 0,
    // It shows as the tunnel opens onto the still sky (keyframe 10), full by the calm's end,
    // where the visitor gets the scroll back.
    star: smooth(TUNNEL_END + 0.01, CALM_END, p),
    focus,
    lens: smooth(SKY_SWAP, GLOW_P, p),
    // The clouds close by spread as the camera falls in: their round patch round it would
    // otherwise show as a circle cutting the streaks (review of #137).
    near:
      smooth(ARRIVE_END + 0.02, ORBIT_Q - 0.02, q) * (t > T.B ? 1 + 5 * smooth(T.B, T.B1, t) : 1),
    // On the way down to the skim the gas loses its cream tops and its dark channels open, the
    // light bent round the hole thins to a hot arc on the shadow's edge and the disk's outer
    // edge comes in, so its horizon shows against the sky (handoff of 16/12/2026).
    vein: skim,
    bent: 1 - 0.8 * skim - (t > 0 ? 0.08 * smooth(T.B, T.B2, t) : 0),
    outer:
      14 -
      7.5 * skim -
      (t > 0
        ? 0.5 * smooth(T.A, T.B, t) + 0.5 * smooth(T.B, T.B1, t) + 0.5 * smooth(T.B1, T.B2, t)
        : 0),
    rush: flow,
    // Lit from the first paint (a rim against the Sun), the exposure opening with the first move.
    dawn: 0.68 + 0.32 * smooth(0, DAWN_END, p),
    // The far world's gain, and from A on the near light's (E) on its own: down to A the
    // plunge's gain eases into the skim's.
    gain: t >= 0 ? worldAt(t) : gainAt(p) * mix(1, worldAt(0), skim),
    light: t >= 0 ? exposureAt(t) : gainAt(p) * mix(1, exposureAt(0), skim),
    // No fade in: the planet comes into view because we fly towards it.
    planet: 1 - smooth(PLANET_END - 0.01, PLANET_END + 0.01, p),
    // The film's frame holds for a moment once it is up, then the slow pan.
    pan: smooth(PAN_FROM, PAN_END, p),
    zoom: smooth(PAN_END, PLANET_END, p),
    flight: clamp(p / PLANET_END, 0, 1),
    approach: smooth(PLANET_END - 0.01, MOUTH_AT, p),
    beyond: clamp((p - PLANET_END) / (MOUTH_AT - PLANET_END), 0, 1),
    reveal: smooth(PLANET_END, MOUTH_AT - 0.015, p),
    // The mouth's stop holds the whole sphere; the autopilot then plunges into it, about two
    // seconds until its border leaves the screen. The sphere becomes the tunnel's mouth: the
    // tunnel opens from its core outwards as it grows, so the way in keeps one perspective.
    enter: entryAt(p, aspect),
    inside: entryAt(p, aspect),
    aboard: clamp((p - MOUTH_AT) / (ABOARD_AT - MOUTH_AT), 0, 1),
    cabin: clamp(entryAt(p, aspect) / 0.45, 0, 1) * (1 - smooth(TUNNEL_END, CALM_END, p)),
    // The shaking starts as the last corner is swallowed and stops at the tunnel's peak.
    turbulence: smooth(ENTER_END, ENTER_END + 0.01, p) * (1 - smooth(0.405, TUNNEL_END, p)),
    calm: smooth(TUNNEL_END, CALM_END, p),
    still: smooth(CALM_END, STILL_AT, p),
    s,
    t,
  };
}

/**
 * How much of the far-off point of light is left, 0 to 1: none once the hole's shadow is wide
 * enough on screen to read on its own (a radius of 1.5 rendered pixels), whatever focus says,
 * so the point never shines through the shadow. shader.ts (pointLeft) does the same sum.
 * `resY` is the picture's height in rendered pixels.
 */
export const SHADOW_EDGE = 2.6;
export function pointLeft(f: Pick<HorizonFrame, 'dist' | 'fov' | 'focus'>, resY: number): number {
  const px = (SHADOW_EDGE / (f.dist * f.fov)) * resY;
  return (1 - f.focus) * (1 - smooth(0.5, 1.5, px));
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
 * The passage's one line on the plan's clock (T, stops.ts): the point of no return on A, gone
 * by 0.25 s, an opacity tied to the clock. Past it no line until the title at G (handoff of
 * 16/12/2026: no repeat at B, no command to eject where there is nothing to do).
 */
export function passageLine(t: number): number {
  return t < 0 ? 1 : 1 - smooth(0.05, 0.25, t);
}

export function beatAt(p: number): number {
  return BEAT_RANGES.findIndex(([from, to]) => p >= from && p < to);
}
