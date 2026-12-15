/**
 * What the Earth departure shows at each point of its progress. Pure, no DOM: the controller
 * draws it, the tests check it.
 *
 * The world: the Earth is a sphere of radius 1 at the origin, in geographic axes (y to the
 * north pole, x to latitude 0 and longitude 0, -z to longitude 90° east). The camera sits
 * above a point of the surface and looks off the Earth's centre, so the planet's curve fills
 * the lower right (desktop) or the lower half (phone) and the rest is dark sky for the words.
 * Screen points are in units of the screen's height from its middle, y up; `fov` is how much
 * of the view (as a tangent) one screen height spans, the convention the Horizon's starfield
 * uses, so the same catalogue draws here.
 */
import { bowAlong } from '../ship';
import { ARRIVE, REST } from './beats';

export type Vec3 = readonly [number, number, number];

export interface View {
  cam: Vec3;
  fw: Vec3;
  rt: Vec3;
  up: Vec3;
  fov: number;
}

export interface EarthFrame {
  view: View;
  /** Towards the Sun, in the world. */
  sun: Vec3;
  /**
   * Where the warm glow sits on the limb (keyframe 05b: the upper right). Direction of the art,
   * not of the light: the Sun lights the face from near the camera so it is almost all day,
   * and the glow marks where it is about to rise past the limb.
   */
  glow: Vec3;
  /** The ship on screen (units of the height from the middle, y up), its size and pose. */
  ship: { x: number; y: number; r: number; roll: number; tilt: number };
  /** Where the Sun lights the ship from, on screen. */
  light: { x: number; y: number };
}

const DEG = Math.PI / 180;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));

/** The surface point at a latitude and longitude (degrees), in the world's axes. */
export const surface = (lat: number, lon: number): Vec3 => [
  Math.cos(lat * DEG) * Math.cos(lon * DEG),
  Math.sin(lat * DEG),
  -Math.cos(lat * DEG) * Math.sin(lon * DEG),
];

/** Latitude and longitude (degrees) of a point on the sphere. */
export const geo = (n: Vec3): { lat: number; lon: number } => ({
  lat: Math.asin(Math.max(-1, Math.min(1, n[1]))) / DEG,
  lon: Math.atan2(-n[2], n[0]) / DEG,
});

/**
 * A shot: the point the camera is over, its height (distance from the Earth's centre, in
 * radii) at the first stop and at the rest, how far north on the screen turns to the left
 * (roll), and how far the camera looks off the Earth's centre, left and up (degrees).
 */
interface Shot {
  fov: number;
  lat: number;
  lon: number;
  near: number;
  far: number;
  roll: number;
  left: number;
  upward: number;
  /**
   * The ship at the first stop and at the rest: x, y and radius, in screen heights. It flies
   * from one to the other along its spine, the drive behind (earthFrame).
   */
  ship0: readonly [number, number, number];
  ship1: readonly [number, number, number];
  /** Where on the limb the warm glow sits, as an angle on screen from the disk's centre (°). */
  glowAt: number;
}

/**
 * Desktop (keyframe 05b, 16:9): the curve in the lower right quadrant, the left third clear
 * for the words, the ship small just off the limb.
 */
export const WIDE: Shot = {
  fov: 0.293,
  lat: -17,
  lon: -41,
  near: 4.0,
  far: 4.64,
  roll: 10,
  left: 9.6,
  upward: 10.1,
  ship0: [-0.2, 0.1, 0.022],
  ship1: [-0.33, 0.19, 0.018],
  glowAt: 72,
};

/**
 * Phone (keyframe 05b, 9:16): over South America and the north coast of Brazil, the curve in
 * the lower half, the top third clear for the words, the ship in the middle third. North
 * turns left, so the coast at Alcântara reads land on the left and sea on the right, as in
 * the launch frames.
 */
export const TALL: Shot = {
  fov: 0.2887,
  lat: -24,
  lon: -57,
  near: 7,
  far: 8.14,
  roll: 0,
  left: -0.33,
  upward: 7.6,
  ship0: [-0.1, 0.08, 0.017],
  ship1: [0.01, 0.16, 0.014],
  glowAt: 58,
};

type Num = 'fov' | 'lat' | 'lon' | 'near' | 'far' | 'roll' | 'left' | 'upward' | 'glowAt';
export type ShotAt = (k: Num) => number;

/** Between a phone held upright and a wide screen, the shot moves from one to the other. */
const share = (aspect: number): number => smooth(0.7, 1.3, aspect);
export const shotFor =
  (aspect: number): ShotAt =>
  (k) =>
    mix(TALL[k], WIDE[k], share(aspect));
const shipFor = (aspect: number, k: 'ship0' | 'ship1', i: number): number =>
  mix(TALL[k][i] ?? 0, WIDE[k][i] ?? 0, share(aspect));

/** Rotate v about the unit axis a by angle (radians). */
const rotate = (v: Vec3, a: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(a, v), s)), scale(a, dot(a, v) * (1 - c)));
};

/** The camera over the shot's point, `dist` radii from the centre. */
export function shotView(shot: ShotAt, dist: number): View {
  const p = surface(shot('lat'), shot('lon'));
  // Looking straight down at the point, north up, east to the right.
  let fw = scale(p, -1);
  let up = norm(add([0, 1, 0], scale(p, -p[1])));
  // North turns to the left of the screen: the camera rolls the other way.
  up = rotate(up, fw, -shot('roll') * DEG);
  // Look off the centre, left and up, so the Earth sits low and to the right.
  fw = rotate(fw, up, shot('left') * DEG);
  const rt = cross(fw, up);
  fw = rotate(fw, rt, shot('upward') * DEG);
  up = cross(rt, fw);
  return { cam: scale(p, dist), fw: norm(fw), rt: norm(rt), up: norm(up), fov: shot('fov') };
}

/** The ray through a screen point (units of the height from the middle, y up). */
export const rayAt = (v: View, x: number, y: number): Vec3 =>
  norm(add(v.fw, add(scale(v.rt, x * v.fov), scale(v.up, y * v.fov))));

/** Where the ray from the camera meets the Earth (radius r), or null. */
export function hit(v: View, x: number, y: number, r = 1): Vec3 | null {
  const d = rayAt(v, x, y);
  const b = dot(v.cam, d);
  const c = dot(v.cam, v.cam) - r * r;
  const h = b * b - c;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t > 0 ? add(v.cam, scale(d, t)) : null;
}

/** Where a world point lands on the screen (units of the height), or null behind the camera. */
export function project(v: View, w: Vec3): { x: number; y: number } | null {
  const d: Vec3 = [w[0] - v.cam[0], w[1] - v.cam[1], w[2] - v.cam[2]];
  const z = dot(d, v.fw);
  if (z <= 0) return null;
  return { x: dot(d, v.rt) / z / v.fov, y: dot(d, v.up) / z / v.fov };
}

/**
 * How far the camera has moved out: 0 at the first stop, 1 at the rest, a little less and a
 * little more in the flights in and out, so it never stands still.
 */
export const travel = (p: number): number => (p - ARRIVE) / (REST - ARRIVE);

export function earthFrame(p: number, aspect: number): EarthFrame {
  const shot = shotFor(aspect);
  const u = travel(p);
  // Out of orbit: the height grows evenly with each beat; the Earth falls back, 1 to about 0.86.
  const view = shotView(shot, mix(shot('near'), shot('far'), u));
  // The Sun, fixed in the world: from the upper right of the first stop's view and a little
  // from behind the camera, so the face is in daylight, the limb up there catches it and the
  // night side falls off to the lower left.
  const base = shotView(shot, shot('near'));
  const sun = norm(add(add(scale(base.rt, 0.7), scale(base.up, 0.55)), scale(base.fw, -0.32)));
  const ga = shot('glowAt') * DEG;
  const glow = norm(
    add(add(scale(base.rt, Math.cos(ga)), scale(base.up, Math.sin(ga))), scale(base.fw, 0.15)),
  );
  const k = clamp01(u);
  const x0 = shipFor(aspect, 'ship0', 0);
  const y0 = shipFor(aspect, 'ship0', 1);
  const x1 = shipFor(aspect, 'ship1', 0);
  const y1 = shipFor(aspect, 'ship1', 1);
  // The bow along the way out. The camera only backs away here (no turn), so the stars behind
  // the ship hold still and its way on screen is the way it flies.
  const ship = {
    x: mix(x0, x1, k),
    y: mix(y0, y1, k),
    r: mix(shipFor(aspect, 'ship0', 2), shipFor(aspect, 'ship1', 2), k),
    roll: bowAlong(x1 - x0, y1 - y0),
    tilt: 0.86,
  };
  return {
    view,
    sun,
    glow,
    ship,
    light: { x: dot(sun, view.rt), y: dot(sun, view.up) },
  };
}

/**
 * The ring ship's drive on the first picture of the scene (progress 0, the still's), on a screen
 * `w` by `h`, from the top left (y down): where the launch's flame, seen from far, hands its
 * glow over (src/start/launch.ts). The drive sits down the spine from the ship's centre, as
 * src/scenes/ship.ts draws it in detail (`y0`, 1.42 radii).
 */
export function driveAt(w: number, h: number): readonly [number, number] {
  const s = earthFrame(0, w / Math.max(1, h)).ship;
  const d = 1.42 * s.r * h;
  return [w / 2 + s.x * h - Math.sin(s.roll) * d, h / 2 - s.y * h + Math.cos(s.roll) * d];
}
