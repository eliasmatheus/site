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
  // Pierce dead-center through the epic submerged coral circle ([-9.0, 3.3, -14.3], r=4,
  // rotation.y = 0.56) with an intimate over-the-shoulder camera (~2.6 m) so the light fills the
  // screen as both astronaut and lens cross the threshold.
  {
    id: 'lift',
    at: [-9.0, 3.3, -14.3],
    cam: [1.55, 0.42, 2.15],
    look: [-3.2, 0.15, -6.2],
    camTall: [1.35, 0.52, 2.45],
    lookTall: [-3.0, 0.55, -6.2],
    turn: 0,
  },
  // Emerge low over the dark mirror basin, skimming right above the water with the camera tight
  // behind his shoulder (never a distant drone view).
  {
    id: 'bay',
    at: [-14.0, 3.2, -39],
    cam: [-0.5, 0.62, 2.9],
    look: [5.2, 0.3, -14],
    camTall: [-0.3, 0.72, 3.2],
    lookTall: [4.8, 0.45, -14],
  },
  // In circles: low, intimate over-the-shoulder loop past four pure-geometry neon portals rising
  // out of the dark mirror basin; each lights up ahead while his curved trail pulls away from it.
  {
    id: 'loop1',
    at: [11.0, 3.4, -56],
    cam: [-1.4, 0.68, 2.7],
    look: [3.4, 0.45, -13],
    camTall: [-1.2, 0.76, 3.1],
    lookTall: [4.2, 0.55, -13],
  },
  {
    id: 'loop2',
    at: [2.0, 3.6, -74],
    cam: [2.9, 0.72, 0.9],
    look: [-11.5, 0.45, -3.5],
    camTall: [3.2, 0.8, 0.9],
    lookTall: [-10.0, 0.55, -4.5],
  },
  {
    id: 'loop3',
    at: [-13.5, 3.5, -60],
    cam: [1.5, 0.72, 2.6],
    look: [-4.5, 0.4, -12],
    camTall: [1.3, 0.82, 3.0],
    lookTall: [-6.5, 0.5, -12],
  },
  {
    id: 'shore',
    at: [1.0, 6.2, -90],
    cam: [1.4, 0.9, 4.6],
    look: [-0.6, 0.2, -16],
    camTall: [1.6, 1.0, 5.2],
    lookTall: [-2.5, 0.2, -15],
  },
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
  // Four months (2020): tight climbing spiral through three luminous portals with converging contours.
  {
    id: 'gate1',
    at: [6.4, 105, -165],
    cam: [3.6, -1.8, 8.6],
    look: [-1.0, 2.8, -12],
    camTall: [2.4, -1.6, 9.5],
    lookTall: [-0.5, 2.6, -12],
  },
  {
    id: 'liftoff',
    at: [-6.6, 125, -188],
    cam: [-5.6, -0.8, 8.0],
    look: [1.6, 2.2, -10],
    camTall: [-3.6, -0.9, 9.1],
    lookTall: [0.9, 2.0, -10],
  },
  {
    id: 'gate3',
    at: [6.0, 148, -212],
    cam: [4.0, -2.2, 8.6],
    look: [-1.2, 3.2, -12],
    camTall: [2.6, -1.9, 9.6],
    lookTall: [-0.6, 2.9, -12],
  },
  // A hundred pages (four-month React contract): an exhilarating parachute dive through 100+
  // wireframe design boards that compile into pixel-perfect screens as he passes, followed by a
  // crisp S-snap through the Laravel test with zero dead zone into Agility / Rainforest.
  {
    id: 'pages',
    at: [1.8, 138, -228],
    cam: [-4.6, 3.1, 6.8],
    look: [1.4, -2.3, -9.5],
    camTall: [-3.0, 2.9, 8.2],
    lookTall: [0.6, -1.9, -9.5],
  },
  {
    id: 'test',
    at: [-3.2, 158, -238],
    cam: [4.0, -0.6, 7.6],
    look: [-0.8, 1.0, -10.5],
    camTall: [2.6, -0.5, 8.8],
    lookTall: [-0.4, 0.9, -10.5],
  },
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
  // Rigor (dental software company): dead-straight locked axial rail (zero roll, zero lateral
  // drift) through mechanical iris diaphragms, opening parabolically through the four AI scales.
  {
    id: 'rigor',
    at: [-1.0, 222, -319],
    cam: [0, 0.55, 7.6],
    look: [0, 0.25, -15],
    camTall: [0, 0.55, 8.8],
    lookTall: [0, 0.25, -15],
  },
  {
    id: 'scale',
    at: [1.8, 230, -332],
    cam: [4.0, -0.4, 8.4],
    look: [-1.4, 1.2, -13],
    camTall: [2.8, -0.3, 9.6],
    lookTall: [-0.8, 1.2, -13],
  },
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
  // Back down to the water: dives straight from the photograph onto the starting stone so the
  // frontal portrait framing and raised sightline are already settled before the helmet comes off.
  {
    id: 'descent',
    at: [0, 2.02, -0.55],
    cam: [0.34, 0.72, 2.52],
    look: [-0.44, 0.7, 0],
    camTall: [-0.04, 0.7, 2.02],
    lookTall: [-0.04, 0.62, 0],
    turn: 0.28,
  },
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
