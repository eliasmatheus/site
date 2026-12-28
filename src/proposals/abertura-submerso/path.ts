/**
 * The way up, as pure functions of the scroll `p` (0 under the sea, 1 the journey's drawing of
 * the church): the camera, and where he is in its frame. Every channel is a monotone cubic, so
 * nothing overshoots, and the way back is the way out, reversed.
 *
 * The last key is not written here: it is the journey's own camera at that moment, measured each
 * frame, so the opening lands on it exactly.
 */
export const CHANNELS = [
  // Camera (metres, sea level at y = 0), then heading and pitch (degrees, 0 is due north, into
  // the church), then the vertical field of view.
  'x',
  'y',
  'z',
  'yaw',
  'pitch',
  'fov',
  // His waist on screen (-1 to 1), how far from the lens, and how upright he is (degrees).
  'bx',
  'by',
  'far',
  'up',
] as const;
export type Channel = (typeof CHANNELS)[number];
export type Key = Record<Channel, number>;

/** Where the waterline sits in the middle of the lens (art, frame b). */
export const SPLIT = 0.52;
/** Out of the water, drops still falling from his boots (art, frame c). */
export const CLEAR = 0.8;

const AT = [0, 0.2, 0.4, SPLIT, 0.64, CLEAR] as const;

const WIDE: readonly Key[] = [
  { x: -5, y: -5.8, z: -17.5, yaw: -6, pitch: 14, fov: 60, bx: -0.36, by: 0, far: 4, up: 54 },
  {
    x: -4.7,
    y: -4.1,
    z: -17.7,
    yaw: -5,
    pitch: 12,
    fov: 57,
    bx: -0.38,
    by: 0.02,
    far: 4.2,
    up: 51,
  },
  { x: -4, y: -1.6, z: -18.2, yaw: -2, pitch: 5, fov: 51, bx: -0.41, by: 0, far: 4.5, up: 45 },
  { x: -3.4, y: 0.42, z: -18.8, yaw: 0, pitch: 1, fov: 48, bx: -0.46, by: -0.2, far: 5.3, up: 38 },
  {
    x: -2.9,
    y: 1.45,
    z: -19.6,
    yaw: 0.8,
    pitch: 0.4,
    fov: 47,
    bx: -0.46,
    by: -0.13,
    far: 5.4,
    up: 27,
  },
  {
    x: -2,
    y: 2.4,
    z: -21.6,
    yaw: 1.4,
    pitch: 0.6,
    fov: 46.4,
    bx: -0.5,
    by: -0.12,
    far: 6.8,
    up: 9,
  },
];

/** On a phone the frame is a column: the church above him, the rock under them both. */
const TALL: readonly Key[] = [
  { x: -3.4, y: -6, z: -17.5, yaw: 2, pitch: 16, fov: 74, bx: -0.4, by: -0.17, far: 5, up: 42 },
  {
    x: -3.3,
    y: -4.2,
    z: -17.8,
    yaw: 2,
    pitch: 13,
    fov: 75,
    bx: -0.48,
    by: -0.14,
    far: 5.3,
    up: 40,
  },
  {
    x: -3.1,
    y: -1.9,
    z: -18.4,
    yaw: 2.2,
    pitch: 6,
    fov: 78,
    bx: -0.68,
    by: -0.13,
    far: 5.7,
    up: 37,
  },
  { x: -3, y: 0.5, z: -19, yaw: 2.3, pitch: 2, fov: 80, bx: -0.86, by: -0.14, far: 6.5, up: 33 },
  {
    x: -2.9,
    y: 1.9,
    z: -20,
    yaw: 2.2,
    pitch: 1.6,
    fov: 82,
    bx: -0.84,
    by: -0.02,
    far: 7.4,
    up: 24,
  },
  {
    x: -2.75,
    y: 2.8,
    z: -21.8,
    yaw: 3.2,
    pitch: 2.4,
    fov: 86,
    bx: -0.7,
    by: -0.02,
    far: 7.3,
    up: 9,
  },
];

/** Fritsch and Carlson's monotone cubic through `ys` at `xs`. */
function monotone(xs: readonly number[], ys: readonly number[], x: number): number {
  const n = xs.length;
  const X = (i: number): number => xs[i] ?? 0;
  const Y = (i: number): number => ys[i] ?? 0;
  if (x <= X(0)) return Y(0);
  if (x >= X(n - 1)) return Y(n - 1);
  let i = 0;
  while (x > X(i + 1)) i++;
  const slope = (j: number): number => (Y(j + 1) - Y(j)) / (X(j + 1) - X(j));
  const tangent = (j: number): number => {
    // Still at both ends: the opening rests, and the landing does not hit a wall.
    if (j === 0 || j === n - 1) return 0;
    const a = slope(j - 1);
    const b = slope(j);
    if (a * b <= 0) return 0;
    const h0 = X(j) - X(j - 1);
    const h1 = X(j + 1) - X(j);
    return (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
  };
  const h = X(i + 1) - X(i);
  const t = (x - X(i)) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    Y(i) * (2 * t3 - 3 * t2 + 1) +
    tangent(i) * h * (t3 - 2 * t2 + t) +
    Y(i + 1) * (3 * t2 - 2 * t3) +
    tangent(i + 1) * h * (t3 - t2)
  );
}

const xs = [...AT, 1];

export function pathAt(p: number, tall: boolean, end: Key, out: Key): Key {
  const keys = tall ? TALL : WIDE;
  for (const c of CHANNELS) {
    const ys = keys.map((k) => k[c]);
    ys.push(end[c]);
    out[c] = monotone(xs, ys, p);
  }
  return out;
}
