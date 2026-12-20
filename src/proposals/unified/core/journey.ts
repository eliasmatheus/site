/**
 * The story's spine: the stops, where they sit on the scroll, and how the flight eases between
 * them. One number drives everything: the scroll position `s`, 0 to 1. Between two stops the
 * flight eases, slow at each stop and fast in the middle, so a stop reads as a place and the space
 * between as a flight.
 *
 * Owner: Opus (the script). The knots themselves are Neon's (flight/route.ts), their look Astra's
 * (image/moods.ts).
 */
import { KNOTS } from '../flight/route';
import { BASE, MOODS, type Mood } from '../image/moods';
import { BEATS, driftAt, STOP_AT } from '../flight/pace';

export type StopId =
  | 'portrait'
  | 'circles'
  | 'click'
  | 'months'
  | 'pages'
  | 'inside'
  | 'rigor'
  | 'conductor'
  | 'photograph'
  | 'next';

export interface Stop {
  id: StopId;
  /** The knot (flight/route.ts id) where it happens. */
  knot: string;
  /** Where on the scroll, 0 to 1. */
  s: number;
}

/**
 * The story's active stops, in order. Matches the final eight-stop timing table (with `doors`
 * held via BEATS at s = 0.29 until Opus replaces StopId and core/copy.ts in step 2).
 */
export const STOPS: readonly Stop[] = [
  { id: 'portrait', knot: 'portrait', s: STOP_AT['portrait'] ?? 0 },
  { id: 'circles', knot: 'nave', s: STOP_AT['circles'] ?? 0 },
  { id: 'click', knot: 'click', s: STOP_AT['click'] ?? 0 },
  { id: 'pages', knot: 'pages', s: STOP_AT['pages'] ?? 0 },
  { id: 'inside', knot: 'rebuild', s: STOP_AT['inside'] ?? 0 },
  { id: 'conductor', knot: 'dawn', s: STOP_AT['conductor'] ?? 0 },
  { id: 'next', knot: 'home', s: STOP_AT['next'] ?? 0 },
];

const indexOf = (id: string): number => {
  const i = KNOTS.findIndex((k) => k.id === id);
  if (i < 0) throw new Error(`No knot "${id}" in flight/route.ts`);
  return i;
};

/** Knot index of each stop. */
export const STOP_KNOT: readonly number[] = STOPS.map((st) => indexOf(st.knot));

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => x * x * (3 - 2 * x);

interface Anchor {
  k: number;
  s: number;
  stop: boolean;
  drift: number;
}

const ANCHORS: Anchor[] = [
  ...STOPS.map((st, i) => ({
    k: STOP_KNOT[i] ?? 0,
    s: st.s,
    stop: true,
    drift: driftAt(st.id),
  })),
  ...BEATS.map((b) => ({ k: indexOf(b.knot) + b.offset, s: b.s, stop: false, drift: 0 })),
].sort((a, b) => a.s - b.s);

/**
 * How fast the knots go by at each anchor, in knots per scroll: slow (DRIFT of the mean) at a
 * stop, the mean of both sides at a beat, so the flight runs through a beat without a bump.
 */
const RATE: number[] = ANCHORS.map((a, i) => {
  const prev = ANCHORS[i - 1];
  const next = ANCHORS[i + 1];
  const left = prev ? (a.k - prev.k) / (a.s - prev.s) : 0;
  const right = next ? (next.k - a.k) / (next.s - a.s) : 0;
  return a.stop ? 0 : prev && next ? (left + right) / 2 : left || right;
});

/** Scroll position to knot position (0 to KNOTS.length - 1, fractional). */
export function knotAt(s: number): number {
  const x = clamp01(s);
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const a = ANCHORS[i];
    const b = ANCHORS[i + 1];
    if (!a || !b || x > b.s) continue;
    const t = clamp01((x - a.s) / (b.s - a.s));
    const span = b.k - a.k;
    if (span === 0) return a.k;
    // Tangents in units of the segment: per-stop drift at a stop, matched mean slope at a beat.
    const per = (b.s - a.s) / span;
    const m0 = a.stop ? a.drift : Math.min(3, (RATE[i] ?? 0) * per);
    const m1 = b.stop ? b.drift : Math.min(3, (RATE[i + 1] ?? 0) * per);
    const t2 = t * t;
    const t3 = t2 * t;
    const e = (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) + (t3 - t2) * m1;
    return a.k + span * e;
  }
  return KNOTS.length - 1;
}

/** Knot position of a knot id (for stages that place things at a knot). */
export function knotIndex(id: string): number {
  return indexOf(id);
}

const FULL: Mood[] = (() => {
  const out: Mood[] = [];
  let prev = BASE;
  for (const k of KNOTS) {
    // When the bay follows the church, restore the dark mirror sea base values before applying
    // Astra's bay mood so it does not inherit the church's desaturated fog and low bloom.
    const base = k.id === 'bay' ? { ...BASE, fly: prev.fly, lamp: prev.lamp } : prev;
    let m: Mood = { ...base, ...MOODS[k.id] };
    // Keep him standing during the in-place turn on the stone, then lift off cleanly into the gorge.
    if (k.id === 'helmet' || k.id === 'turn') m = { ...m, fly: 0.04 };
    else if (k.id === 'approach') m = { ...m, fly: 0.5, fov: 40 };
    // Keep sea-level water active and FOV tight (36 deg) through the water-level tide and click,
    // saving the cloud deck and wide climb FOV (56 deg) for the vertical burst after `click`.
    else if (k.id === 'shore') m = { ...m, water: 1, clouds: 0, fov: 40 };
    else if (k.id === 'roof' || k.id === 'cloud') m = { ...m, water: 1, clouds: 0, fov: 36 };
    else if (k.id === 'click') m = { ...m, water: 1, clouds: 0, fov: 40 };
    else if (k.id === 'runs') m = { ...m, water: 0.35, clouds: 0.65, fov: 44 };
    else if (k.id === 'gate1' || k.id === 'liftoff' || k.id === 'gate3') m = { ...m, fov: 56 };
    else if (k.id === 'photograph' || k.id === 'return')
      m = { ...m, water: 1, clouds: 0, dawn: 1, storm: 0, fly: 1, fov: 46 };
    out.push(m);
    prev = m;
  }
  return out;
})();

/** Mood at a fractional knot position, eased between knots. */
export function moodAt(k: number): Mood {
  const n = KNOTS.length;
  const i = Math.min(n - 2, Math.max(0, Math.floor(k)));
  const t = smooth(clamp01(k - i));
  const a = FULL[i] ?? BASE;
  const b = FULL[i + 1] ?? BASE;
  const m = { ...a };
  for (const key of Object.keys(a) as (keyof Mood)[]) {
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'number' && typeof vb === 'number') {
      (m as Record<keyof Mood, unknown>)[key] = va + (vb - va) * t;
    } else if (Array.isArray(va) && Array.isArray(vb)) {
      (m as Record<keyof Mood, unknown>)[key] = [0, 1, 2].map(
        (j) => (va[j] ?? 0) + ((vb[j] ?? 0) - (va[j] ?? 0)) * t,
      );
    }
  }
  return m;
}

const FIRST: Stop = { id: 'portrait', knot: 'portrait', s: STOP_AT['portrait'] ?? 0 };

/** The stop nearest to `s`, and how present it is (1 at the stop, 0 far from it). */
export function stopNear(s: number): { stop: Stop; index: number; presence: number } {
  let best = 0;
  let bestD = Infinity;
  STOPS.forEach((st, i) => {
    const d = Math.abs(st.s - s);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  const stop = STOPS[best] ?? FIRST;
  // The words of a stop hold for about 0.066 of the trip; the flight moments get the rest.
  const presence = 1 - smooth(clamp01((bestD - 0.018) / 0.03));
  return { stop, index: best, presence };
}

const CLICK_S = STOPS.find((st) => st.id === 'click')?.s ?? 0.4;

/**
 * Where the click's line of code is, 0 to 1, across its stop. Typed by 0.3, the error from 0.3 and
 * held over the stop (0.54), fixed by 0.75, run by 0.9, and the light breaks out at 1.
 */
const CLICK_FROM = CLICK_S - 0.045;
const CLICK_SPAN = 0.09;

export function clickPhase(s: number): number {
  return clamp01((s - CLICK_FROM) / CLICK_SPAN);
}

/** The scroll position where the line has just been fixed and runs. */
export const CLICK_FIXED_S = CLICK_FROM + CLICK_SPAN * 0.86;

const HOME_K = KNOTS.findIndex((k) => k.id === 'home');

/**
 * The visor seals just after the portrait and clears again on the stone at the end (the second
 * portrait): 0 (clear, his face) to 1 (the flight mirror), with its click at 0.5.
 */
export function visorAt(k: number): number {
  const on = clamp01((k - 0.25) / 0.35);
  const off = HOME_K > 0 ? clamp01((HOME_K - 0.25 - k) / 0.35) : 1;
  return Math.min(on, off);
}
