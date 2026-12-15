/**
 * Saturn's takes (keyframes 06 to 08): where the camera is at each point of the planet's part of
 * the departure, and where the ship is on screen. Pure functions, no DOM; controller.ts turns
 * them into the shader's uniforms and draws the ship on the 2D canvas.
 *
 * Screen units are fractions of the height from the middle of the picture, y up (as the shader
 * sees them).
 */
import { bowAlong } from '../ship';
import { MOUTH_AT, PLANET_END } from './beats';

export type V3 = [number, number, number];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: V3): V3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
export const lerp3 = (a: V3, b: V3, t: number): V3 => add(a, scale(sub(b, a), t));
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Saturn's polar radius over its equatorial radius: the planet is visibly squashed. */
export const FLAT = 0.902;

/** The camera's right and up for a forward direction, turned by a roll. */
export const basis = (fw: V3, roll: number): { rt: V3; up: V3 } => {
  const rt0 = norm(cross(fw, [0, 1, 0]));
  const up0 = cross(rt0, fw);
  return {
    rt: add(scale(rt0, Math.cos(roll)), scale(up0, Math.sin(roll))),
    up: add(scale(up0, Math.cos(roll)), scale(rt0, -Math.sin(roll))),
  };
};
export const turnY = (v: V3, a: number): V3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
};

/** A camera: where it is, where it looks (yaw round the pole, pitch up), its roll and lens. */
export interface Pose {
  pos: V3;
  yaw: number;
  pitch: number;
  roll: number;
  /** The lens: a ray at the top edge of the picture is fw + fov / 2 up. */
  fov: number;
}
export const fwOf = (yaw: number, pitch: number): V3 => [
  Math.cos(pitch) * Math.sin(yaw),
  Math.sin(pitch),
  -Math.cos(pitch) * Math.cos(yaw),
];
const yawOf = (fw: V3): number => Math.atan2(fw[0], -fw[2]);
const pitchOf = (fw: V3): number => Math.asin(clamp(fw[1], -1, 1));

/** The direction (from the camera) through a screen point, the inverse of `project`. */
export const rayAt = (c: Pose, x: number, y: number): V3 => {
  const fw = fwOf(c.yaw, c.pitch);
  const { rt, up } = basis(fw, c.roll);
  return norm(add(fw, scale(add(scale(rt, x), scale(up, y)), c.fov)));
};

/** Where a direction (from the camera) lands on screen, and whether it is in front. */
export const project = (c: Pose, d: V3): { x: number; y: number; z: number } => {
  const fw = fwOf(c.yaw, c.pitch);
  const { rt, up } = basis(fw, c.roll);
  const z = dot(d, fw);
  const k = 1 / Math.max(Math.abs(z), 1e-6) / c.fov;
  return { x: dot(d, rt) * k, y: dot(d, up) * k, z };
};
/**
 * The first shot of the film's first view, kept for the sky: the camera fitted to the film's
 * frame put the Sun at (690, 148) of a 1280 x 720 still, 13° above the rings, and the turn about
 * the pole gave the Sun its real direction among the catalogue's stars. The Sun stays there:
 * the takes below are reframed around it, never the other way.
 */
const FILM = {
  dist: 6.7863,
  elev: -0.115736,
  fov: 0.7,
  aim: [-0.577455, -0.087885] as const,
  roll: -0.021219,
  /** The Sun in the still, in fractions of the height from the center (y up). */
  sun: [50 / 720, 212 / 720] as const,
};
const filmFirst = (() => {
  const pos: V3 = [0, FILM.dist * Math.sin(FILM.elev), FILM.dist * Math.cos(FILM.elev)];
  const f0 = norm(scale(pos, -1));
  const r0 = norm(cross(f0, [0, 1, 0]));
  const u0 = cross(r0, f0);
  const fw = norm(add(f0, add(scale(r0, FILM.aim[0]), scale(u0, FILM.aim[1]))));
  return { pos, fw };
})();
/** The turn about the pole that gives the Sun its real direction among the stars. */
export const SKY_TURN = (() => {
  const { rt, up } = basis(filmFirst.fw, FILM.roll);
  const sun = norm(
    add(filmFirst.fw, scale(add(scale(rt, FILM.sun[0]), scale(up, FILM.sun[1])), FILM.fov)),
  );
  // The Sun's real direction seen from Saturn (ecliptic longitude 36.2°, from the catalogue
  // conversion in public/data/bright-stars.bin), in the scene's frame.
  const real: V3 = [-0.6644, 0.3421, -0.6644];
  return { a: Math.atan2(real[2], real[0]) - Math.atan2(sun[2], sun[0]), sun };
})();
/** The Sun: 13° above the rings, behind the planet in every take. */
export const SUN: V3 = turnY(SKY_TURN.sun, SKY_TURN.a);

// ---------- screens ----------

/** Upright screens (phones) have their own framing, the same test as the layout's. */
export const PORTRAIT = 0.8;
export const isPortrait = (aspect: number): boolean => aspect < PORTRAIT;

// The first four takes span 54 seconds of the edit. Each hard cut falls between
// stops, leaving room to scrub either way without resting on the boundary.
export const CUT_AT = 0.082;
export const HULL = 0.15;
export const LIMB = 0.188;
export const CABIN = 0.224;
/**
 * The camera holds on the cabin from CABIN, the instruments' stop sits inside that hold, and
 * from FLY_OUT it turns out of the cabin towards the wormhole until PLANET_END. The hold keeps
 * the stop clear of both ends (saturn.test.ts).
 */
export const FLY_OUT = 0.23;
/** The end of the first pan, its last stop. */
export const PAN_STOP = 0.078;
export const shotAt = (p: number) =>
  p < CUT_AT ? 1 : p < HULL ? 2 : p < LIMB ? 3 : p < CABIN ? 4 : 5;
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a), 0, 1);

// Off-axis lens. The two pans use the original Horizon fits in the catalogue frame.
function lens(pos: V3, x: number, y: number, roll: number, fov: number): Pose {
  const center = norm(scale(pos, -1));
  const { rt, up } = basis(center, 0);
  const fw = norm(add(center, add(scale(rt, x), scale(up, y))));
  return { pos, yaw: yawOf(fw), pitch: pitchOf(fw), roll, fov };
}
const orbit = (r: number, h: number, deg: number) =>
  turnY([r, -h, 0], SKY_TURN.a + (deg * Math.PI) / 180);
// In the ring close-up the shadows on the planet place the Sun at eight degrees.
export const lowSun = scale(norm([SUN[0], 0, SUN[2]]), Math.cos((8 * Math.PI) / 180));
lowSun[1] = Math.sin((8 * Math.PI) / 180);

export function saturnPose(p: number, aspect: number): Pose {
  const phone = isPortrait(aspect);
  const widen = 1.778 / aspect;
  if (p < CUT_AT) {
    const t = span(p, 0, PAN_STOP);
    const pos = lerp3(turnY(filmFirst.pos, SKY_TURN.a), orbit(6.41, 0.752, 90.75), t);
    return lens(
      pos,
      mix(phone ? -0.325 : FILM.aim[0], 0.05, t),
      mix(phone ? -0.215 : FILM.aim[1], phone ? -0.11 : 0.0557, t),
      mix(FILM.roll, -0.09456, t),
      phone ? 1.13 : mix(0.7, 0.727, t) * widen,
    );
  }
  if (p < LIMB) {
    const t = span(p, CUT_AT, HULL);
    return lens(
      orbit(2.70435, 0.08103, 191.2),
      mix(0.28435, phone ? 0.348 : 0.39748, t),
      mix(-0.01816, -0.02282, t),
      mix(-0.00016, -0.00657, t),
      phone ? 0.295 : 0.18302 * widen,
    );
  }
  const t = span(p, LIMB, CABIN);
  return lens(
    orbit(1.36777, 0.37349, 173.2),
    mix(phone ? 0.652 : 0.57735, phone ? 0.79 : 0.74228, t),
    mix(-0.105, -0.028, t),
    0.255,
    phone ? 1.18 : 0.64694 * widen,
  );
}
export const saturnGain = (p: number): V3 =>
  p < CUT_AT
    ? [0.86, 0.95, 0]
    : p < HULL
      ? [0.82, 2.55, 1]
      : p < LIMB
        ? [0.1, 0.14, 1]
        : [0.6, 1.1, 1];

/** The ship on screen (fractions of the height from the middle, y up), its size and pose. */
export interface ShipOnScreen {
  x: number;
  y: number;
  r: number;
  roll: number;
  tilt: number;
  lit: number;
}

/**
 * Where the ship is at p, or null where it is not in the picture: the first take (the planet
 * from afar, "The long version starts far from here.") is the planet's alone. The hull and the
 * cabin are drawn on board (hull.ts, onboard.ts), so what this gives there is not used.
 *
 * The ship flies along its spin axis, the drive behind (ship.ts, bowAlong). Each take moves it
 * on a straight line on screen; where the camera stands still that line is its way. At the limb
 * the camera pans, so the planet slides by too: the bow takes the pan out and follows the way
 * the ship moves past the planet, or it would fly sideways.
 */
export function shipAtProgress(p: number, w: number, h: number): ShipOnScreen | null {
  const aspect = w / h;
  const phone = isPortrait(aspect);
  function track(t: number, x0: number, y0: number, x1: number, y1: number, d: number) {
    const x = mix(x0, x1, t),
      y = mix(y0, y1, t);
    return {
      x: (x - 0.5) * aspect,
      y: 0.5 - y,
      r: d / 2 / h,
      roll: bowAlong((x1 - x0) * w, (y0 - y1) * h),
      tilt: 0.84,
      lit: 1,
    };
  }
  if (p < CUT_AT) return null;
  if (p < LIMB) return track((p - CUT_AT) / (LIMB - CUT_AT), 0.51, 0.48, 0.58, 0.49, 6);
  if (p < PLANET_END) {
    const limb = (t: number) =>
      track(
        t,
        phone ? 0.91 : 0.89,
        0.58,
        phone ? 0.76 : 0.835,
        0.57,
        mix(phone ? 22 : 34, phone ? 15 : 20, t),
      );
    const at = (t: number) => saturnPose(LIMB + (CABIN - LIMB) * t, aspect);
    const t = span(p, LIMB, CABIN);
    // A step along the take, and where the ship's direction then would be in this frame's view:
    // its way past the planet, the camera's turn taken out.
    const e = 1e-3;
    const a = Math.min(t, 1 - e);
    const here = limb(a);
    const next = limb(a + e);
    const seen = project(at(a), rayAt(at(a + e), next.x, next.y));
    return {
      ...limb(t),
      roll: bowAlong(seen.x - here.x, seen.y - here.y),
      lit: 0.92,
    };
  }
  return track(
    span(p, PLANET_END, MOUTH_AT),
    phone ? 0.63 : 0.317,
    phone ? 0.635 : 0.708,
    phone ? 0.297 : 0.274,
    phone ? 0.69 : 0.723,
    phone ? 17 : 22,
  );
}

const ease = (t: number): number => t * t * (3 - 2 * t);

/** The way out of the cabin: on to its right, a little up, where the wormhole waits. */
export const aheadOf = (aspect: number): V3 => {
  const last = saturnPose(CABIN, aspect);
  return norm(add(basis(fwOf(last.yaw, last.pitch), 0).rt, [0, 0.08, 0]));
};

/**
 * Where the wormhole is in the planet's sky: a little above the heading out of the cabin, so it
 * shows above the ship's way when it first appears and comes to the middle as the camera turns
 * to it.
 */
export const wormDir = (aspect: number): V3 => {
  const ahead = aheadOf(aspect);
  const phone = isPortrait(aspect);
  const lift = (phone ? 0.26 : 0.2) * 0.52 * (phone ? 1.5 : 1);
  return norm(add(ahead, scale(basis(ahead, 0).up, lift)));
};

/**
 * The turn out of the cabin, FLY_OUT to PLANET_END: the camera leaves the cabin's pose, moves
 * off along the way out and turns to face it. c is how far along the turn is, 0 to 1.
 */
export function flyOut(p: number, aspect: number): { c: number; pos: V3; fw: V3; last: Pose } {
  const last = saturnPose(CABIN, aspect);
  const ahead = aheadOf(aspect);
  const c = ease(span(p, FLY_OUT, PLANET_END));
  return {
    c,
    pos: add(last.pos, scale(ahead, 7 * c * c)),
    fw: norm(lerp3(fwOf(last.yaw, last.pitch), ahead, c)),
    last,
  };
}
