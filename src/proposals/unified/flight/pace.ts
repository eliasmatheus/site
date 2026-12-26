/**
 * The pace of the trip: the eight stops of the final script (2026-12-19-roteiro/final/ROTEIRO.md),
 * pinned flight beats (three-part opening, four progressively slower turns around the basalt point,
 * water-level tide, vertical climb, 2 s test turn, the dive to the bridge, the second take-off with
 * its geometrically accelerating AI beats,
 * and shoulder-mounted return dive), per-stretch weight and speed-ceiling profiles, and wheel span.
 *
 * Owner: Neon (the flight).
 */

/** Scroll position of each stop, 0 to 1 (section 3 of final/ROTEIRO.md). */
export const STOP_AT: Record<string, number> = {
  portrait: 0,
  stands: 0.15,
  doors: 0.29,
  ran: 0.49,
  net: 0.64,
  inside: 0.76,
  time: 0.93,
  next: 1,
};

export interface BeatSpec {
  knot: string;
  offset: number;
  s: number;
}

/**
 * Flight beats pinned to explicit scroll positions (no settle, no stop card). Gives the three-part
 * opening (0..0.10), the four progressively slower bay turns around the basalt point (0.21..0.34),
 * the water-level tide (0.34..0.44), the vertical climb (0.53..0.59), the 2 s test turn, the
 * dive to the bridge, the thread's geometrically accelerating AI beats (0.81..0.89), and
 * the shoulder-mounted descent (0.95..0.99) intentional timing.
 */
export const BEATS: readonly BeatSpec[] = [
  // Opening (0 to 0.10): the opening's camera finds him on the stone by 0.03 (he barely moves
  // there), he turns in place, lifts off at about 0.06 and crosses the circle.
  { knot: 'portrait', offset: 0.1, s: 0.03 },
  { knot: 'turn', offset: -0.04, s: 0.045 },
  { knot: 'approach', offset: 0, s: 0.068 },
  { knot: 'lift', offset: 0.12, s: 0.1 },
  // Church second pass before exiting cleanly through the apse to the bay.
  { knot: 'nave2', offset: 0, s: 0.184 },
  // Doors (0.21 to 0.34): four progressively slower turns around the bay (loop2 is stop 0.29).
  { knot: 'bay', offset: 0, s: 0.214 },
  { knot: 'loop1', offset: 0, s: 0.244 },
  { knot: 'loop3', offset: 0.5, s: 0.326 },
  // Ad Portal approach, upright reading hover (0.382..0.424), and daylight crossing (0.458).
  { knot: 'shore', offset: 0, s: 0.352 },
  { knot: 'roof', offset: 0, s: 0.382 },
  { knot: 'cloud', offset: 0, s: 0.424 },
  { knot: 'cloud', offset: 0.55, s: 0.458 },
  // Hold at It ran while the line runs (core/journey.ts pins click+0.04 at s=0.512), then
  // two-moment climb: sunlit clouds (burst 0.532 -> above 0.548) and above the clouds between
  // the two luminous open arcs (liftoff 0.574 -> gate3 0.598).
  { knot: 'burst', offset: 0, s: 0.532 },
  { knot: 'above', offset: 0, s: 0.548 },
  { knot: 'liftoff', offset: 0, s: 0.574 },
  { knot: 'gate3', offset: 0, s: 0.598 },
  // Return curve to the already-working hero board (pages + 0.38), then 2 s Laravel test turn.
  { knot: 'pages', offset: 0.38, s: 0.662 },
  { knot: 'test', offset: 0.45, s: 0.686 },
  // The first job: down through the clouds (0.70), level over the water beside the bridge (0.728)
  // as the first walker crosses and the date turns, then Inside and out (stop, 0.76).
  { knot: 'descend', offset: 0, s: 0.704 },
  { knot: 'rebuildIn', offset: 0, s: 0.728 },
  // Up to the lit node on the crown while the new beam takes the load (rigor's line), then the
  // thread lifts him: four geometrically accelerating AI beats (1.3 : 0.9 : 0.6 : 0.4).
  { knot: 'rebuildOut', offset: 0, s: 0.79 },
  { knot: 'thread', offset: 0, s: 0.81 },
  { knot: 'scale', offset: -0.25, s: 0.85 },
  { knot: 'scale', offset: 0.15, s: 0.866 },
  { knot: 'scale', offset: 0.55, s: 0.878 },
  { knot: 'scale', offset: 0.85, s: 0.886 },
  // Return to the water (0.948 to 0.976): shoulder-mounted descent seeing the trail reflected,
  // settling cleanly into the frontal portrait before the Next stop text fades in.
  { knot: 'photograph', offset: 0, s: 0.948 },
  { knot: 'return', offset: 0, s: 0.962 },
  { knot: 'descent', offset: 0, s: 0.976 },
];

/** Default stop drift share of mean speed: a slow breath, never a dead halt. */
export const DRIFT = 0.22;

/** Per-stop drift tangents so solemn stops hold steadier while kinetic stops keep momentum. */
export const STOP_DRIFT: Readonly<Record<string, number>> = {
  portrait: 0.18,
  stands: 0.12,
  doors: 0.18,
  ran: 0.14,
  net: 0.24,
  inside: 0.22,
  time: 0.16,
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
 * turn, cliffs, or circle crossing; Doors decelerates smoothly across its four turns into the
 * 0.55x tide (0.34..0.44); the final third (0.81..1.00, 19% of scroll) stays lighter and faster
 * than the middle with zero caption brake.
 */
export const PACE_PROFILE: readonly PaceSegment[] = [
  { from: 0, to: 0.1, id: 'opening', weight: 0.92, maxSpeed: 0.045 },
  { from: 0.1, to: 0.21, id: 'stands', weight: 1, maxSpeed: 0.072 },
  { from: 0.21, to: 0.25, id: 'doors1', weight: 1.02, maxSpeed: 0.074 },
  { from: 0.25, to: 0.295, id: 'doors2', weight: 0.9, maxSpeed: 0.068 },
  { from: 0.295, to: 0.352, id: 'doors34', weight: 0.82, maxSpeed: 0.064 },
  { from: 0.352, to: 0.445, id: 'ad', weight: 0.68, maxSpeed: 0.044 },
  { from: 0.445, to: 0.525, id: 'ran', weight: 1, maxSpeed: 0.078 },
  { from: 0.525, to: 0.6, id: 'climb', weight: 1.25, maxSpeed: 0.095 },
  { from: 0.6, to: 0.7, id: 'net', weight: 1.08, maxSpeed: 0.082 },
  { from: 0.7, to: 0.81, id: 'inside', weight: 1.28, maxSpeed: 0.088 },
  { from: 0.81, to: 0.89, id: 'scale', weight: 1.6, maxSpeed: 0.1 },
  { from: 0.89, to: 0.95, id: 'time', weight: 1.16, maxSpeed: 0.096 },
  { from: 0.95, to: 1, id: 'return', weight: 1.4, maxSpeed: 0.098 },
];

const BLEND = 0.014;

/**
 * Where the trip holds a little so a line in flight can be read whole (Elias, 20/12: "it starts and
 * ends without giving a chance to read"). Around `at` (scroll), over `half` on each side, the same
 * wheel moves the flight less, down to `weight` of the stretch's own at the centre, eased in and
 * out (a cosine), so there is no bump. The words also stay up until read (core/app.ts).
 */
export interface Hold {
  at: number;
  half: number;
  weight: number;
  /** The line it is for (only for reading this table). */
  line: string;
}

export const HOLDS: readonly Hold[] = [
  { at: 0.19, half: 0.03, weight: 0.3, line: 'Church, second pass: every beam' },
  {
    at: 0.42,
    half: 0.02,
    weight: 0.7,
    line: 'The ad, arriving: it showed up while I was scrolling',
  },
  { at: 0.49, half: 0.03, weight: 0.72, line: 'It ran: the stop with the longest line' },
  { at: 0.662, half: 0.016, weight: 0.45, line: 'No net: this one already worked' },
  { at: 0.729, half: 0.018, weight: 0.45, line: 'The bridge: contract over, new job' },
  { at: 0.792, half: 0.015, weight: 0.5, line: 'The crown: nothing merged without a test' },
  { at: 0.85, half: 0.014, weight: 0.55, line: 'The thread: first AI wrote my lines' },
  { at: 0.893, half: 0.026, weight: 0.25, line: 'The lamp goes out: the way I worked died' },
];

/** How much the holds weigh at `s` (1 away from any). */
export function holdAt(s: number): number {
  let h = 1;
  for (const x of HOLDS) {
    const u = Math.abs(s - x.at) / x.half;
    if (u < 1) h = Math.min(h, 1 - (1 - x.weight) * (0.5 + 0.5 * Math.cos(Math.PI * u)));
  }
  return h;
}

/** Smoothly blended pace parameters (`weight`, `maxSpeed`) at scroll position `s`. */
export function paceAt(s: number): { weight: number; maxSpeed: number } {
  const p = stretchAt(s);
  const h = holdAt(s);
  return h < 1 ? { weight: p.weight * h, maxSpeed: p.maxSpeed * h } : p;
}

function stretchAt(s: number): { weight: number; maxSpeed: number } {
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
