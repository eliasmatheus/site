/**
 * Earth departure (keyframe 05b): the ring ship leaving a close orbit, between the launch on
 * the coast and the ringed planet. A breath after the roar: no quest, three calm beats.
 *
 * The scene registry imports this module, and with it the journey's stage script that also
 * loads on the landing: keep it to constants. What the camera does at each point lives in
 * frame.ts, which loads with the scene.
 *
 * The flight in plays what comes before ARRIVE: the launch dissolves into the lit Earth, its
 * flame far off ending on the ship's drive, and the cinema bars close in (desktop). The flight out plays what comes
 * after REST: the picture dims (never to black) and dissolves into the ringed planet's first
 * stop, already lit, the ship carried on in the same pose.
 */

/** First stop: in close orbit, the Earth filling the lower right, the ship just off it. */
export const ARRIVE = 0.14;
/** Second: the ship heads out, the Earth falls back. */
export const DRIFT = 0.5;
/** Third: the rest. The Earth smaller, the ship small in the dark, no words. */
export const REST = 0.86;

export const EARTH_STOPS = [ARRIVE, DRIFT, REST] as const;

/**
 * The dark: none on the way in (the launch dissolves straight into the lit Earth, issue #48);
 * from FADE_OUT[0] to FADE_OUT[1] (the flight out) it comes only to 0.72, so the picture is
 * never black before the ringed planet. Earth.astro draws it from --p with these numbers; keep
 * them in step.
 */
export const FADE_OUT = [0.88, 0.97] as const;

/**
 * Coming in, the first line waits for the second half of the flight: in the first half the
 * launch still dissolves over this picture (the progress stays at 0 there).
 */
export const LINE_IN = 0.02;

/** The cinema bars close in over the flight in, done at the first stop (desktop only). */
export const BARS_IN = ARRIVE;

/** The line on screen at progress p: one per stop, none at the rest. */
export const lineAt = (p: number): number =>
  p < LINE_IN ? -1 : p < (ARRIVE + DRIFT) / 2 ? 0 : p < (DRIFT + REST) / 2 ? 1 : -1;
