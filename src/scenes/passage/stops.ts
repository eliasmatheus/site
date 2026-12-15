/**
 * The passage from the orbit over the disk to the first moment without weight inside the
 * tesseract (docs/cenas/horizon.md and docs/cenas/the-fall.md, "Prova de movimento"). Its
 * seven stops, A to G, one gesture each, in seconds of the plan's own clock: the time it takes
 * with one gesture after the other. A to E close the Horizon, F and G open The fall.
 *
 * Constants only: the scene registry (and with it the landing's stage script) imports this.
 */
export const S = { A: 0, B: 1, C: 3, D: 5.5, E: 7.5, F: 8.5, G: 12.5 } as const;

/**
 * The plan's clock since the fall into the hole was cut in three gestures (review of #137,
 * 15/12/2026): two stops more between B and C, B1 and B2, and five seconds where there were
 * two. From the last thread of light on (4.96 s), every older curve reads the same moment at
 * T minus 3 (`legacy` in timing.ts): the spray, the dark, the sphere, the fall and the float.
 * `S` above stays that older clock, the one those curves are written in.
 */
export const T = {
  A: 0,
  B: 1,
  B1: 2.4,
  B2: 4,
  C: 6,
  D: 8.5,
  E: 10.5,
  F: 11.5,
  G: 15.5,
} as const;

/** From here on T is the older clock plus 3: the last ray leaves, then the spray. */
export const SHIFT_FROM = 4.96;
export const SHIFT = 3;

/** Halfway through the flight from E to F: the two scenes meet here. */
export const SEAM = 8;

/** How long a pilot between two stops plays (ms): the plan's time between them. */
export const pilotMs = (from: number, to: number): number => Math.round((to - from) * 1000);
