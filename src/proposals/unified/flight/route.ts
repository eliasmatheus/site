/**
 * The route: where the astronaut is at each knot of the trip, and where the camera sits and looks
 * (relative to him). One coordinate system for the whole trip: the sea at y 0, the church on a
 * low island ahead (-z), the cloud from y 36 to 72, then the curved climb through 2020 take-off,
 * five years in flight, the backlit ringed planet at dawn, and the full exposure pull-back.
 *
 * Owner: Neon (the flight). The story's stops (core/journey.ts) name knots by id; the look of each
 * knot lives in image/moods.ts, keyed by the same ids.
 */

export type Vec3 = readonly [number, number, number];

export interface Knot {
  id: string;
  /** His waist. */
  at: Vec3;
  /** Camera position and target, relative to him (landscape). */
  cam: Vec3;
  look: Vec3;
  /** The same for a tall (portrait) screen, where they differ. */
  camTall?: Vec3;
  lookTall?: Vec3;
  /** Extra turn about the vertical (radians) while he stands: the portrait faces the camera. */
  turn?: number;
}

export const KNOTS: readonly Knot[] = [
  // Portrait: almost frontal (+16 deg), right arm and Brazilian flag turned toward the lens,
  // eyes near 32% frame height, left side open for the neon parentheses on the water.
  {
    id: 'portrait',
    at: [0, 1.95, 0],
    cam: [0.32, 0.56, 2.38],
    look: [-0.46, 0.5, 0],
    camTall: [-0.04, 0.56, 1.9],
    lookTall: [-0.04, 0.46, 0],
    turn: -Math.PI + 0.28,
  },
  // Holds the same frontal portrait angle past k = 0.43 while the helmet closes, then begins
  // turning smoothly along the short 164 deg arc into the bay.
  {
    id: 'helmet',
    at: [0, 1.98, -0.35],
    cam: [0.16, 0.54, 2.55],
    look: [-0.36, 0.5, -0.6],
    camTall: [-0.02, 0.58, 2.08],
    lookTall: [-0.02, 0.46, -0.6],
    turn: -Math.PI + 0.25,
  },
  // Orbit behind his shoulder and skim low over the mirror bay toward the church island.
  {
    id: 'lift',
    at: [0.3, 3.6, -7],
    cam: [-2.2, 0.65, 6.2],
    look: [0.3, 0.2, -12],
    camTall: [-0.9, 0.75, 6.8],
    lookTall: [0.1, 0.25, -12],
    turn: 0,
  },
  { id: 'bay', at: [3.2, 5.5, -42], cam: [-3.6, 1.4, 9.0], look: [0.6, -1.1, -14] },
  // In circles (round 4, Opus blockout for Neon): a nearly closed loop over the bay, past four
  // unlit markers, before the church.
  { id: 'loop1', at: [10, 6, -62], cam: [2, 1.6, 8], look: [-1, -0.5, -12] },
  { id: 'loop2', at: [-4, 6.5, -76], cam: [8, 1.6, 1], look: [-12, -0.5, 0] },
  { id: 'loop3', at: [-14, 6.2, -58], cam: [-1, 1.6, -8], look: [2, -0.5, 12] },
  { id: 'shore', at: [1.2, 8.0, -90], cam: [2.6, 1.4, 9.5], look: [-0.6, 0.0, -16] },
  { id: 'door', at: [0, 8.2, -116], cam: [0.6, 1.3, 7.5], look: [0, -0.2, -12] },
  // Stop: structures, gliding inside the church nave as the lamp lights structural dimensions.
  {
    id: 'nave',
    at: [0, 7.4, -133],
    cam: [-4.8, -2.5, 6.2],
    look: [0.8, 1.8, -4],
    camTall: [-3.2, -1.8, 7.4],
    lookTall: [0.4, 1.5, -5],
  },
  { id: 'nave2', at: [0, 8.6, -150], cam: [2.2, 0.4, 7.8], look: [0, 2.5, -10] },
  { id: 'apse', at: [0, 15, -158], cam: [0.5, -6.5, 4.5], look: [0, 8, -1] },
  { id: 'roof', at: [0.8, 31, -156], cam: [3.2, -5, 5.2], look: [-0.4, 6, -2] },
  // Stop: the distance, suspended inside the silver cloud layer.
  {
    id: 'cloud',
    at: [2, 46, -148],
    cam: [3.4, 0.8, 5.4],
    look: [-0.8, 0.4, -3],
    camTall: [2.4, 0.6, 6.2],
    lookTall: [-0.3, 0.35, -3],
  },
  // Stop: the click, profile view with the Python line hanging ahead of him.
  {
    id: 'click',
    at: [1.2, 55, -141],
    cam: [-5.4, 0.5, 0.6],
    look: [1.2, 0.35, 1.5],
    camTall: [-5.6, 0.2, 0.4],
    lookTall: [1.0, 0.6, 0.5],
  },
  {
    id: 'runs',
    at: [0.9, 61, -137],
    cam: [-5.3, -0.3, 1.4],
    look: [1.1, 0.9, 1.2],
    camTall: [-5.6, -0.4, 0.9],
    lookTall: [0.9, 1.1, 0.6],
  },
  // Through the glowing parentheses and punching out above the cloud deck into full colour.
  { id: 'burst', at: [0.4, 76, -128], cam: [2.8, -3.4, 7.5], look: [-0.5, 3.5, -6] },
  { id: 'above', at: [0.8, 89, -142], cam: [-5.2, 1.1, 8.8], look: [1.4, 0.8, -11] },
  // Take-off (2020): curving ascent through three luminous portals (course, bootcamp, first job).
  {
    id: 'gate1',
    at: [5.2, 105, -165],
    cam: [3.4, -1.8, 8.8],
    look: [-0.8, 2.8, -12],
    camTall: [2.2, -1.6, 9.6],
    lookTall: [-0.4, 2.6, -12],
  },
  {
    id: 'liftoff',
    at: [-5.4, 125, -188],
    cam: [-5.4, -0.8, 8.2],
    look: [1.5, 2.2, -10],
    camTall: [-3.4, -0.9, 9.2],
    lookTall: [0.8, 2.0, -10],
  },
  {
    id: 'gate3',
    at: [5.0, 149, -214],
    cam: [3.8, -2.4, 8.8],
    look: [-1.0, 3.6, -12],
    camTall: [2.4, -2.0, 9.8],
    lookTall: [-0.5, 3.2, -12],
  },
  // A hundred pages (round 4, Opus blockout for Neon): a dive into the field of design boards,
  // then the Laravel test as a short S-curve with no dead zone.
  { id: 'pages', at: [2, 154, -228], cam: [-5, 1.5, 6], look: [2, -0.5, -6] },
  { id: 'test', at: [-1, 165, -237], cam: [3, -1, 8], look: [0, 1.5, -12] },
  // Five years in flight (2021 to 2026): banking S-curve through the chaos-to-order corridor.
  {
    id: 'rebuildIn',
    at: [-4.6, 173, -244],
    cam: [2.6, 1.1, 9.6],
    look: [0.4, 0.4, -15],
    camTall: [1.6, 1.2, 10.6],
    lookTall: [0.2, 0.4, -15],
  },
  {
    id: 'rebuild',
    at: [3.8, 192, -274],
    cam: [-6.4, 1.3, 6.8],
    look: [1.4, 0.3, -10],
    camTall: [-4.2, 1.4, 8.4],
    lookTall: [0.6, 0.3, -10],
  },
  {
    id: 'rebuildOut',
    at: [-3.4, 214, -306],
    cam: [3.2, -0.8, 9.2],
    look: [-0.6, 2.2, -14],
    camTall: [2.0, -0.6, 10.2],
    lookTall: [-0.3, 2.0, -14],
  },
  // Rigor (round 4, Opus blockout for Neon): a straight, locked rail through gates that open green,
  // then the four beats of the AI scale.
  { id: 'rigor', at: [-1, 222, -318], cam: [0, 0.6, 8], look: [0, 0.3, -14] },
  { id: 'scale', at: [0.5, 229, -329], cam: [3, -0.5, 8], look: [-1, 1, -12] },
  // Dawn over the backlit ringed planet (-170, 330, -860) with Astra's sun on its upper-left limb.
  {
    id: 'dawnIn',
    at: [1.5, 236, -340],
    cam: [4.2, 0.2, 8.6],
    look: [-3.2, 1.6, -15],
    camTall: [2.8, 0.2, 9.6],
    lookTall: [-2.2, 1.8, -15],
  },
  {
    id: 'dawn',
    at: [0, 246, -372],
    cam: [5.4, -0.5, 7.2],
    look: [-4.2, 2.1, -14.5],
    camTall: [4.6, -0.9, 10.4],
    lookTall: [-2.8, 2.0, -14.5],
  },
  // The photograph: wide pull-back showing the entire exposure reflected in the starting sea.
  {
    id: 'photograph',
    at: [0, 250, -388],
    cam: [520, -110, 194],
    look: [0, -125, 194],
    camTall: [760, -90, 194],
    lookTall: [0, -120, 194],
  },
  // Back down to the water (round 4): the trail closes the circle on the stone it started from.
  { id: 'descent', at: [0, 40, -40], cam: [6, 2, 12], look: [0, -6, -10] },
  // The second portrait: the same stone at dawn; he takes the helmet off.
  {
    id: 'home',
    at: [0, 1.95, 0],
    cam: [0.32, 0.56, 2.38],
    look: [-0.46, 0.5, 0],
    camTall: [-0.04, 0.56, 1.9],
    lookTall: [-0.04, 0.46, 0],
    // Relative to his heading down from the descent (+z), so he faces the camera as at the start.
    turn: 0.28,
  },
];
