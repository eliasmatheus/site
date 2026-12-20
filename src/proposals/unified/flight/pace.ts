/**
 * The pace of the trip: the eight stops of the final script (2026-12-19-roteiro/final/ROTEIRO.md),
 * pinned flight beats (opening turn, basalt cliffs, circle crossing, bay orbit, tide, climb, test,
 * corridor + accelerating AI scale, return dive), per-stretch weight and speed-ceiling profiles,
 * and total wheel/touch span.
 *
 * Owner: Neon (the flight). Opus plugs the new eight stop ids into core/journey.ts in step 2;
 * legacy stop aliases stay here until then so nothing breaks in between.
 */

/** Scroll position of each stop, 0 to 1 (section 3 of final/ROTEIRO.md). */
export const STOP_AT: Record<string, number> = {
  // Final eight stops (0 to 7).
  portrait: 0,
  stands: 0.15,
  doors: 0.29,
  ran: 0.49,
  net: 0.64,
  inside: 0.76,
  time: 0.93,
  next: 1,
  // Legacy aliases kept until step 2 swaps core/journey.ts and core/copy.ts.
  circles: 0.15,
  click: 0.49,
  pages: 0.64,
  conductor: 0.93,
};

export interface BeatSpec {
  knot: string;
  offset: number;
  s: number;
}

/**
 * Flight beats pinned to explicit scroll positions (no settle, no stop card). Gives the three-part
 * opening (0..0.10), the church-to-bay transition, the water-level tide (0.34..0.44), the vertical
 * climb (0.53..0.59), the 2 s test turn, the corridor + geometrically accelerating AI ladder
 * (0.81..0.89), and the shoulder-mounted descent (0.95..0.99) intentional timing.
 */
export const BEATS: readonly BeatSpec[] = [
  // Opening (0 to 0.10) in three beats: turn in place, basalt cliffs, sustained circle crossing.
  { knot: 'turn', offset: -0.04, s: 0.03 },
  { knot: 'approach', offset: 0, s: 0.07 },
  { knot: 'lift', offset: 0.12, s: 0.1 },
  // Church exit into the dark mirror bay of four portals (0.21 to 0.34, Doors centered at 0.29).
  { knot: 'bay', offset: 0, s: 0.215 },
  { knot: 'loop2', offset: 0, s: 0.29 },
  // Tide and ad at water level (0.34 to 0.44): heavy scroll, basalt point submerges, ad under chin.
  { knot: 'shore', offset: 0, s: 0.34 },
  { knot: 'roof', offset: 0, s: 0.38 },
  { knot: 'cloud', offset: 0.25, s: 0.42 },
  // First vertical climb out of the water after the click (0.53 to 0.59, no stop on liftoff).
  { knot: 'above', offset: 0, s: 0.53 },
  { knot: 'gate3', offset: 0, s: 0.59 },
  // Quick 2 s Laravel test turn between No net and Inside and out.
  { knot: 'test', offset: 0.45, s: 0.685 },
  // Corridor (rigor irises, 0.81..0.835) + four geometrically accelerating AI beats (1.3 : 0.9 : 0.6 : 0.4).
  { knot: 'rigor', offset: -0.15, s: 0.81 },
  { knot: 'rigor', offset: 0.35, s: 0.835 },
  { knot: 'scale', offset: -0.25, s: 0.858 },
  { knot: 'scale', offset: 0.15, s: 0.874 },
  { knot: 'scale', offset: 0.55, s: 0.884 },
  { knot: 'scale', offset: 0.85, s: 0.89 },
  // Return to the water (0.95 to 0.99): shoulder-mounted descent seeing the trail reflected.
  { knot: 'photograph', offset: 0, s: 0.955 },
  { knot: 'return', offset: 0, s: 0.98 },
  { knot: 'descent', offset: 0, s: 0.992 },
];

/** Default stop drift share of mean speed: a slow breath, never a dead halt. */
export const DRIFT = 0.22;

/** Per-stop drift tangents so solemn stops hold steadier while kinetic stops keep momentum. */
export const STOP_DRIFT: Readonly<Record<string, number>> = {
  portrait: 0.18,
  stands: 0.12,
  circles: 0.12,
  doors: 0.18,
  ran: 0.14,
  click: 0.14,
  net: 0.24,
  pages: 0.24,
  inside: 0.22,
  time: 0.18,
  conductor: 0.18,
  next: 0.18,
};

export function driftAt(stopId: string): number {
  return STOP_DRIFT[stopId] ?? DRIFT;
}

/** How close to a stop (in scroll) the flight settles on it once the visitor lets go. */
export const SETTLE = 0.02;

export interface PaceSegment {
  /** Scroll start (0 to 1). */
  from: number;
  /** Scroll end (0 to 1). */
  to: number;
  /** Stretch identifier (matches final/ROTEIRO.md section 3). */
  id: string;
  /** Manual input multiplier (0.55 = heavy tide; never 0; ignored under prefers-reduced-motion). */
  weight: number;
  /** Maximum scroll velocity in `s` per second under a hard flick. */
  maxSpeed: number;
}

/**
 * Per-stretch motion profiles. The opening stays strictly capped so a hard flick never skips the
 * turn, cliffs, or circle crossing; the tide (0.34..0.44) adds physical weight (0.55x); the final
 * third (0.81..1.00, 19% of scroll) runs lighter and faster than the middle with zero caption brake.
 */
export const PACE_PROFILE: readonly PaceSegment[] = [
  { from: 0, to: 0.1, id: 'opening', weight: 0.92, maxSpeed: 0.045 },
  { from: 0.1, to: 0.21, id: 'stands', weight: 1, maxSpeed: 0.072 },
  { from: 0.21, to: 0.34, id: 'doors', weight: 0.95, maxSpeed: 0.07 },
  { from: 0.34, to: 0.44, id: 'tide', weight: 0.55, maxSpeed: 0.048 },
  { from: 0.44, to: 0.53, id: 'ran', weight: 1, maxSpeed: 0.078 },
  { from: 0.53, to: 0.59, id: 'climb', weight: 1.15, maxSpeed: 0.095 },
  { from: 0.59, to: 0.7, id: 'net', weight: 1, maxSpeed: 0.08 },
  { from: 0.7, to: 0.81, id: 'inside', weight: 1, maxSpeed: 0.082 },
  { from: 0.81, to: 0.89, id: 'corridor', weight: 1.28, maxSpeed: 0.1 },
  { from: 0.89, to: 0.95, id: 'time', weight: 1.18, maxSpeed: 0.096 },
  { from: 0.95, to: 1, id: 'return', weight: 1.22, maxSpeed: 0.098 },
];

const BLEND = 0.015;

/** Smoothly blended pace parameters (`weight`, `maxSpeed`) at scroll position `s`. */
export function paceAt(s: number): { weight: number; maxSpeed: number } {
  const x = Math.min(1, Math.max(0, s));
  let idx = PACE_PROFILE.length - 1;
  for (let i = 0; i < PACE_PROFILE.length; i++) {
    const seg = PACE_PROFILE[i];
    if (seg && x < seg.to) {
      idx = i;
      break;
    }
  }
  const cur = PACE_PROFILE[idx] ?? { from: 0, to: 1, id: 'default', weight: 1, maxSpeed: 0.08 };
  // Smooth blend across segment boundaries so weight and ceiling never step abruptly.
  const prev = PACE_PROFILE[idx - 1];
  if (prev && x - cur.from < BLEND) {
    const t = Math.min(1, Math.max(0, (x - cur.from) / BLEND));
    const e = 0.5 + 0.5 * (t * t * (3 - 2 * t));
    return {
      weight: prev.weight + (cur.weight - prev.weight) * e,
      maxSpeed: prev.maxSpeed + (cur.maxSpeed - prev.maxSpeed) * e,
    };
  }
  const next = PACE_PROFILE[idx + 1];
  if (next && cur.to - x < BLEND) {
    const t = Math.min(1, Math.max(0, (cur.to - x) / BLEND));
    const e = 0.5 + 0.5 * (t * t * (3 - 2 * t));
    return {
      weight: next.weight + (cur.weight - next.weight) * e,
      maxSpeed: next.maxSpeed + (cur.maxSpeed - next.maxSpeed) * e,
    };
  }
  return { weight: cur.weight, maxSpeed: cur.maxSpeed };
}

/**
 * Linear knee share of `maxSpeed`: normal reading scroll up to this fraction of the ceiling moves
 * 1:1 with zero wasted pixels; harder flicks saturate smoothly to `maxSpeed`.
 */
export const SPEED_KNEE = 0.72;

/** Wheel pixels for the whole trip at normal weight (total <= 15,000 px on desktop). */
export const WHEEL_SPAN = 12800;

/** Screen heights of finger travel for the whole trip on mobile touch. */
export const TOUCH_SPAN = 7.4;
