/**
 * The route: where the astronaut is at each knot of the trip, and where the camera sits and looks
 * (relative to him). One coordinate system for the whole trip: the sea at y 0, the church on a
 * low island ahead (-z), the cloud from y 36 to 72, then the climb to orbit.
 *
 * Owner: Neon (the flight). The story's stops (core/journey.ts) name knots by id; the look of each
 * knot lives in image/moods.ts, keyed by the same ids. Add or move knots freely: keep the ids the
 * stops and moods use.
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
  // The portrait: on a flat stone in the mirror, three quarters to us, the parentheses far behind.
  {
    id: 'portrait',
    at: [0, 1.95, 0],
    cam: [0.42, 0.66, 2.3],
    look: [-0.62, 0.6, 0],
    camTall: [0.12, 0.72, 2.55],
    lookTall: [0, 0.42, 0],
    turn: Math.PI - 0.5,
  },
  // Helmet on, he turns to the bay; the camera comes round behind him.
  {
    id: 'helmet',
    at: [0, 2.05, -0.8],
    cam: [-1.5, 0.45, 3.6],
    look: [-0.7, 0.5, -9],
    camTall: [-0.5, 0.55, 4],
    lookTall: [0, 0.5, -9],
    turn: 0,
  },
  { id: 'lift', at: [0.3, 3.6, -7], cam: [2.4, 0.6, 6.5], look: [-0.6, 0.2, -12] },
  { id: 'bay', at: [3, 5.5, -42], cam: [-3.5, 1.4, 9], look: [0.6, -1.2, -14] },
  { id: 'shore', at: [1.2, 8, -90], cam: [2.5, 1.4, 9.5], look: [-0.6, 0, -16] },
  { id: 'door', at: [0, 8.2, -116], cam: [0.6, 1.3, 7.5], look: [0, -0.2, -12] },
  // Stop: structures, in the nave.
  { id: 'nave', at: [0, 7.4, -133], cam: [-4.8, -2.6, 6.2], look: [0.8, 1.8, -4] },
  { id: 'nave2', at: [0, 8.6, -150], cam: [2.2, 0.4, 7.8], look: [0, 2.5, -10] },
  { id: 'apse', at: [0, 15, -158], cam: [0.5, -6.5, 4.5], look: [0, 8, -1] },
  { id: 'roof', at: [0.8, 31, -156], cam: [3.2, -5, 5.2], look: [-0.4, 6, -2] },
  // Stop: the distance, inside the cloud.
  { id: 'cloud', at: [2, 46, -148], cam: [3.4, 0.8, 5.4], look: [-0.8, 0.4, -3] },
  // Stop: the click, his profile, the line of code ahead of him.
  {
    id: 'click',
    at: [1.2, 55, -141],
    cam: [-5.4, 0.5, 0.6],
    look: [1.2, 0.35, 1.5],
    camTall: [-5.6, 0.2, 0.4],
    lookTall: [1, 0.6, 0.5],
  },
  {
    id: 'runs',
    at: [0.9, 61, -137],
    cam: [-5.3, -0.3, 1.4],
    look: [1.1, 0.9, 1.2],
    camTall: [-5.6, -0.4, 0.9],
    lookTall: [0.9, 1.1, 0.6],
  },
  // Through the parentheses and out of the top of the cloud.
  { id: 'burst', at: [0.4, 76, -128], cam: [2.8, -3.4, 7.5], look: [-0.5, 3.5, -6] },
  { id: 'above', at: [0, 88, -142], cam: [-5.5, 1.2, 9], look: [1.6, 0.6, -10] },
  // The take-off: three lights on the way up (course, bootcamp, first job).
  { id: 'gate1', at: [0, 104, -164], cam: [3, -2, 9], look: [0, 3, -10] },
  { id: 'liftoff', at: [0, 124, -186], cam: [-6, -1, 8], look: [1, 2, -8] },
  { id: 'gate3', at: [0, 148, -212], cam: [3, -3, 9], look: [0, 4, -10] },
  // Five years in flight: the field that goes from chaos to order.
  { id: 'rebuildIn', at: [0, 172, -242], cam: [2, 1, 10], look: [0, 0, -14] },
  { id: 'rebuild', at: [0, 190, -272], cam: [-7, 1.5, 6], look: [2, 0, -6] },
  { id: 'rebuildOut', at: [0, 212, -304], cam: [3, -1, 9], look: [0, 2, -12] },
  // Dawn over the ringed planet.
  { id: 'dawnIn', at: [0, 236, -340], cam: [-2, 0.6, 9], look: [0, 0.5, -14] },
  { id: 'dawn', at: [0, 246, -372], cam: [-5, 0.8, 7], look: [3, 1, -12] },
  // The photograph: the camera pulls far back to see the whole exposure at once.
  {
    id: 'photograph',
    at: [0, 250, -388],
    cam: [520, -110, 194],
    look: [0, -125, 194],
    camTall: [760, -90, 194],
    lookTall: [0, -120, 194],
  },
];
