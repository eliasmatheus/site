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
import { DRIFT, STOP_AT } from '../flight/pace';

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

/** The story's stops, in order (ROTEIRO.md, round 4). Flight moments between them are captions. */
export const STOPS: readonly Stop[] = [
  { id: 'portrait', knot: 'portrait', s: STOP_AT['portrait'] ?? 0 },
  { id: 'circles', knot: 'nave', s: STOP_AT['circles'] ?? 0 },
  { id: 'click', knot: 'click', s: STOP_AT['click'] ?? 0 },
  { id: 'months', knot: 'liftoff', s: STOP_AT['months'] ?? 0 },
  { id: 'pages', knot: 'pages', s: STOP_AT['pages'] ?? 0 },
  { id: 'inside', knot: 'rebuild', s: STOP_AT['inside'] ?? 0 },
  { id: 'rigor', knot: 'rigor', s: STOP_AT['rigor'] ?? 0 },
  { id: 'conductor', knot: 'dawn', s: STOP_AT['conductor'] ?? 0 },
  { id: 'photograph', knot: 'photograph', s: STOP_AT['photograph'] ?? 0 },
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

/** Scroll position to knot position (0 to KNOTS.length - 1, fractional). */
export function knotAt(s: number): number {
  const x = clamp01(s);
  for (let i = 0; i < STOPS.length - 1; i++) {
    const a = STOPS[i];
    const b = STOPS[i + 1];
    const ka = STOP_KNOT[i];
    const kb = STOP_KNOT[i + 1];
    if (!a || !b || ka === undefined || kb === undefined) continue;
    if (x <= b.s) {
      const t = (x - a.s) / (b.s - a.s);
      const e = DRIFT * t + (1 - DRIFT) * smooth(t);
      return ka + (kb - ka) * e;
    }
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
    const m = { ...prev, ...MOODS[k.id] };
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
  const presence = 1 - smooth(clamp01((bestD - 0.025) / 0.04));
  return { stop, index: best, presence };
}

const CLICK_S = STOPS.find((st) => st.id === 'click')?.s ?? 0.4;

/**
 * Where the click's line of code is, 0 to 1, across its stop. Typed by 0.3, the error from 0.3 and
 * held over the stop (0.54), fixed by 0.75, run by 0.9, and the light breaks out at 1.
 */
export function clickPhase(s: number): number {
  return clamp01((s - (CLICK_S - 0.055)) / 0.1);
}

/** The scroll position where the line has just been fixed and runs. */
export const CLICK_FIXED_S = CLICK_S - 0.055 + 0.1 * 0.86;

const HOME_K = KNOTS.findIndex((k) => k.id === 'home');

/**
 * The helmet goes on just after the portrait and comes off again on the stone at the end (the
 * second portrait): 0 (off) to 1 (on), with its click at 0.5.
 */
export function helmetAt(k: number): number {
  const on = clamp01((k - 0.25) / 0.35);
  const off = HOME_K > 0 ? clamp01((HOME_K - 0.25 - k) / 0.35) : 1;
  return Math.min(on, off);
}
