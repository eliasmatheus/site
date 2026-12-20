/**
 * The route: where the astronaut is at each knot of the trip, and where the camera sits and looks
 * (relative to him). Camera stays intimate (2.4 to 5.2 m) for the entire trip. One coordinate
 * system: standing turn on the basalt stone facing the cliffs and submerged circle, straight into
 * the concrete church nave (helmet clear above the pack, turning to frame both him and his shadow),
 * out through the apse into four progressively slower turns around the basalt point in the dark
 * mirror bay, drifting at water level through the rising tide and the click, then punching
 * vertically above the clouds for the first time through 2020 take-off, 100 screens with a return
 * curve to a compiled board, five years in flight, the locked rigor rail and accelerating AI scale,
 * the backlit ringed planet at dawn, and a shoulder-mounted descent back to the starting stone.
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
  // 0. Portrait: standing on the starting basalt stone, facing straight toward the camera
  // (heading is ~-148 deg; -Math.PI - 0.40 aligns his face directly toward cam [+0.32, 0.56, 2.38]).
  {
    id: 'portrait',
    at: [0, 1.95, 0],
    cam: [0.32, 0.56, 2.38],
    look: [-0.46, 0.5, 0],
    camTall: [-0.04, 0.56, 1.9],
    lookTall: [-0.04, 0.46, 0],
    turn: -Math.PI - 0.4,
  },
  // 1. Visor seals while he stays standing on the stone facing the camera; camera begins a
  // smooth rightward orbit around his shoulder before flight begins.
  {
    id: 'helmet',
    at: [-0.1, 1.95, -0.16],
    cam: [0.95, 0.56, 2.24],
    look: [-0.95, 0.48, -1.2],
    camTall: [0.52, 0.56, 1.96],
    lookTall: [-0.45, 0.46, -1.2],
    turn: -Math.PI - 0.36,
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
    camTall: [1.65, 0.62, 2.95],
    lookTall: [-3.6, 0.42, -6.4],
    turn: 0,
  },
  // 4. Crossing: pierce dead-center through the epic submerged coral circle ([-9.0, 3.3, -14.3],
  // r=4, rotation.y = 0.56) at 2.68 m over-the-shoulder so diffuse light fills the frame.
  {
    id: 'lift',
    at: [-9.0, 3.3, -14.3],
    cam: [1.55, 0.42, 2.15],
    look: [-3.2, 0.15, -6.2],
    camTall: [1.6, 0.58, 2.85],
    lookTall: [-3.1, 0.48, -6.2],
    turn: 0,
  },
  // 5. Church entry (civil engineering first): passes dead-center through the facade doorway
  // opening at z = -52 (jambs at x = +/-2.2, lintel bottom at y = 5.75) with >= 1.1 m vertical
  // clearance below the lintel and >= 2.0 m clearance above the church floor.
  {
    id: 'door',
    at: [0, 3.65, -45],
    cam: [1.25, 0.72, 3.1],
    look: [0, 0.85, -14],
    camTall: [0.95, 0.8, 3.45],
    lookTall: [0, 0.85, -14],
  },
  // 6. Stop 1 (What stands): centered cleanly inside the church nave (|x| < 4.4 gallery beams,
  // y = 4.45 well below y = 12 tie beams), 3/4 side-rear angle at 3.4 m with zero roll.
  {
    id: 'nave',
    at: [0, 4.45, -64],
    cam: [-2.1, 0.72, 2.65],
    look: [0.35, 1.05, -10],
    camTall: [-1.15, 0.82, 3.25],
    lookTall: [0.65, 0.95, -10],
  },
  // 7. Second pass down the nave: smooth forward flight well clear of every beam and column.
  {
    id: 'nave2',
    at: [-0.85, 4.75, -76.5],
    cam: [2.25, 0.72, 2.45],
    look: [-1.4, 0.9, -9.5],
    camTall: [1.45, 0.78, 2.95],
    lookTall: [-1.2, 0.9, -9.5],
  },
  // 8. Exit cleanly through the center of the apse arch bay between column i=4 (x=0, z=-90.05)
  // and column i=5 (x=-2.68, z=-89.44) toward the dark mirror bay of four light portals.
  {
    id: 'apse',
    at: [-1.35, 4.75, -91.5],
    cam: [1.15, 0.78, 3.1],
    look: [-1.8, -0.25, -15],
    camTall: [0.95, 0.85, 3.55],
    lookTall: [-1.6, -0.2, -15],
  },
  // 9..12. Doors (Stop 2 at loop2): four turns gliding cleanly above the dark mirror sea
  // (y = 4.1..4.2 m so boots always stay >= 3.0 m above water, zero water contact).
  {
    id: 'bay',
    at: [4.5, 4.2, -116],
    cam: [-1.1, 0.78, 3.15],
    look: [-4.0, -0.2, -15],
    camTall: [-0.85, 0.9, 3.75],
    lookTall: [-3.5, -0.15, -15],
  },
  {
    id: 'loop1',
    at: [6.5, 4.1, -132],
    cam: [-1.6, 0.82, 2.9],
    look: [0.8, 0.2, -13],
    camTall: [-1.3, 0.95, 3.65],
    lookTall: [0.5, 0.28, -13],
  },
  // Stop 2 (Doors): western arc facing Portal 2 (orange triangle) & Portal 3 (twin bars).
  {
    id: 'loop2',
    at: [1.0, 4.2, -144],
    cam: [3.1, 0.88, 1.15],
    look: [-11.5, 0.2, -3.5],
    camTall: [3.6, 1.0, 1.5],
    lookTall: [-8.6, 0.28, -6.2],
  },
  {
    id: 'loop3',
    at: [-11.5, 4.2, -134],
    cam: [1.75, 0.85, 2.85],
    look: [-3.2, 0.2, -12],
    camTall: [1.5, 0.98, 3.55],
    lookTall: [-4.2, 0.28, -12],
  },
  // 13..15. Bottom of the bay toward It ran: flight stays cleanly elevated at y = 4.6..4.8 m so
  // boots always clear even the 2.40 m raised tide by > 1.1 m (zero water contact anywhere).
  {
    id: 'shore',
    at: [-4.2, 4.6, -138],
    cam: [1.15, 0.65, 2.35],
    look: [0.45, -0.1, -8.5],
    camTall: [0.85, 0.78, 2.85],
    lookTall: [0.2, -0.1, -8.5],
  },
  {
    id: 'roof',
    at: [-2.2, 4.7, -144],
    cam: [0.95, 0.62, 2.35],
    look: [0.2, -0.08, -7.8],
    camTall: [0.65, 0.72, 2.85],
    lookTall: [0.1, -0.08, -7.8],
  },
  {
    id: 'cloud',
    at: [0.2, 4.8, -150],
    cam: [0.85, 0.55, 2.35],
    look: [0.1, -0.05, -7.2],
    camTall: [0.55, 0.65, 2.85],
    lookTall: [0.05, -0.05, -7.2],
  },
  // 16. Stop 3 (It ran): elevated cleanly over the sea (y = 4.8 m), profile view at 3.6 m.
  {
    id: 'click',
    at: [1.2, 4.8, -156],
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
  // 20..22. The climb (0.53 to 0.59, no stop): tight 3.5 m spiral behind his boots; mobile pulls
  // back to 4.15 m centered on each upcoming ring so full double-contour arches stay inside 390x844.
  {
    id: 'gate1',
    at: [6.4, 105, -165],
    cam: [1.6, -1.2, 2.88],
    look: [-0.9, 2.6, -12],
    camTall: [0.85, -1.25, 3.85],
    lookTall: [-0.35, 2.4, -12],
  },
  {
    id: 'liftoff',
    at: [-6.6, 125, -188],
    cam: [-1.8, -1.0, 2.84],
    look: [1.3, 2.1, -10],
    camTall: [-0.9, -1.1, 3.92],
    lookTall: [0.45, 1.95, -10],
  },
  {
    id: 'gate3',
    at: [6.0, 148, -212],
    cam: [1.7, -1.28, 2.8],
    look: [-1.0, 2.9, -12],
    camTall: [0.85, -1.25, 3.85],
    lookTall: [-0.4, 2.6, -12],
  },
  // 23..24. Stop 4 (No net): vertical dive at 3.8 m into 100+ screens, then banking back around
  // a compiled hero board to tighten its border before snapping out through the 2 s Laravel test.
  {
    id: 'pages',
    at: [1.8, 136, -228],
    cam: [-2.1, 1.4, 2.85],
    look: [0.9, -1.6, -9.5],
    camTall: [-1.7, 1.35, 3.35],
    lookTall: [0.5, -1.35, -9.5],
  },
  {
    id: 'test',
    at: [-3.8, 155, -236],
    cam: [1.95, -0.35, 3.22],
    look: [-0.6, 0.85, -10.5],
    camTall: [1.55, -0.3, 3.72],
    lookTall: [-0.35, 0.75, -10.5],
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
    camTall: [-1.45, 0.75, 4.25],
    lookTall: [0.1, 0.35, -10],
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
  // (zero roll) through three iris gates, then chasing the runaway light trail in camera.ts.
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
  // 30..31. Stop 6 (In time): camera sits at 4.3 m desktop / 4.57 m mobile (strictly <= 5.2 m),
  // slightly behind his left shoulder so Elias has strong foreground presence on the right-center,
  // his conducting hand opens into clear dark space separated from both his backpack and the
  // upper-left sun, and his head stays well inside the narrow mobile frame.
  {
    id: 'dawnIn',
    at: [1.5, 236, -340],
    cam: [-0.35, 0.15, 4.15],
    look: [-2.1, 1.35, -15],
    camTall: [0.15, 0.1, 4.45],
    lookTall: [-1.8, 1.35, -15],
  },
  {
    id: 'dawn',
    at: [0, 246, -372],
    cam: [-0.55, -0.28, 4.25],
    look: [-2.5, 1.55, -14.5],
    camTall: [0.25, -0.35, 4.55],
    lookTall: [-2.1, 1.45, -14.5],
  },
  // 32..34. Return to the water (0.95 to 0.982): crest forward past `dawn` so Elias stays upright
  // while conducting, then sweep west of the church island ([0, -70], r = 30 m) at 3.0 m over his
  // shoulder with a compact look lever so the reflected trail stays unobstructed and Elias never
  // exits the frame on the bank down to `descent`.
  {
    id: 'photograph',
    at: [-18, 232, -378],
    cam: [1.85, 1.1, 2.1],
    look: [-4, -8, -12],
    camTall: [1.65, 1.2, 2.35],
    lookTall: [-3.5, -7, -12],
  },
  {
    id: 'return',
    at: [-36, 26, -48],
    cam: [1.95, 1.25, -1.95],
    look: [-3.2, -5.8, 9.5],
    camTall: [1.75, 1.35, -2.3],
    lookTall: [-2.8, -5.2, 9.5],
  },
  // Touching down onto the starting stone so frontal portrait framing settles before the visor clears.
  {
    id: 'descent',
    at: [0, 2.02, -0.55],
    cam: [0.34, 0.72, 2.52],
    look: [-0.44, 0.7, 0],
    camTall: [-0.04, 0.7, 2.02],
    lookTall: [-0.04, 0.62, 0],
    turn: 0.04,
  },
  // 35. Stop 7 (Next): exact frame-0 frontal framing on the starting stone at dawn.
  {
    id: 'home',
    at: [0, 1.95, 0],
    cam: [0.32, 0.56, 2.38],
    look: [-0.46, 0.5, 0],
    camTall: [-0.04, 0.56, 1.9],
    lookTall: [-0.04, 0.46, 0],
    turn: 0.04,
  },
];
