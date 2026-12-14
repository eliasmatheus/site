/**
 * Where the wormhole sits on screen, from the tiny point to the tunnel's mouth. Pure functions,
 * in screen units: fractions of the height, from the middle of the picture, y up (as the shader
 * sees them). controller.ts projects the wormhole's direction; this module decides the circle.
 */

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/**
 * Where the wormhole settles at its mouth's stop, and how big: keyframe 08, a large dark sphere
 * right of the middle on a wide screen (996, 432, radius 234 of 1440 x 900), above the middle on
 * an upright one (195, 344, radius 143 of 390 x 844). No line of copy is up from the planet's
 * first move to the tunnel (frame.ts), so it no longer steps round the title; the ship keeps to
 * the lower left.
 */
export function wormSpot(aspect: number): Circle {
  if (aspect >= 0.8) return { x: 0.192 * aspect, y: 0.02, r: Math.min(0.26, 0.27 * aspect) };
  return { x: 0, y: 0.092, r: Math.min(0.17, aspect / 2 - 0.04) };
}

/**
 * Through the mouth: the sphere becomes the tunnel's mouth and grows past every corner of the
 * view, so once we are in, the wall is all there is (keyframe 09). `x`, `y` and `r` are the
 * sphere at the end of the plunge (its radius reaches the farthest corner, with a little to
 * spare). The tunnel is drawn in its own frame, fixed to the screen: its near rim centred on
 * the mouth with radius `t` (0.62 of the height; the wall within it runs past the edges), and
 * the far end at `end`, in units of `t` from that center (right of it on a desktop, as in the
 * frame; upright, low).
 */
export const mouthFor = (aspect: number) => {
  const phone = aspect < 0.8;
  const x = phone ? 0 : 0.1;
  const y = phone ? -0.02 : 0.02;
  return {
    x,
    y,
    r: Math.hypot(aspect / 2 + Math.abs(x), 0.5 + Math.abs(y)) + 0.05,
    t: 0.62,
    end: phone ? ([0.02, -0.26] as const) : ([0.12, 0.04] as const),
  };
};

/** The sphere's radius as a tiny point, before it shows anything. */
const POINT_R = 0.004;

/**
 * The wormhole at one moment of the departure. `seen` is where its direction lands on screen
 * through the camera; it drifts aside (`aside`, 0 to 1) to its spot and grows with the approach
 * (`approach`, 0 to 1). The plunge (`enter`, 0 to 1) then carries it from the spot to the mouth,
 * growing on a log scale so the way in keeps one speed of perspective.
 */
export function wormAt(
  seen: { x: number; y: number },
  spot: Circle,
  mouth: Circle,
  approach: number,
  aside: number,
  enter: number,
): Circle {
  const at = {
    // From where the camera sees it to its spot, once: the camera turning to it brings `seen`
    // to the middle as `aside` reaches 1, so adding the spot to it would count the move twice.
    x: seen.x + (spot.x - seen.x) * aside,
    y: seen.y + (spot.y - seen.y) * aside,
    r: POINT_R + (spot.r - POINT_R) * Math.pow(approach, 1.6),
  };
  if (enter <= 0) return at;
  return {
    x: at.x + (mouth.x - at.x) * enter,
    y: at.y + (mouth.y - at.y) * enter,
    r: at.r * Math.pow(mouth.r / at.r, enter),
  };
}
