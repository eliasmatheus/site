/**
 * The route: where the astronaut is at each knot of the trip, and where the camera sits and looks
 * (relative to him). Camera stays intimate (2.4 to 5.2 m) for the entire trip. One coordinate
 * system: standing turn on the basalt stone facing the cliffs and submerged circle, straight into
 * the concrete church nave, out through the apse into the dark mirror bay of four light portals
 * orbiting a basalt point, drifting at water level through the rising tide and the click, then
 * punching vertically above the clouds for the first time through 2020 take-off, 100 screens,
 * five years in flight, the locked rigor rail and accelerating AI scale, the backlit ringed planet
 * at dawn, and a shoulder-mounted descent back to the starting stone.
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

/** Shared basalt point inside the bay orbit that the rising tide covers (y <= 2.40 m). */
export const BASALT_POINT: readonly [number, number, number] = [-1.5, 0, -133];
/** Crest height of the basalt point (metres above sea y = 0). */
export const BASALT_POINT_CREST = 2.25;
/** Tide height that fully covers the basalt point (metres above sea y = 0). */
export const TIDE_COVER_Y = 2.4;
/** Center of the closing violet door on the dawn horizon (base at y = 0, facing portrait stone). */
export const VIOLET_DOOR_AT: readonly [number, number, number] = [-18, 0, -34];

export const KNOTS: readonly Knot[] = [
  // 0. Portrait: almost frontal (+16 deg), right arm and Brazilian flag turned toward the lens,
  // eyes near 32% frame height, left side open for the glowing submerged circle on the water.
  {
    id: 'portrait',
    at: [0, 1.95, 0],
    cam: [0.32, 0.56, 2.38],
    look: [-0.46, 0.5, 0],
    camTall: [-0.04, 0.56, 1.9],
    lookTall: [-0.04, 0.46, 0],
    turn: -Math.PI + 0.28,
  },
  // 1. Visor seals while he stays standing on the stone facing nearly frontal; camera begins a
  // smooth rightward orbit around his shoulder before flight begins.
  {
    id: 'helmet',
    at: [-0.1, 1.95, -0.16],
    cam: [0.95, 0.56, 2.24],
    look: [-0.95, 0.48, -1.2],
    camTall: [0.52, 0.56, 1.96],
    lookTall: [-0.45, 0.46, -1.2],
    turn: -Math.PI + 0.24,
  },
  // 2. Standing turn completed on the basalt stone (not flying yet): he faces straight down the
  // volcanic canyon toward the submerged coral circle, camera tucked behind his right shoulder.
  {
    id: 'turn',
    at: [-0.42, 1.97, -0.67],
    cam: [1.68, 0.5, 1.66],
    look: [-4.8, 0.35, -7.8],
    camTall: [1.38, 0.56, 2.18],
    lookTall: [-4.2, 0.48, -7.8],
    turn: 0,
  },
  // 3. Approach: liftoff into the wet volcanic basalt gorge with room to see both cliff walls and
  // foreground parallax stones before they pass behind.
  {
    id: 'approach',
    at: [-4.6, 2.75, -7.3],
    cam: [1.55, 0.46, 2.12],
    look: [-3.8, 0.28, -6.2],
    camTall: [1.35, 0.54, 2.4],
    lookTall: [-3.5, 0.48, -6.2],
    turn: 0,
  },
  // 4. Crossing: pierce dead-center through the epic submerged coral circle ([-9.0, 3.3, -14.3],
  // r=4, rotation.y = 0.56) at 2.68 m over-the-shoulder so diffuse light fills the frame.
  {
    id: 'lift',
    at: [-9.0, 3.3, -14.3],
    cam: [1.55, 0.42, 2.15],
    look: [-3.2, 0.15, -6.2],
    camTall: [1.35, 0.52, 2.45],
    lookTall: [-3.0, 0.55, -6.2],
    turn: 0,
  },
  // 5. Church entry (civil engineering comes first): under the facade lintel at z = -52, 3.45 m.
  {
    id: 'door',
    at: [-2.2, 4.8, -44],
    cam: [1.15, 0.55, 3.2],
    look: [1.4, 1.35, -14],
    camTall: [0.95, 0.62, 3.65],
    lookTall: [1.0, 1.25, -14],
  },
  // 6. Stop 1 (What stands): straight inside the church nave, zero roll, close at 3.4 m.
  {
    id: 'nave',
    at: [0, 6.6, -64],
    cam: [-1.05, -0.35, 3.22],
    look: [0.35, 1.75, -11],
    camTall: [0.82, -0.25, 3.65],
    lookTall: [-0.15, 1.55, -11],
  },
  // 7. Second pass by the same beam and his shadow at [-1.7, 8.3, -83.2]: slight turn frames both.
  {
    id: 'nave2',
    at: [0.4, 7.2, -79],
    cam: [1.45, 0.2, 3.12],
    look: [-1.1, 1.05, -8.5],
    camTall: [1.15, 0.3, 3.55],
    lookTall: [-0.85, 0.95, -8.5],
  },
  // 8. Exit through the open apse toward the dark mirror bay of four light portals.
  {
    id: 'apse',
    at: [-1.8, 5.4, -93],
    cam: [1.25, 0.6, 2.95],
    look: [-3.2, -0.45, -15],
    camTall: [1.05, 0.68, 3.35],
    lookTall: [-2.8, -0.35, -15],
  },
  // 9. Bay entry: low over the dark mirror water at 2.95 m over-the-shoulder.
  {
    id: 'bay',
    at: [-13.5, 3.2, -109],
    cam: [-0.5, 0.62, 2.85],
    look: [5.2, 0.3, -14],
    camTall: [-0.3, 0.72, 3.15],
    lookTall: [4.8, 0.45, -14],
  },
  // 10..12. Doors (Stop 2 at loop2): intimate 2.95 m orbit past four pure-light portals around
  // the central basalt point [-1.5, 0, -133].
  {
    id: 'loop1',
    at: [11.0, 3.4, -126],
    cam: [-1.35, 0.65, 2.55],
    look: [3.4, 0.45, -13],
    camTall: [-1.15, 0.74, 2.95],
    lookTall: [4.2, 0.55, -13],
  },
  {
    id: 'loop2',
    at: [2.0, 3.5, -144],
    cam: [2.75, 0.68, 0.85],
    look: [-11.5, 0.45, -3.5],
    camTall: [3.05, 0.76, 0.85],
    lookTall: [-10.0, 0.55, -4.5],
  },
  {
    id: 'loop3',
    at: [-13.5, 3.4, -130],
    cam: [1.45, 0.68, 2.48],
    look: [-4.5, 0.4, -12],
    camTall: [1.25, 0.78, 2.88],
    lookTall: [-6.5, 0.5, -12],
  },
  // 13..15. The tide and the ad (0.34 to 0.44): stays at water level (no climb to cloud!),
  // passing right over the submerged basalt point [-1.5, 0..2.25, -133] as camera tightens to 2.4 m.
  {
    id: 'shore',
    at: [-4.2, 2.8, -135.5],
    cam: [1.5, 0.48, 1.9],
    look: [2.4, -0.35, -8.5],
    camTall: [1.3, 0.56, 2.2],
    lookTall: [2.0, -0.25, -8.5],
  },
  {
    id: 'roof',
    at: [-0.8, 2.65, -143],
    cam: [1.3, 0.42, 1.98],
    look: [0.8, -0.35, -7.5],
    camTall: [1.1, 0.5, 2.28],
    lookTall: [0.6, -0.25, -7.5],
  },
  {
    id: 'cloud',
    at: [1.2, 2.6, -149],
    cam: [1.32, 0.36, 1.96],
    look: [0.2, -0.25, -6.5],
    camTall: [1.12, 0.44, 2.26],
    lookTall: [0.1, -0.2, -6.5],
  },
  // 16. Stop 3 (It ran): at water level, profile view at 3.6 m with the Python line over the sea.
  {
    id: 'click',
    at: [1.2, 3.2, -154],
    cam: [-3.54, 0.44, 0.46],
    look: [1.1, 0.35, 1.2],
    camTall: [-3.85, 0.25, 0.35],
    lookTall: [0.95, 0.55, 0.6],
  },
  // 17..19. First vertical climb of the trip: when the line runs, he rockets straight up through
  // the cloud deck (y = 36..72) into full colour.
  {
    id: 'runs',
    at: [0.9, 24, -148],
    cam: [-3.35, -0.85, 1.3],
    look: [1.0, 2.2, 0.8],
    camTall: [-3.65, -0.95, 1.1],
    lookTall: [0.85, 2.0, 0.6],
  },
  {
    id: 'burst',
    at: [0.4, 68, -134],
    cam: [1.95, -2.55, 2.35],
    look: [-0.4, 4.2, -5],
    camTall: [1.65, -2.65, 2.7],
    lookTall: [-0.3, 3.8, -5],
  },
  {
    id: 'above',
    at: [0.8, 89, -142],
    cam: [-2.45, 0.5, 2.95],
    look: [1.1, 1.1, -10],
    camTall: [-2.1, 0.55, 3.4],
    lookTall: [0.8, 1.0, -10],
  },
  // 20..22. The climb (0.53 to 0.59, no stop): tight 3.5 m spiral behind his boots, FOV 56 deg.
  {
    id: 'gate1',
    at: [6.4, 105, -165],
    cam: [1.6, -1.2, 2.88],
    look: [-0.9, 2.6, -12],
    camTall: [1.3, -1.15, 3.3],
    lookTall: [-0.5, 2.4, -12],
  },
  {
    id: 'liftoff',
    at: [-6.6, 125, -188],
    cam: [-1.8, -1.0, 2.84],
    look: [1.3, 2.1, -10],
    camTall: [-1.45, -0.95, 3.28],
    lookTall: [0.8, 1.9, -10],
  },
  {
    id: 'gate3',
    at: [6.0, 148, -212],
    cam: [1.7, -1.28, 2.8],
    look: [-1.0, 2.9, -12],
    camTall: [1.35, -1.2, 3.24],
    lookTall: [-0.6, 2.6, -12],
  },
  // 23..24. Stop 4 (No net): vertical dive at 3.8 m into 100+ screens, crisp 2 s test exit.
  {
    id: 'pages',
    at: [1.8, 138, -228],
    cam: [-2.1, 1.4, 2.85],
    look: [1.1, -1.8, -9.5],
    camTall: [-1.7, 1.35, 3.35],
    lookTall: [0.6, -1.5, -9.5],
  },
  {
    id: 'test',
    at: [-3.2, 158, -238],
    cam: [1.9, -0.4, 3.25],
    look: [-0.7, 0.9, -10.5],
    camTall: [1.55, -0.35, 3.75],
    lookTall: [-0.4, 0.8, -10.5],
  },
  // 25..27. Stop 5 (Inside and out): camera breathes out to 4.6 m along a gentle banking S-curve.
  {
    id: 'rebuildIn',
    at: [-4.6, 173, -244],
    cam: [1.4, 0.7, 4.3],
    look: [0.35, 0.4, -15],
    camTall: [1.1, 0.75, 4.75],
    lookTall: [0.2, 0.4, -15],
  },
  {
    id: 'rebuild',
    at: [3.8, 192, -274],
    cam: [-2.8, 0.8, 3.55],
    look: [1.1, 0.3, -10],
    camTall: [-2.2, 0.85, 4.15],
    lookTall: [0.6, 0.3, -10],
  },
  {
    id: 'rebuildOut',
    at: [-3.4, 214, -306],
    cam: [1.6, -0.4, 4.25],
    look: [-0.5, 2.0, -14],
    camTall: [1.25, -0.35, 4.7],
    lookTall: [-0.3, 1.8, -14],
  },
  // 28..29. The corridor and the runaway (0.81 to 0.89, no stop): locked 3.1 m axial rail
  // (zero roll) through three iris gates, then surging after the runaway light trail.
  {
    id: 'rigor',
    at: [-1.0, 222, -319],
    cam: [0, 0.35, 3.08],
    look: [0, 0.2, -15],
    camTall: [0, 0.38, 3.55],
    lookTall: [0, 0.2, -15],
  },
  {
    id: 'scale',
    at: [1.8, 230, -332],
    cam: [1.6, -0.25, 2.85],
    look: [-1.1, 1.0, -13],
    camTall: [1.25, -0.2, 3.3],
    lookTall: [-0.7, 1.0, -13],
  },
  // 30..31. Stop 6 (In time): camera opens to 5.2 m at his shoulder facing the backlit ringed planet.
  {
    id: 'dawnIn',
    at: [1.5, 236, -340],
    cam: [2.3, 0.2, 4.4],
    look: [-2.8, 1.4, -15],
    camTall: [1.85, 0.2, 4.9],
    lookTall: [-2.0, 1.5, -15],
  },
  {
    id: 'dawn',
    at: [0, 246, -372],
    cam: [3.1, -0.35, 4.15],
    look: [-3.8, 1.85, -14.5],
    camTall: [2.6, -0.45, 4.75],
    lookTall: [-2.6, 1.75, -14.5],
  },
  // 32..34. Return to the water (0.95 to 0.99): NO 565 m pullback; stays at 3.0 m over his
  // shoulder diving back toward the starting stone while the full exposure reflects in the sea.
  // Knot id `photograph` stays for compatibility with image/sky.ts and stages/structures.ts until step 2/3.
  {
    id: 'photograph',
    at: [0, 145, -215],
    cam: [1.55, 1.3, 2.2],
    look: [0, -10, -18],
    camTall: [1.3, 1.35, 2.5],
    lookTall: [0, -9, -18],
  },
  {
    id: 'return',
    at: [0, 28, -48],
    cam: [1.5, 1.15, 2.3],
    look: [0, -4.5, -14],
    camTall: [1.25, 1.2, 2.6],
    lookTall: [0, -4.0, -14],
  },
  // Touching down onto the starting stone so frontal portrait framing settles before the visor clears.
  {
    id: 'descent',
    at: [0, 2.02, -0.55],
    cam: [0.34, 0.72, 2.52],
    look: [-0.44, 0.7, 0],
    camTall: [-0.04, 0.7, 2.02],
    lookTall: [-0.04, 0.62, 0],
    turn: 0.28,
  },
  // 35. Stop 7 (Next): exact frame-0 frontal framing on the starting stone at dawn.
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
