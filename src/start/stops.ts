/**
 * The Start's beats, from the plateau to the launch (issue #48, keyframes 04 and 05). The scene
 * registry imports this module, and with it the journey's stage script that also loads on the
 * landing: keep it to constants. What each point of the progress shows lives in launch.ts and
 * walk.ts, which load with the scene.
 *
 * Every step is the destination of one gesture (or of Start the journey) and plays by itself at
 * its own pace, a point of no return each (docs/arquitetura.md, "Ritmo"); scrolling up plays it
 * back. Until D the screen is the picture alone: no bars, no words, no button.
 */

/** A: at the lip. He has turned to the tower and walked to the edge of the plateau, his back to us. */
export const EDGE = 0.25;
/** B: on the path (keyframe 04). Small, walking down to the coast, the base lit, no flame. */
export const PATH = 0.5;
/** C: boarding. He is gone behind the grass; the lens closes on the base at night (keyframe 05). */
export const BOARD = 0.75;
/** D: lift-off (keyframe 05). The engines lit, the steam open, the rocket in the air. */
export const LIFT = 1;

export const START_STOPS = [0, EDGE, PATH, BOARD, LIFT] as const;

/**
 * How long each step plays by itself (ms): the walk to the lip (a 1.2 s turn on his feet, then
 * 1.9 m in 2 s), the path (3.4 m in 3.6 s), boarding (1.8 m in the first 60% of 3.2 s, then the
 * lens closes) and lift-off (3 s). Astra's plan of 15/12/2026.
 */
export const START_AUTOPILOT = [
  { from: 0, to: EDGE, ms: 3200 },
  { from: EDGE, to: PATH, ms: 3600 },
  { from: PATH, to: BOARD, ms: 3200 },
  { from: BOARD, to: LIFT, ms: 3000 },
] as const;
