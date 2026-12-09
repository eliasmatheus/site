/**
 * Horizon camera and effects at a point of the scene's progress (beats.ts holds the stops):
 * the departure, the star that turns out to be a black hole, the orbit over its disk, the
 * fall and the instruments. Pure functions, no DOM. Only the scene loads this module.
 */
import {
  ARRIVE_END,
  atQ,
  CALM_END,
  DAWN_END,
  DEPARTURE_END,
  DIVE_START,
  FALL_START,
  GLOW_Q,
  MOUTH_AT,
  ORBIT_Q,
  PAN_END,
  PLANET_END,
  Q_START,
  TITLE_AT,
  TUNNEL_END,
} from './beats';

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
  /** 1 during the departure, 0 once the still sky has given way to the black hole's. */
  warp: number;
  /** The far-off star that turns out to be the hole: 0 unseen, 1 bright. */
  star: number;
  /** How defocused the far-off light is, in fractions of the screen height. */
  blur: number;
  /** 0 a soft far-off light, 1 the black hole in sharp focus (ray marched). */
  focus: number;
  /** Close over the disk: 0 far, 1 skimming it (its clouds show up close). */
  near: number;
  /** How fast the clouds rush under the camera, 0 to 1. */
  rush: number;
  /** The stars coming up out of the dark, 0 to 1. */
  dawn: number;
  /** The ringed planet: 1 in view, 0 gone. */
  planet: number;
  /** The camera's pan until the planet is in the middle, 0 to 1. */
  pan: number;
  /** The zoom and the flight under the rings, 0 to 1. */
  zoom: number;
  /** The whole flight past the planet, linear, 0 to 1 (the camera eases it as one move). */
  flight: number;
  /** After the cut: the flyby, linear, 0 to 1. */
  shot2: number;
  /** Approaching the wormhole, 0 far to 1 at its mouth. */
  approach: number;
  /** Past the planet to the wormhole's mouth, linear, 0 to 1 (the camera turns to face it). */
  beyond: number;
  /** How much of the wormhole shows, 0 (a faint lens) to 1 (all its light). */
  reveal: number;
  /** 0 outside the sphere, 1 in the tunnel. */
  inside: number;
  /** Shaking and flashes in the tunnel, 0 to 1. */
  turbulence: number;
  /** The calm after it: 1 once the tunnel has slowed and opened. */
  calm: number;
  /** A still sky, 1 at the end of the departure. */
  still: number;
  /** 0 before the fall, 1 at the end. */
  fall: number;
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
const SKIM: Framing = {
  dist: 6.4,
  tilt: 0.12,
  yaw: 2.1,
  roll: -0.22,
  sx: -0.08,
  sy: 0.22,
  fov: 1.45,
};
const DIVE: Framing = { dist: 2.4, tilt: 0.02, yaw: 2.7, roll: -0.05, sx: 0, sy: 0, fov: 1.25 };
/** How far the star is when it first shows, and when it has become a glow, in radii. */
const STAR_DIST = 12000;
const GLOW_DIST = 60;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixLog = (a: number, b: number, t: number): number => a * Math.pow(b / a, t);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Camera and effects at progress p, for a screen of the given width over height. */
export function horizonFrame(p: number, aspect: number): HorizonFrame {
  const q = qAt(p);
  const orbit = smooth(ARRIVE_END, ORBIT_Q, q);
  // Skimming speeds up: the camera covers more of the orbit each moment.
  const skim = Math.pow(clamp((q - ORBIT_Q) / (DIVE_START - ORBIT_Q), 0, 1), 1.6);
  const dive = smooth(DIVE_START, 1, q);
  const at = (key: keyof Framing): number => {
    if (dive > 0) return mix(SKIM[key], DIVE[key], Math.pow(dive, 1.3));
    if (skim > 0) return mix(ORBIT[key], SKIM[key], skim);
    return mix(OFF[key], ORBIT[key], orbit);
  };
  // The star is so far that it is a point; it closes in to a glow, then to the Off-axis view.
  // It sits where the hole will be, so the reveal happens in place.
  const swell = smooth(Q_START, GLOW_Q, q);
  const sharpen = smooth(GLOW_Q, ARRIVE_END, q);
  const far =
    q < ARRIVE_END
      ? sharpen > 0
        ? mixLog(GLOW_DIST, OFF.dist, sharpen)
        : mixLog(STAR_DIST, GLOW_DIST, swell)
      : 0;
  const focus = smooth(GLOW_Q + 0.005, ARRIVE_END - 0.01, q);
  // On narrow screens the hole moves less off-center and the camera stays a bit farther.
  const narrow = Math.min(1, aspect / 1.2);
  return {
    dist: (far || at('dist')) * (aspect < 0.8 ? 1.2 : 1),
    tilt: at('tilt'),
    yaw: at('yaw'),
    roll: at('roll'),
    sx: at('sx') * narrow,
    // Upright, the hole sits lower so the orbit's view of it is not cut off at the top.
    sy: at('sy') * (aspect < 0.8 ? 0.6 : 1),
    fov: at('fov'),
    // The still sky stays through the star; it gives way to the black hole's sky as the star
    // swells into a glow.
    warp: 1 - smooth(DEPARTURE_END + 0.004, atQ(GLOW_Q) - 0.008, p),
    star: smooth(CALM_END, DEPARTURE_END - 0.01, p),
    blur: 0.06 * swell * (1 - focus),
    focus,
    near: smooth(ARRIVE_END + 0.02, ORBIT_Q - 0.02, q) * (1 - smooth(0.9, 1, q)),
    rush: smooth(ARRIVE_END, DIVE_START, q),
    dawn: smooth(0, DAWN_END, p),
    // No fade in: the planet comes into view because we fly towards it.
    planet: 1 - smooth(PLANET_END - 0.01, PLANET_END + 0.01, p),
    // The film's frame holds for a moment once it is up, then the slow pan.
    pan: smooth(DAWN_END + 0.012, PAN_END, p),
    zoom: smooth(PAN_END, PLANET_END, p),
    flight: clamp(p / PLANET_END, 0, 1),
    shot2: clamp((p - PAN_END) / (PLANET_END - PAN_END), 0, 1),
    approach: smooth(PLANET_END - 0.01, MOUTH_AT, p),
    beyond: clamp((p - PLANET_END) / (MOUTH_AT - PLANET_END), 0, 1),
    reveal: smooth(PLANET_END, MOUTH_AT - 0.015, p),
    inside: smooth(MOUTH_AT - 0.012, MOUTH_AT + 0.012, p),
    turbulence:
      smooth(MOUTH_AT, MOUTH_AT + 0.03, p) * (1 - smooth(TUNNEL_END - 0.02, TUNNEL_END, p)),
    calm: smooth(TUNNEL_END - 0.01, CALM_END, p),
    still: smooth(CALM_END, DEPARTURE_END - 0.02, p),
    fall: smooth(FALL_START, 1, q),
  };
}

export interface Instruments {
  /** Distance in Schwarzschild radii. */
  distance: number;
  /** How fast a clock here runs compared with one far away. */
  dilation: number;
  /** Hull integrity, 0 to 100. */
  hull: number;
  /** How many alerts are up. */
  alerts: number;
}

/** When each alert shows, as a fraction of the fall. */
export const ALERT_AT = [0.1, 0.35, 0.55, 0.75] as const;

export function instruments(f: HorizonFrame): Instruments {
  const distance = (f.dist / 1.73) * 1.6;
  return {
    distance,
    dilation: Math.sqrt(Math.max(0.0001, 1 - 1 / Math.max(1.0001, distance))),
    hull: Math.max(0, Math.round(100 - f.fall * 96)),
    alerts: ALERT_AT.filter((at) => f.fall >= at).length,
  };
}

/** Which copy beat is on at progress p (index into the content beats), or -1. */
// The first line rides the departure; the others keep their place on the black hole's own
// timeline (q).
const BEAT_RANGES_Q: readonly (readonly [number, number])[] = [
  [0.33, 0.45],
  [0.45, 0.7],
  [0.86, 1.01],
];
export const BEAT_RANGES: readonly (readonly [number, number])[] = [
  [TITLE_AT, TUNNEL_END - 0.01],
  ...BEAT_RANGES_Q.map(([a, b]) => [atQ(a), atQ(b)] as const),
];

export function beatAt(p: number): number {
  return BEAT_RANGES.findIndex(([from, to]) => p >= from && p < to);
}
