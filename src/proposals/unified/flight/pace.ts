/**
 * The pace of the trip: where each stop sits on the scroll (so how long each flight lasts), how
 * slow the flight gets at a stop, how close it must be to settle on one, and how much wheel or
 * finger the whole trip takes.
 *
 * Owner: Neon (the flight). The order of the stops is the script's (core/journey.ts); these are
 * the timings.
 */

/** Scroll position of each stop, 0 to 1, in the order of core/journey.ts. */
export const STOP_AT: Record<string, number> = {
  portrait: 0,
  structures: 0.15,
  distance: 0.29,
  click: 0.4,
  liftoff: 0.55,
  rebuild: 0.7,
  dawn: 0.84,
  photograph: 1,
};

/** At a stop the flight keeps this share of its mean speed: a slow drift, never a dead halt. */
export const DRIFT = 0.22;

/** How close to a stop (in scroll) the flight settles on it once the visitor lets go. */
export const SETTLE = 0.035;

/** Wheel pixels for the whole trip. */
export const WHEEL_SPAN = 16000;

/** Screen heights of finger travel for the whole trip. */
export const TOUCH_SPAN = 9;
