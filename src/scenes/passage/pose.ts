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
import { NAV_DIR, SHAFT } from '../the-fall/path';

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
  dist: number;
  tilt: number;
  yaw: number;
  roll: number;
  sx: number;
  sy: number;
  fov: number;
}

type Track = readonly (readonly [number, HoleFraming])[];

/**
 * A: the orbit's pose, the horizon steady. B: on the disk, a cabin's length on, the view 14°
 * down and rolled 6°: the hole climbs, the lower arc of the window stays. Written in screen
 * terms the frame applies (frame.ts: farther upright, the hole less off center).
 */
const HOLE_TRACK = (tall: boolean): Track => {
  const f = (w: number, t: number): number => lens(tall ? t : w);
  const lift = (deg: number, fov: number): number => Math.tan(rad(deg)) / fov;
  const bFov = f(68, 84);
  return [
    [T.A, { dist: 7.2, tilt: 0.16, yaw: 1.1, roll: -0.14, sx: -0.04, sy: 0.2, fov: f(62, 78) }],
    [
      T.B,
      {
        dist: 6.7,
        tilt: 0.1,
        yaw: 1.32,
        roll: -0.14 - rad(6),
        sx: -0.05,
        sy: 0.2 + lift(14, bFov),
        fov: bFov,
      },
    ],
  ];
};

const KEYS: (keyof HoleFraming)[] = ['dist', 'tilt', 'yaw', 'roll', 'sx', 'sy', 'fov'];
const holeCurves = (tall: boolean): Record<keyof HoleFraming, (s: number) => number> => {
  const track = HOLE_TRACK(tall);
  return Object.fromEntries(
    KEYS.map((k) => [k, monotone(track.map(([s, fr]) => [s, fr[k]] as const))]),
  ) as Record<keyof HoleFraming, (s: number) => number>;
};
const HOLE = { wide: holeCurves(false), tall: holeCurves(true) };

/** The frame's own adjustments for a screen (frame.ts), applied to A and B's framing. */
export const onScreen = (f: HoleFraming, aspect: number): HoleFraming => ({
  ...f,
  dist: f.dist * (isTall(aspect) ? 1.2 : 1),
  sx: f.sx * Math.min(1, aspect / 1.2),
  sy: f.sy * (isTall(aspect) ? 0.6 : 1),
});

// ---------- the fall into the hole, B to the last ray (review of #137) ----------

/** The shadow's impact parameter (3√3/2 Schwarzschild radii): a ray under it falls in. */
const SHADOW_B = (3 * Math.sqrt(3)) / 2;
/** Where the window ends above the cabin's arc, in screen heights from the middle. */
const sill = (tall: boolean): number => 0.5 - (tall ? 0.86 : 0.875);

/**
 * How much of the window (above the cabin) a disk of radius r covers, its center at (cx, cy),
 * all in screen heights from the middle of the picture.
 */
export function coverage(r: number, cx: number, cy: number, aspect: number): number {
  const lo = sill(isTall(aspect));
  const nx = 72;
  const ny = 48;
  let inside = 0;
  for (let i = 0; i < nx; i++) {
    const x = ((i + 0.5) / nx - 0.5) * aspect;
    for (let j = 0; j < ny; j++) {
      const y = lo + ((j + 0.5) / ny) * (0.5 - lo);
      if (Math.hypot(x - cx, y - cy) < r) inside++;
    }
  }
  return inside / (nx * ny);
}

/** The radius (screen heights) that covers that share of the window. */
function radiusFor(share: number, cx: number, cy: number, aspect: number): number {
  let lo = 0;
  let hi = 4;
  for (let k = 0; k < 28; k++) {
    const mid = (lo + hi) / 2;
    if (coverage(mid, cx, cy, aspect) < share) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * The marks of the fall (plan of 15/12/2026): how much of the window the shadow covers, where
 * its center sits on screen (fractions of the width and the height from the top) and the
 * vertical field of view, wide and upright. Between them, the log of the shadow's apparent
 * radius runs on a monotone cubic, at rest at each stop, and the camera's distance follows
 * from it: the shadow grows from the disk's own cut at B, never shrinking to show itself whole.
 */
const FALL_MARKS = [
  { t: T.B1, cover: 0.35, x: 0.54, y: 0.42, fov: [70, 86] },
  { t: 3.1, cover: 0.55, x: 0.52, y: 0.455, fov: [71, 87] },
  { t: T.B2, cover: 0.78, x: 0.5, y: 0.49, fov: [72, 88] },
  { t: 4.55, cover: 0.94, x: 0.5, y: 0.5, fov: [73, 89] },
] as const;
/**
 * The bent light hugging the shadow (the photon ring and the lensed disk) takes part of the
 * flat disk's area: aim the flat model a little higher so the dark itself reaches each share
 * (measured on the drawn picture, both formats, review of #137).
 */
const aimFor = (share: number): number => Math.min(0.99, share + (1 - share) * 1.1 * share);
/** The last ray: the shadow is past the farthest corner. */
export const LAST_RAY = 4.96;

type FallTrack = { [K in keyof HoleFraming]: (t: number) => number };
const fallTracks = new Map<string, FallTrack>();

function fallTrack(aspect: number): FallTrack {
  const key = aspect.toFixed(2);
  const hit = fallTracks.get(key);
  if (hit) return hit;
  const tall = isTall(aspect);
  const b = onScreen(holeFraming(T.B, aspect), aspect);
  // The shadow's apparent radius at B, from the camera's distance there.
  const angle = (dist: number): number => Math.asin(Math.min(1, SHADOW_B / dist));
  const rB = Math.tan(angle(b.dist)) / b.fov;
  const marks = FALL_MARKS.map((m) => {
    const cx = (m.x - 0.5) * aspect;
    const cy = 0.5 - m.y;
    return {
      t: m.t,
      // Near the end the flat model saturates (the window's last corners): reach past them.
      r: radiusFor(aimFor(m.cover), cx, cy, aspect) * (m.cover > 0.9 ? (tall ? 1.02 : 1.25) : 1),
      cx,
      cy,
      fov: lens(m.fov[tall ? 1 : 0]),
    };
  });
  // Past the farthest corner from the center at the last ray.
  const corner = Math.hypot(aspect / 2, 0.5 - sill(tall)) * 1.6;
  const all: { t: number; r: number; cx: number; cy: number; fov: number }[] = [
    { t: T.B, r: rB, cx: b.sx, cy: b.sy, fov: b.fov },
    ...marks,
  ];
  all.push({ t: LAST_RAY, r: corner * 2, cx: 0, cy: 0, fov: lens(tall ? 90 : 74) });
  const seg = (k: (m: (typeof all)[number]) => number) => {
    // At rest at B, B1 and B2; smooth through the marks in between.
    const pick = (ts: readonly number[]) =>
      monotone(
        all.filter((m) => ts.includes(m.t)).map((m) => [m.t, k(m)] as const),
        true,
      );
    const a = pick([T.B, T.B1]);
    const c = pick([T.B1, 3.1, T.B2]);
    const d = pick([T.B2, 4.55, LAST_RAY]);
    return (t: number): number => (t <= T.B1 ? a(t) : t <= T.B2 ? c(t) : d(t));
  };
  const logR = seg((m) => Math.log(m.r));
  const fov = seg((m) => m.fov);
  const track: FallTrack = {
    fov,
    // The distance that gives the shadow that apparent radius through this lens.
    dist: (t) => {
      const a = Math.atan(fov(t) * Math.exp(logR(t)));
      return t >= LAST_RAY ? SHADOW_B * 0.9 : SHADOW_B / Math.max(Math.sin(a), 1e-3);
    },
    sx: seg((m) => m.cx),
    sy: seg((m) => m.cy),
    // Rising over the disk as it falls in: the near gas slides down and out of the window, so
    // the shadow's lower edge shows a little more at each step.
    tilt: monotone([
      [T.B, b.tilt],
      [T.B1, 0.3],
      [T.B2, 0.62],
      [LAST_RAY, 0.8],
    ]),
    yaw: monotone([
      [T.B, b.yaw],
      [T.B1, b.yaw + 0.2],
      [T.B2, b.yaw + 0.42],
      [LAST_RAY, b.yaw + 0.6],
    ]),
    roll: monotone([
      [T.B, b.roll],
      [T.B1, b.roll + 0.05],
      [T.B2, b.roll + 0.12],
      [LAST_RAY, b.roll + 0.16],
    ]),
  };
  fallTracks.set(key, track);
  return track;
}

/**
 * The hole's framing at a second of the plan's clock (T, A to the last ray). Up to B in the
 * frame's own terms (it adjusts it to the screen); from B on already for the screen (`onScreen`
 * at B), so the frame leaves it as it is.
 */
export function holeFraming(t: number, aspect: number): HoleFraming {
  if (t > T.B) {
    const f = fallTrack(aspect);
    const u = Math.min(t, LAST_RAY);
    return {
      dist: f.dist(u),
      tilt: f.tilt(u),
      yaw: f.yaw(u),
      roll: f.roll(u),
      sx: f.sx(u),
      sy: f.sy(u),
      fov: f.fov(u),
    };
  }
  const c = isTall(aspect) ? HOLE.tall : HOLE.wide;
  return {
    dist: c.dist(t),
    tilt: c.tilt(t),
    yaw: c.yaw(t),
    roll: c.roll(t),
    sx: c.sx(t),
    sy: c.sy(t),
    fov: c.fov(t),
  };
}

/** How much of the window the shadow covers at T (for the cabin's reflection), 0 to 1. */
export const shadowCover = monotone([
  [T.B, 0.12],
  [T.B1, 0.35],
  [3.1, 0.55],
  [T.B2, 0.78],
  [4.55, 0.94],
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

export interface Spray {
  /** How much of the spray is lit (the gain past the line). */
  amount: number;
  /** How far it has swept from the bottom left to the top right, 0 to 1. */
  sweep: number;
}

export function sprayAt(s: number): Spray {
  return {
    amount: smooth(2.04, 2.7, s) * (1 - smooth(3.4, 4.0, s)),
    sweep: clamp01((s - 2.04) / (4.0 - 2.04)),
  };
}

/** "Eject", on the window's arc: 2.65 s to 3.32 s. */
export const ejectAt = (s: number): number => smooth(2.62, 2.72, s) * (1 - smooth(3.22, 3.32, s));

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

/**
 * Half a turn by 10.42 s: from 16° at E to the angle where the screen's up points along the
 * diagonal, so raising the gaze turns it straight onto the way ahead.
 */
const SPIN_END = Math.atan2(-NAV_DIR.x, -NAV_DIR.z);
const spinAt = monotone([
  [S.E, rad(16)],
  [8, rad(12)],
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
  [S.D, 54],
  [S.E, 64],
  [8, 68],
  [S.F, 72],
  [10.95, 82],
  [S.G, 84],
]);
const FOV_T = monotone([
  [S.D, 70],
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
  /** The three amber leaks out of the slit at D, 0 to 1. */
  leaks: number;
  /** The stars round the sphere, 0 to 1 (gone once inside). */
  stars: number;
  /** The visitor's boots at the bottom of the view: 0 out of sight, 1 in place. */
  boots: number;
  /** The legs' pose at E (`legsAt`). */
  legs: Legs;
  /** The memories down the course show from the mouth on (they stand outside the sphere). */
  memories: boolean;
}

/**
 * At D the sphere spans 62% of the height on a wide screen and 74% of the width upright
 * (review of #137): the distance follows from its projection through D's lens (54°, 70°).
 */
const D_DIST = RS / Math.sin(Math.atan(0.62 * Math.tan(rad(54 / 2))));
const D_DIST_TALL = RS / Math.sin(Math.atan(0.74 * Math.tan(rad(70 / 2)) * 0.462));
/** Over the mouth at E: 30 units over the top. */
const E_DIST = RS + 30;
/** The slit opens with the camera still (8.5 to 9.5 on the plan's clock), then the approach. */
const distCurve = (d: number): ((s: number) => number) =>
  monotone([
    [S.D, d],
    [6.5, d * 0.94],
    [7.0, RS * 1.9],
    [S.E, E_DIST],
  ]);
const DIST_W = distCurve(D_DIST);
const DIST_T = distCurve(D_DIST_TALL);
/** Where the sphere's center sits at D: (69%, 47%) wide, (50%, 45%) upright. */
const centerAt = (tall: boolean): readonly [number, number] => (tall ? [0.5, 0.45] : [0.69, 0.47]);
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

/** Through the dark the camera does not move: it waits at D's place, the screen black. */
export function tesseractPose(s0: number, aspect: number): TesseractPose {
  const s = Math.max(S.D - 1.3, s0);
  const tall = isTall(aspect);
  const fov = tall ? FOV_T(s) : FOV_W(s);
  // D to E: round the sphere from the side to over its top, closing in; the turn of the
  // view by quaternion, from D's (the sphere off to the right) to E's (down, rolled 16°).
  const qE = downView(rad(16));
  let pos: V3;
  let quat: Quat;
  if (s < S.E) {
    // Still while the slit opens; then round the sphere to over its top, closing in.
    const w = smooth(6.4, S.E, s);
    const dir = slerpV(D_DIR, [0, 1, 0], w);
    pos = add(CENTER, scale(dir, (tall ? DIST_T : DIST_W)(s)));
    const fw = norm(scale(D_DIR, -1));
    const toward = lookRotation(fw, [0, 1, 0]);
    const [cx, cy] = centerAt(tall);
    const vt = Math.tan(rad((tall ? 70 : 54) / 2));
    const off = Math.atan((cx - 0.5) * 2 * vt * Math.max(aspect, 0.4));
    const pitch = Math.atan((cy - 0.5) * 2 * vt);
    // Turn left and tip down so the center lands right of the middle and a little high.
    const qD = mulQ(mulQ(toward, axisAngle([0, 1, 0], off)), axisAngle([1, 0, 0], pitch));
    quat = slerp(qD, qE, smooth(6.4, S.E, s));
  } else {
    pos = [0, heightAt(s), 0];
    if (s <= LEVEL_FROM) quat = downView(spinAt(s));
    else quat = slerp(downView(spinAt(LEVEL_FROM)), NAV_VIEW, smooth(LEVEL_FROM, LEVEL_TO, s));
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
    leaks: 1 - smooth(6.0, 6.8, s),
    stars: 1 - smooth(8.3, 9.0, s),
    boots: smooth(6.7, 7.3, s) * (1 - smooth(7.65, 8.0, s)),
    legs: legsAt(s),
    memories: s > 8.9,
  };
}

// ---------- the legs at E (review of #137) ----------

export interface Legs {
  /** In view: 0 out under the frame, 1 in place (hips first in the move, feet first seen). */
  in: number;
  /** Knee bends, degrees: the left one leads, the right one 120 ms behind. */
  kneeL: number;
  kneeR: number;
  /** The feet turned out, degrees. */
  splayL: number;
  splayR: number;
  /** One sideways sway of 3°, back 1°, settled by E, degrees. */
  sway: number;
}

/**
 * The legs on the older clock (s; the plan's T is s + 3): in from under the frame from 9.7 to
 * 10.3, the knees bending as they come, the feet turning out, one sway that settles by E, then
 * out under the frame as the gaze turns (10.65 to 11). A pose of the clock, no loop, no fade.
 */
export function legsAt(s: number): Legs {
  const enter = smooth(6.7, 7.3, s);
  const leave = smooth(7.65, 8.0, s);
  const late = smooth(6.82, 7.42, s);
  return {
    in: enter * (1 - leave),
    kneeL: 18 + 10 * enter,
    kneeR: 12 + 7 * late,
    splayL: 7 * enter,
    splayR: 11 * late,
    sway: SWAY_LEGS(s),
  };
}

/** The legs' one sway: 3° out, 1° back, nothing at E. */
const SWAY_LEGS = monotone([
  [6.9, 0],
  [7.15, 3],
  [7.36, -1],
  [S.E, 0],
]);
