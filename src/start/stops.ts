/**
 * The Start's beats (Elias, 15/12/2026): a character select screen, then the launch. The scene
 * registry imports this module, and with it the journey's stage script that also loads on the
 * landing: keep it to constants. What each point of the progress shows lives in launch.ts and
 * walk.ts, which load with the scene.
 *
 * Every step is the destination of one gesture (or of Start the journey) and plays by itself at
 * its own pace, a point of no return each (docs/arquitetura.md, "Ritmo"); scrolling up plays it
 * back.
 */

/**
 * The base: the character is picked. He turns to his left and walks out of the frame, and the
 * game starts: a cut to the launch base at night (keyframe 03's base, 05 without the flame).
 */
export const BASE = 0.5;
/** Lift-off (keyframe 05): the engines lit, the steam open, the rocket in the air. */
export const LIFT = 1;

export const START_STOPS = [0, BASE, LIFT] as const;

/** How long each step plays by itself (ms): out of the frame and the cut, then lift-off. */
export const START_AUTOPILOT = [
  { from: 0, to: BASE, ms: 1950 },
  { from: BASE, to: LIFT, ms: 3000 },
] as const;
