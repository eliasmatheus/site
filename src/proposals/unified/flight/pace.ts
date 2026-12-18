/**
 * The pace of the trip: where each stop sits on the scroll (giving the luminous second half room
 * to breathe and accelerate), how slow the flight gets at a stop, how close it must be to settle
 * on one, and how much wheel or finger the whole trip takes.
 *
 * Owner: Neon (the flight). The order of the stops is the script's (core/journey.ts); these are
 * the timings.
 */

/** Scroll position of each stop, 0 to 1, in the order of core/journey.ts. */
export const STOP_AT: Record<string, number> = {
  portrait: 0,
  circles: 0.12,
  click: 0.26,
  months: 0.355,
  pages: 0.455,
  inside: 0.57,
  rigor: 0.67,
  conductor: 0.785,
  photograph: 0.895,
  next: 1,
};

/** At a stop the flight keeps this share of its mean speed: a slow drift, never a dead halt. */
export const DRIFT = 0.22;

/** How close to a stop (in scroll) the flight settles on it once the visitor lets go. */
export const SETTLE = 0.022;

/**
 * Single scroll speed ceiling, in neighbouring stops per second. Scales automatically with the
 * local distance between adjacent stops so a strong wheel, trackpad or touch flick travels
 * noticeably faster than a gentle one without ever skipping a stop, even as stops are added.
 */
export const MAX_STOPS_PER_SEC = 0.62;

/** Wheel pixels for the whole trip (~50 to 60 s at a comfortable explore pace). */
export const WHEEL_SPAN = 14800;

/** Screen heights of finger travel for the whole trip on mobile touch. */
export const TOUCH_SPAN = 8.2;
