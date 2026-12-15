/**
 * Where the wormhole sits on screen, from the tiny point to the tunnel's mouth. Pure functions,
 * in screen units: fractions of the height, from the middle of the picture, y up (as the shader
 * sees them). controller.ts projects the wormhole's direction; this module decides the circle.
 */
import { MOUTH_AT } from './beats';

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/**
 * Where the wormhole settles at its mouth's stop, and how big: keyframe 08, a large dark sphere
 * right of the middle on a wide screen (996, 432, radius 234 of 1440 x 900), above the middle on
 * an upright one (195, 344, radius 143 of 390 x 844). No line of copy is up from the planet's
 * first move to the tunnel (frame.ts), so it no longer steps round the title; the ship keeps to
 * the lower left.
 */
export function wormSpot(aspect: number): Circle {
  if (aspect >= 0.8) return { x: 0.192 * aspect, y: 0.02, r: Math.min(0.26, 0.27 * aspect) };
  return { x: 0, y: 0.092, r: Math.min(0.17, aspect / 2 - 0.04) };
}

/**
 * Through the mouth: the sphere becomes the tunnel's mouth and grows past every corner of the
 * view, so once we are in, the wall is all there is (keyframe 09). `x`, `y` and `r` are the
 * sphere at the end of the plunge (its radius reaches the farthest corner, with a little to
 * spare). The tunnel is drawn in its own frame, fixed to the screen: its near rim centred on
 * the mouth with radius `t` (0.62 of the height; the wall within it runs past the edges), and
 * the far end at `end`, in units of `t` from that center (right of it on a desktop, as in the
 * frame; upright, low).
 */
export const mouthFor = (aspect: number) => {
  const phone = aspect < 0.8;
  const x = phone ? 0 : 0.1;
  const y = phone ? -0.02 : 0.02;
  return {
    x,
    y,
    r: Math.hypot(aspect / 2 + Math.abs(x), 0.5 + Math.abs(y)) + 0.05,
    t: 0.62,
    end: phone ? ([0.02, -0.26] as const) : ([0.12, 0.04] as const),
  };
};

/**
 * A monotone cubic through the points (xs, ys) (Fritsch and Carlson): no overshoot between two
 * keyframes, flat where two neighbours hold the same value, held at the ends outside them.
 */
export function monotone(xs: readonly number[], ys: readonly number[]): (x: number) => number {
  const n = xs.length;
  const x = (i: number): number => xs[i] ?? 0;
  const y = (i: number): number => ys[i] ?? 0;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((y(i + 1) - y(i)) / (x(i + 1) - x(i)));
  const slope = (i: number): number => d[i] ?? 0;
  const m: number[] = xs.map((_, i) => {
    if (i === 0) return slope(0);
    if (i === n - 1) return slope(n - 2);
    const a = slope(i - 1);
    const b = slope(i);
    return a * b <= 0 ? 0 : (a + b) / 2;
  });
  for (let i = 0; i < n - 1; i++) {
    const di = slope(i);
    if (di === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = (m[i] ?? 0) / di;
    const b = (m[i + 1] ?? 0) / di;
    const h = Math.hypot(a, b);
    if (h > 3) {
      m[i] = (3 * a * di) / h;
      m[i + 1] = (3 * b * di) / h;
    }
  }
  return (at: number): number => {
    if (at <= x(0)) return y(0);
    if (at >= x(n - 1)) return y(n - 1);
    let i = 0;
    while (at > x(i + 1)) i++;
    const h = x(i + 1) - x(i);
    const t = (at - x(i)) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * y(i) +
      (t3 - 2 * t2 + t) * h * (m[i] ?? 0) +
      (-2 * t3 + 3 * t2) * y(i + 1) +
      (t3 - t2) * h * (m[i + 1] ?? 0)
    );
  };
}

/**
 * The plunge, one radial coordinate from the sphere at its spot to the mouth past every corner
 * (handoff of 15/12/2026, "Entrada"): the sphere's radius at each mark, in screen heights, wide
 * and upright. In between, log R follows a monotone cubic in the progress, with no second easing
 * (the autopilot's glide already eases it). The border leaves the screen by the last mark.
 */
export const ENTRY_P = [MOUTH_AT, 0.362, 0.378, 0.393] as const;
const ENTRY_R_WIDE = [0.26, 0.34, 0.58] as const;
const ENTRY_R_TALL = [0.17, 0.23, 0.36] as const;

const entryCurves = new Map<string, (p: number) => number>();

/**
 * How far the plunge has gone at progress p, 0 at the sphere's spot to 1 at the mouth: the
 * fraction of the way in log R, so the center moves with the radius and both reach the mouth
 * together.
 */
export function entryAt(p: number, aspect: number): number {
  if (p <= ENTRY_P[0]) return 0;
  if (p >= ENTRY_P[3]) return 1;
  const spot = wormSpot(aspect);
  const mouth = mouthFor(aspect);
  const tall = aspect < 0.8;
  const key = `${tall ? 't' : 'w'}${spot.r.toFixed(4)}:${mouth.r.toFixed(4)}`;
  let curve = entryCurves.get(key);
  if (!curve) {
    const marks = tall ? ENTRY_R_TALL : ENTRY_R_WIDE;
    // Squarer windows have a smaller sphere: the marks keep their ratio to it.
    const k = spot.r / marks[0];
    const rs = [spot.r, marks[1] * k, marks[2] * k, mouth.r];
    curve = monotone(
      ENTRY_P,
      rs.map((r) => Math.log(r)),
    );
    entryCurves.set(key, curve);
  }
  return (curve(p) - Math.log(spot.r)) / Math.log(mouth.r / spot.r);
}

/** The sphere's radius as a tiny point, before it shows anything. */
const POINT_R = 0.004;

/**
 * The wormhole at one moment of the departure. `seen` is where its direction lands on screen
 * through the camera; it drifts aside (`aside`, 0 to 1) to its spot and grows with the approach
 * (`approach`, 0 to 1). The plunge (`enter`, 0 to 1, entryAt) then carries it from the spot to
 * the mouth, growing on a log scale so the way in keeps one speed of perspective.
 */
export function wormAt(
  seen: { x: number; y: number },
  spot: Circle,
  mouth: Circle,
  approach: number,
  aside: number,
  enter: number,
): Circle {
  const at = {
    // From where the camera sees it to its spot, once: the camera turning to it brings `seen`
    // to the middle as `aside` reaches 1, so adding the spot to it would count the move twice.
    x: seen.x + (spot.x - seen.x) * aside,
    y: seen.y + (spot.y - seen.y) * aside,
    r: POINT_R + (spot.r - POINT_R) * Math.pow(approach, 1.6),
  };
  if (enter <= 0) return at;
  return {
    x: at.x + (mouth.x - at.x) * enter,
    y: at.y + (mouth.y - at.y) * enter,
    r: at.r * Math.pow(mouth.r / at.r, enter),
  };
}
