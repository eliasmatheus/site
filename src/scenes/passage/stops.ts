/**
 * The passage from the orbit over the disk to the first moment without weight inside the
 * tesseract (docs/cenas/horizon.md and docs/cenas/the-fall.md, "Prova de movimento"). Its
 * seven stops, A to G, one gesture each, in seconds of the plan's own clock: the time it takes
 * with one gesture after the other. A to E close the Horizon, F and G open The fall.
 *
 * Constants only: the scene registry (and with it the landing's stage script) imports this.
 */
export const S = { A: 0, B: 1, C: 3, D: 5.5, E: 7.5, F: 8.5, G: 12.5 } as const;

/** Halfway through the flight from E to F: the two scenes meet here. */
export const SEAM = 8;

/** How long a pilot between two stops plays (ms): the plan's time between them. */
export const pilotMs = (from: number, to: number): number => Math.round((to - from) * 1000);
