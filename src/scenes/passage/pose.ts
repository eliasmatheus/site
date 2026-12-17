/**
 * Where the camera is and what it sees at each second of the passage (stops.ts). Pure, no DOM
 * and no three.js, so the Horizon and The fall evaluate the very same pose from the same second.
 *
 * Two parts. Up to the dark between C and D, the Horizon's ray marcher: its framing round the
 * hole (`holeFraming`), the cabin round the view and the spray of the ejection. From the dark
 * on, the tesseract's renderer (src/scenes/the-fall/world.ts): a sphere with a slit (D), its
 * shell gone and the lattice bent like a dome under the visitor's boots (E), flattening from
 * the inside out over the seam to the flat mouth (F), then the free fall down the shaft at
 * x = z = 0 along the local -Y: half a turn, levelled by quaternion, a brake, two smaller and
 * smaller sways, afloat at the center looking along the diagonal (G).
 */
import { monotone } from './curve';
import { S, T } from './stops';
import { NAV_DIR, PORTRAIT_LEAN, SHAFT } from '../the-fall/path';

export type V3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rad = (deg: number): number => (deg * Math.PI) / 180;
/** The ray marcher's lens: its rays leave at uFov times the screen point (screen heights). */
const lens = (deg: number): number => 2 * Math.tan(rad(deg) / 2);
/** Upright screens (a phone) get the second of each pair of fields of view. */
export const isTall = (aspect: number): boolean => aspect < 0.8;

// ---------- the ray marcher, A to the black ----------

export interface HoleFraming {
  /** Distance from the hole (Schwarzschild radii): the shadow's size. */
  dist: number;
  /** Where the camera is: its height over the disk (angle from the hole) and round the orbit. */
  tilt: number;
  yaw: number;
  /** Where it looks: turned off the hole to the right and up (radians), and rolled. */
  lookX: number;
  lookY: number;
  roll: number;
  /** Screen shift of the hole (screen heights), from the descent; 0 in the passage. */
  sx: number;
  sy: number;
  /** The lens: rays leave at fov times the screen point (screen heights). */
  fov: number;
}

/**
 * The skim and the fall into the hole (A to the last ray), after the film cut Elias sent
 * (handoff of 16/12/2026): first the light runs along our side and escapes behind, and only
 * then is the sky lost. Three things move on their own curves, never one through another:
 * where the camera is (its height over the gas and its place round the orbit), where it looks
 * (turned off the hole, rolled) and how close it is (the shadow's size). The hole sits up and
 * to the left, out of the frame; its shadow's edge, with the bent image of the disk hugging
 * it, meets the gas right of the middle and runs off by the top right corner as the camera
 * closes in. Each stop is a rest for every curve.
 */
interface Mark {
  t: number;
  dist: number;
  tilt: number;
  yaw: number;
  lookX: number;
  lookY: number;
  roll: number;
  fov: number;
}

const LAST = 4.96;
/** Wide and upright marks, A to the last ray (degrees for the angles, the lens in degrees). */
const SKIM: Record<'wide' | 'tall', readonly Mark[]> = {
  wide: [
    { t: T.A, dist: 4.6, tilt: 4, yaw: -30, lookX: 30, lookY: 6, roll: 0, fov: 62 },
    { t: T.B, dist: 4.1, tilt: 3.2, yaw: -18, lookX: 27, lookY: 4, roll: -5, fov: 64 },
    { t: T.B1, dist: 3.3, tilt: 2.6, yaw: -6, lookX: 22, lookY: 4, roll: -12, fov: 66 },
    { t: T.B2, dist: 2.5, tilt: 2.2, yaw: 4, lookX: 14, lookY: 8, roll: -20, fov: 70 },
    { t: LAST, dist: 1.75, tilt: 2, yaw: 10, lookX: 4, lookY: 6, roll: -24, fov: 74 },
  ],
  tall: [
    { t: T.A, dist: 4.6, tilt: 4, yaw: -30, lookX: 36, lookY: 9, roll: 0, fov: 78 },
    { t: T.B, dist: 4.1, tilt: 3.2, yaw: -18, lookX: 34, lookY: 7, roll: -5, fov: 80 },
    { t: T.B1, dist: 3.3, tilt: 2.6, yaw: -6, lookX: 30, lookY: 6, roll: -12, fov: 82 },
    { t: T.B2, dist: 2.5, tilt: 2.2, yaw: 4, lookX: 24, lookY: 9, roll: -20, fov: 86 },
    { t: LAST, dist: 1.75, tilt: 2, yaw: 10, lookX: 10, lookY: 6, roll: -24, fov: 90 },
  ],
};

/** The last ray: the shadow is past the farthest corner. */
export const LAST_RAY = LAST;

type SkimTrack = { [K in keyof Mark]: (t: number) => number };

/** At rest at every stop (A, B, B1, B2): each curve is a monotone cubic flat at both ends. */
function skimTrack(marks: readonly Mark[]): SkimTrack {
  const stops: number[] = [T.A, T.B, T.B1, T.B2, LAST_RAY];
  const curve = (k: (m: Mark) => number): ((t: number) => number) => {
    const parts = stops.slice(0, -1).map((a, i) => {
      const b = stops[i + 1] ?? LAST_RAY;
      return monotone(
        marks.filter((m) => m.t >= a && m.t <= b).map((m) => [m.t, k(m)] as const),
        true,
      );
    });
    return (t: number): number => {
      let i = 0;
      while (i < parts.length - 1 && t > (stops[i + 1] ?? 0)) i++;
      return parts[i]?.(t) ?? 0;
    };
  };
  return {
    t: (t) => t,
    // The shadow grows on a log scale: the same step reads the same at any distance.
    dist: (
      (log) => (t: number) =>
        Math.exp(log(t))
    )(curve((m) => Math.log(m.dist))),
    tilt: curve((m) => rad(m.tilt)),
    yaw: curve((m) => rad(m.yaw)),
    lookX: curve((m) => rad(m.lookX)),
    lookY: curve((m) => rad(m.lookY)),
    roll: curve((m) => rad(m.roll)),
    fov: curve((m) => lens(m.fov)),
  };
}
const SKIMS = { wide: skimTrack(SKIM.wide), tall: skimTrack(SKIM.tall) };

/** The hole's framing at a second of the plan's clock (T, A to the last ray), for the screen. */
export function holeFraming(t0: number, aspect: number): HoleFraming {
  const k = SKIMS[isTall(aspect) ? 'tall' : 'wide'];
  const t = Math.min(Math.max(t0, 0), LAST_RAY);
  return {
    dist: k.dist(t),
    tilt: k.tilt(t),
    yaw: k.yaw(t),
    lookX: k.lookX(t),
    lookY: k.lookY(t),
    roll: k.roll(t),
    sx: 0,
    sy: 0,
    fov: k.fov(t),
  };
}

/** How much of the window the shadow covers at T (for the cabin's reflection), 0 to 1. */
export const shadowCover = monotone([
  [T.A, 0.2],
  [T.B, 0.25],
  [T.B1, 0.4],
  [T.B2, 0.7],
  [LAST_RAY, 1],
]);

/** The ray marcher draws up to here (on the older clock); past it only the cabin shows. */
export const HOLE_UNTIL = 2.04;

export interface Cabin {
  /** The window's frame round the view, 0 gone to 1. */
  frame: number;
  /** The side pillars come in past the line (B, C). */
  pillars: number;
  /** The red instrument brackets of B, and the thin line left of them in the dark. */
  instrument: number;
  /** Let go in the dark: 0 in place, 1 fallen away below the view. */
  drop: number;
  /** A warm rim on the frame from the light outside (the gain). */
  rim: number;
}

/** `cover`: how much of the view the hole's shadow takes (its light, and the reflection, go). */
export function cabinAt(s: number, gain: number, cover = 0): Cabin {
  return {
    frame: 1 - smooth(4.0, 4.28, s),
    pillars: smooth(0.4, 1.0, s),
    instrument: smooth(0.5, 1.0, s) * (1 - smooth(1.3, 1.9, s) * 0.85) * (1 - smooth(2.2, 2.6, s)),
    drop: smooth(3.98, 4.28, s),
    // In the shut dark of 2 s the frame's silhouette still holds the scale; in the black
    // before D nothing is lit.
    rim: Math.min(1.3, Math.max(gain * (1 - 0.8 * cover), 0.4 * (1 - smooth(3.32, 3.98, s)))),
  };
}

/**
 * After the last ray (handoff of 16/12/2026): no burst in the middle, no new light where the
 * old one went out. Cold dust and a few oblique streaks pass from the top right to the bottom
 * left, fastest just past the last ray, and are gone by 6.8 s. On the plan's clock (T).
 */
export interface Dust {
  /** How much of the dust is lit, 0 to 1 (times the near light). */
  amount: number;
  /** The streaks, 0 to 1: only while the flow is fast. */
  streaks: number;
}

export function dustAt(t: number): Dust {
  return {
    amount: smooth(4.7, 5.2, t) * (1 - smooth(6.2, 6.8, t)),
    streaks: smooth(4.8, 5.1, t) * (1 - smooth(5.6, 6.3, t)),
  };
}

/**
 * The light that passes from one surface to the next (handoff of 16/12/2026): a reflection
 * crossing the window from the top right to the bottom left as the sky is lost, then the last
 * one, a thread of light that crosses the dark while the renderers swap and lands on the suit's
 * fabric as the boots come in. `at` runs 0 (top right) to 1 (bottom left); `width` in
 * fractions of the screen's diagonal. On the plan's clock (T).
 */
export interface Reflection {
  at: number;
  width: number;
  alpha: number;
}

export function reflectAt(t: number): readonly Reflection[] {
  const out: Reflection[] = [];
  // The wide one waits at B2 in the top right corner, where the arc left (faint, but there
  // at rest), then crosses the window as the last ray goes.
  if (t > 3.2 && t < 6.3) {
    const wait = smooth(3.2, T.B2, t);
    out.push({
      at: 0.12 * wait + 0.88 * smooth(4.6, 6.2, t),
      width: 0.14,
      alpha: (0.1 * wait + 0.12 * smooth(4.6, 5.0, t)) * (1 - smooth(5.7, 6.2, t)),
    });
  }
  if (t > 6.2 && t < 8.4) {
    out.push({
      at: 0.08 + 0.62 * smooth(6.2, 8.2, t),
      width: 0.004,
      alpha: smooth(6.25, 6.7, t) * (1 - smooth(7.75, 8.3, t)),
    });
  }
  return out;
}

// ---------- the tesseract, from the dark on ----------

/** The sphere round the tesseract: its radius, and its top on the mouth (y = 0). */
export const RS = 60;
export const CENTER: V3 = [0, -RS, 0];

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A rotation of angle a round the unit axis. */
const axisAngle = (axis: V3, a: number): Quat => {
  const s = Math.sin(a / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)];
};
export const mulQ = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const rotate = (q: Quat, v: V3): V3 => {
  const u: V3 = [q[0], q[1], q[2]];
  const t = scale(cross(u, v), 2);
  return add(add(v, scale(t, q[3])), cross(u, t));
};

/** The camera's turn for a view along fw with up as the screen's up (a camera looks along -z). */
export function lookRotation(fw: V3, up: V3): Quat {
  const z = norm(scale(fw, -1));
  const x = norm(cross(up, z));
  const y = cross(z, x);
  const [m00, m10, m20] = x;
  const [m01, m11, m21] = y;
  const [m02, m12, m22] = z;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const k = 0.5 / Math.sqrt(tr + 1);
    return [(m21 - m12) * k, (m02 - m20) * k, (m10 - m01) * k, 0.25 / k];
  }
  if (m00 > m11 && m00 > m22) {
    const k = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return [0.25 * k, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k];
  }
  if (m11 > m22) {
    const k = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return [(m01 + m10) / k, 0.25 * k, (m12 + m21) / k, (m02 - m20) / k];
  }
  const k = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return [(m02 + m20) / k, (m12 + m21) / k, 0.25 * k, (m10 - m01) / k];
}

export function slerp(a: Quat, b0: Quat, t: number): Quat {
  let b = b0;
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  // The short way round: the view never flips over.
  if (c < 0) {
    b = [-b[0], -b[1], -b[2], -b[3]];
    c = -c;
  }
  if (c > 0.9995) {
    const q: Quat = [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
      a[3] + (b[3] - a[3]) * t,
    ];
    const l = Math.hypot(...q);
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
  const th = Math.acos(c);
  const sa = Math.sin((1 - t) * th) / Math.sin(th);
  const sb = Math.sin(t * th) / Math.sin(th);
  return [
    a[0] * sa + b[0] * sb,
    a[1] * sa + b[1] * sb,
    a[2] * sa + b[2] * sb,
    a[3] * sa + b[3] * sb,
  ];
}

const slerpV = (a: V3, b: V3, t: number): V3 => {
  const c = Math.min(1, Math.max(-1, dot(a, b)));
  const th = Math.acos(c);
  if (th < 1e-4) return a;
  const sa = Math.sin((1 - t) * th) / Math.sin(th);
  const sb = Math.sin(t * th) / Math.sin(th);
  return norm(add(scale(a, sa), scale(b, sb)));
};

/** Seen from D: off to the side and a little above, the sphere three radii away. */
export const D_DIR: V3 = norm([0.18, 0.34, 1]);
/** D's view: its right and up, for the light and the leaks round the slit. */
export const D_BASIS = (() => {
  const fw = norm(scale(D_DIR, -1));
  const right = norm(cross(fw, [0, 1, 0]));
  const up = cross(right, fw);
  return { fw, right, up };
})();
/** A cold light raking the shell from the upper right of D's view, a little from the front. */
export const SHELL_LIGHT: V3 = norm(
  add(add(scale(D_BASIS.right, 0.72), scale(D_BASIS.up, 0.62)), scale(D_BASIS.fw, -0.3)),
);
/** The slit's plane through the center, seen edge on from D, leaning about 20° to the right. */
export const SLIT_NORMAL: V3 = (() => {
  const fw = norm(scale(D_DIR, -1));
  const right = norm(cross(fw, [0, 1, 0]));
  const up = cross(right, fw);
  const lean = rad(20);
  const along = norm(add(scale(up, Math.cos(lean)), scale(right, Math.sin(lean))));
  return norm(cross(fw, along));
})();

/** The view down the shaft: the screen's up turned by `spin` round the world's Y. */
const downView = (spin: number): Quat =>
  lookRotation([0, -1, 0], [-Math.sin(spin), 0, -Math.cos(spin)]);

/**
 * Afloat at G: the view the old course starts from (src/scenes/the-fall/view.ts at FREE,
 * levelled, looking along the diagonal a little down).
 */
export const NAV_VIEW: Quat = (() => {
  const fw = norm([NAV_DIR.x * 20, -2.2, NAV_DIR.z * 20]);
  return lookRotation(fw, [0, 1, 0]);
})();
/** Upright, leaning towards the first memory (PORTRAIT_LEAN, against the sideways axis). */
const NAV_VIEW_TALL: Quat = (() => {
  const fw = norm([
    NAV_DIR.x * 20 - Math.SQRT1_2 * PORTRAIT_LEAN,
    -2.2,
    NAV_DIR.z * 20 + Math.SQRT1_2 * PORTRAIT_LEAN,
  ]);
  return lookRotation(fw, [0, 1, 0]);
})();

/**
 * Half a turn by 10.42 s: from 16° at E to the angle where the screen's up points along the
 * diagonal, so raising the gaze turns it straight onto the way ahead.
 */
const SPIN_END = Math.atan2(-NAV_DIR.x, -NAV_DIR.z);
const spinAt = monotone([
  [S.F, rad(8)],
  [10.42, SPIN_END < 0 ? SPIN_END : SPIN_END - 2 * Math.PI],
]);
/** Levelled by quaternion from the end of the turn to 11.48 s. */
const LEVEL_FROM = 10.42;
const LEVEL_TO = 11.48;

/** Height over the mouth (y), on the axis: E, the seam, F, the mouth, the brake. */
const heightAt = monotone([
  [S.E, 30],
  [8, 21],
  [S.F, 12],
  [9.02, 0],
  [10.95, -130],
  [11.02, -143.4],
  [11.14, -SHAFT],
  [S.G, -SHAFT],
]);

/**
 * A damped swing that peaks at 11.4 s (the table's rebound): with a decay of 0.5 s its
 * angular speed solves tan(0.26 w) = 0.5 w, about 4.4 per second.
 */
const SWAY_W = 4.401;
const swayRaw = (s: number): number => {
  const t = s - 11.14;
  return Math.sin(SWAY_W * t) * Math.exp(-t / 0.5) * (1 - smooth(12.2, S.G, s));
};
/**
 * The damped swing peaks before its quarter period: normalize by the true peak, found once,
 * so the rebound reaches its limits (0.6 units, 2.6°) and never passes them.
 */
const SWAY_PEAK = (() => {
  let m = 0;
  for (let s = 11.14; s < S.G; s += 0.0005) m = Math.max(m, swayRaw(s));
  return m;
})();

/** The sway after the brake: up to 1 near 11.4 s, a smaller one the other way, nothing at G. */
export function swayAt(s: number): number {
  if (s <= 11.14 || s >= S.G) return 0;
  return swayRaw(s) / SWAY_PEAK;
}

/** Fields of view (vertical, degrees), wide and upright. */
const FOV_W = monotone([
  [S.D, 60],
  [S.E, 64],
  [8, 68],
  [S.F, 72],
  [10.95, 82],
  [S.G, 84],
]);
const FOV_T = monotone([
  [S.D, 78],
  [S.E, 84],
  [8, 88],
  [S.F, 92],
  [10.95, 102],
  [S.G, 104],
]);

export interface TesseractPose {
  pos: V3;
  quat: Quat;
  /** Vertical field of view, degrees. */
  fov: number;
  /**
   * The dome: inside this radius from the axis the lattice is flat, outside it bends onto the
   * sphere. 0 all bent (E), large all flat (F on).
   */
  flat: number;
  /**
   * How far under the shell the bent lattice sits (world units): inside it while the shell
   * stands, so nothing pokes through, rising to the surface as the lips leave. No circular
   * cut anywhere: the lattice is whole from D on, behind the shell.
   */
  sink: number;
  /**
   * The slit, half its width in world units: in the middle (where it faces D) and at its far
   * ends. It opens in the middle first; the shell is gone once the ends pass RS * 2.
   */
  slit: number;
  slitEnds: number;
  /** The dome's radius: the shell's (RS) while it stands, wider by E, so it runs off the view. */
  bendR: number;
  /** Past 0.8 rad the dome goes on along its tangent, once the shell is gone (0 to 1). */
  skirt: number;
  /** The first shelf's warm light inside the slit, 0 to 1: up as it opens, gone by F. */
  shelf: number;
  /** The slit's thread is cold light at D, 1, and warms as it opens, 0 (the first shelf). */
  cold: number;
  /** How deep the lattice shows (view depth, world units): the first row first, all by F. */
  reveal: number;
  /** The first memory's light turned warm, 0 to 1 (by G). */
  warm: number;
  /** The visitor's boots at the bottom of the view: 0 out of sight, 1 in place. */
  boots: number;
  /** The legs' pose at E (`legsAt`). */
  legs: Legs;
  /** The memories down the course show from the mouth on (they stand outside the sphere). */
  memories: boolean;
}

/**
 * The view by its compass (degrees round the world's up, 0 facing -z), how far below the
 * horizontal it looks, and its roll (degrees, the screen's up turned clockwise).
 */
export function viewQuat(az: number, pitch: number, roll: number): Quat {
  const a = rad(az);
  const p = rad(pitch);
  const fw: V3 = [Math.sin(a) * Math.cos(p), -Math.sin(p), -Math.cos(a) * Math.cos(p)];
  const q = lookRotation(fw, [0, 1, 0]);
  return mulQ(axisAngle(norm(fw), -rad(roll)), q);
}

/**
 * The dark after the swap and D (handoff of 16/12/2026): no sphere seen from outside. The
 * camera is high over the shell in the dark, the gaze lowering from 35° to 65° by D while the
 * boots come in, one before the other; the slit is a cold crack off the axis, below and to the
 * left. From D the camera comes down over the shell's top and the gaze to 80° at E, rolled 8°;
 * the lattice shows through the opening by parallax. Positions round the sphere's center.
 */
const D_FROM: V3 = norm([0.42, 1, 0.5]);
const DIST = monotone([
  [4.0, 150],
  [S.D, 140],
  [6.5, 126],
  [7.1, 104],
  [S.E, RS + 30],
]);
const PITCH = monotone([
  [4.0, 35],
  [S.D, 65],
  [6.5, 70],
  [S.E, 80],
]);
const AZ = monotone([
  [4.0, -18],
  [S.D, -24],
  [6.5, -20],
  [S.E, 0],
]);
const ROLL = monotone([
  [4.0, -4],
  [S.D, -10],
  [6.5, -4],
  [S.E, 8],
]);
/** The slit's half width in the middle: a thread at D, 12% of the diameter by 9.5 s. */
const SLIT_MID = monotone([
  [S.D, 0.25],
  [6.5, RS * 0.12],
  [7.0, RS * 0.9],
  [7.35, RS * 2.4],
]);
/** ...and at its far ends, which follow later: the lips leave by the sides. */
const SLIT_ENDS = monotone([
  [S.D, 0.25],
  [6.5, 0.6],
  [7.0, RS * 0.35],
  [7.4, RS * 2.4],
]);

/** The lattice's depth shown: nothing at D, the first row by 6.6, by parallax to E, all by F. */
const REVEAL = monotone([
  [S.D, 0],
  [6.2, 0],
  [6.7, 60],
  [S.E, 110],
  [8.0, 400],
  [S.F, 1e5],
]);

/** From the swap in the dark on: D, E, the seam, the fall and the float. */
export function tesseractPose(s0: number, aspect: number): TesseractPose {
  const s = Math.max(4.0, s0);
  const tall = isTall(aspect);
  const fov = tall ? FOV_T(s) : FOV_W(s);
  let pos: V3;
  let quat: Quat;
  if (s < S.E) {
    const dir = slerpV(D_FROM, [0, 1, 0], smooth(5.9, S.E, s));
    pos = add(CENTER, scale(dir, DIST(s)));
    quat = viewQuat(AZ(s), PITCH(s), ROLL(s));
  } else if (s < S.F) {
    // E to F over the seam: the gaze from 80° to straight down, the roll held at 8°.
    pos = [0, heightAt(s), 0];
    quat = slerp(
      viewQuat(AZ(S.E), PITCH(S.E), ROLL(S.E)),
      downView(spinAt(S.F)),
      smooth(S.E, S.F, s),
    );
  } else {
    pos = [0, heightAt(s), 0];
    if (s <= LEVEL_FROM) quat = downView(spinAt(s));
    else {
      const level = tall ? NAV_VIEW_TALL : NAV_VIEW;
      quat = slerp(downView(spinAt(LEVEL_FROM)), level, smooth(LEVEL_FROM, LEVEL_TO, s));
    }
    const sw = swayAt(s);
    if (sw !== 0) {
      pos = [pos[0], pos[1] + 0.6 * sw, pos[2]];
      const fw = rotate(quat, [0, 0, -1]);
      quat = mulQ(axisAngle(norm(fw), rad(2.6) * sw), quat);
    }
  }
  return {
    pos,
    quat,
    fov,
    flat: s <= S.E ? 0 : Math.pow(clamp01((s - S.E) / (S.F - S.E)), 1.3) * 140,
    sink: 2.5 * (1 - smooth(6.8, 7.4, s)),
    bendR: RS + 70 * smooth(6.9, S.E, s),
    skirt: smooth(7.1, S.E, s),
    shelf: smooth(5.4, 6.2, s) * (1 - smooth(7.6, S.F, s)),
    slit: SLIT_MID(s),
    slitEnds: SLIT_ENDS(s),
    cold: 1 - smooth(5.9, 6.6, s),
    reveal: REVEAL(s),
    warm: smooth(11.0, S.G, s),
    boots: smooth(4.35, 5.3, s) * (1 - smooth(7.65, 8.0, s)),
    legs: legsAt(s),
    memories: s > 8.9,
  };
}

// ---------- the legs at E (review of #137) ----------

export interface Legs {
  /** In view: 0 out under the frame, 1 in place (hips first in the move, feet first seen). */
  in: number;
  /** Each leg on its own: the left boot comes in before the right one. */
  inL: number;
  inR: number;
  /** Knee bends, degrees: the left one leads, the right one 120 ms behind. */
  kneeL: number;
  kneeR: number;
  /** The feet turned out, degrees. */
  splayL: number;
  splayR: number;
  /** One sideways sway of 3°, back 1°, settled by D, degrees. */
  sway: number;
  /** The cold light from the crack on the suit's side (1 at D), and the warm one from below (1 by E). */
  crack: number;
  row: number;
}

/**
 * The legs on the older clock (s; the plan's T is s + 3), handoff of 16/12/2026: in the dark
 * before D, the left boot comes in from under the frame, then the right one; the knees bend
 * as they come, the right 120 ms behind, the feet turn out, one sway settles by D. Lit cold
 * from the crack at D, warm from the lattice's first row by E; out under the frame as the gaze
 * turns down to F (10.65 to 11 on the plan's clock). A pose of the clock, no loop, no fade.
 */
export function legsAt(s: number): Legs {
  const inL = smooth(4.35, 4.95, s);
  const inR = smooth(4.62, 5.3, s);
  const leave = smooth(7.65, 8.0, s);
  const late = smooth(4.74, 5.42, s);
  return {
    in: Math.max(inL, inR) * (1 - leave),
    inL,
    inR,
    kneeL: 18 + 10 * inL,
    kneeR: 12 + 7 * late,
    splayL: 7 * inL,
    splayR: 11 * late,
    sway: SWAY_LEGS(s),
    crack: 1 - smooth(6.2, 7.0, s),
    row: smooth(6.0, 7.0, s),
  };
}

/** The legs' one sway: 3° out, 1° back, nothing by D. */
const SWAY_LEGS = monotone([
  [4.7, 0],
  [4.98, 3],
  [5.22, -1],
  [S.D, 0],
]);
