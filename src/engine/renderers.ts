/**
 * One live WebGL renderer at a time. iOS Safari kills a page that holds too many WebGL
 * contexts, and the journey will have a dozen scenes that draw with WebGL. So the engine hands
 * a single context around: the WebGL scene nearest the camera owns it, and every other scene
 * shows a still (src/scenes/gl-slot.ts). Pure, no DOM.
 */

/**
 * How far past the middle of a flight the context stays with the scene that has it. Without
 * it, a visitor who stops halfway between two WebGL scenes would rebuild both renderers on
 * every small scroll.
 */
export const HANDOFF_SLACK = 0.15;

export interface OwnerInput {
  /** Per scene, in journey order: does it draw with WebGL? */
  gl: readonly boolean[];
  /** Per scene: is its layer on screen? */
  visible: readonly boolean[];
  /** Camera position (2.5 = halfway from scene 2 to scene 3). */
  f: number;
  /** The scene that owns the context now, or -1. */
  current: number;
}

/**
 * The scene that should own the one WebGL context, or -1 for none. Only a visible scene can
 * own it, so a scene off screen never holds a context. Between two candidates the nearest
 * wins, and the current owner keeps it until the other is clearly nearer.
 */
export function glOwner({ gl, visible, f, current }: OwnerInput): number {
  let best = -1;
  let bestDistance = Infinity;
  gl.forEach((isGl, j) => {
    if (!isGl || !visible[j]) return;
    const d = Math.abs(j - f);
    if (d < bestDistance) {
      best = j;
      bestDistance = d;
    }
  });
  const keep =
    current >= 0 &&
    current !== best &&
    gl[current] === true &&
    visible[current] === true &&
    Math.abs(current - f) <= bestDistance + 2 * HANDOFF_SLACK;
  return keep ? current : best;
}
