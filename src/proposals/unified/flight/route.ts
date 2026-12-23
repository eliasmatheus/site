/**
 * The route: where the astronaut is at each knot of the trip, and where the camera sits and looks
 * (relative to him). Camera stays intimate (2.4 to 5.2 m) for the entire trip. One coordinate
 * system: standing turn on the basalt stone facing the cliffs and submerged circle, straight into
 * the concrete church nave (helmet clear above the pack, turning to frame both him and his shadow),
 * out through the apse into four progressively slower turns around the basalt point in the dark
 * mirror bay, drifting at water level through the rising tide and the click, then punching
 * vertically above the clouds for the first time through 2020 take-off, 100 screens with a return
 * curve to a compiled board, down through the clouds to the footbridge rebuilt under its people,
 * up again on the thread that rises from its lit crown, the black hole at In time, and a shoulder-mounted descent back to the starting stone.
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
  /** A point he faces while upright (world), instead of the way the route goes. */
  face?: Vec3;
}

/** The black hole's disk (stages/blackhole.ts, CENTER): the conductor hangs facing it. */
const BLACK_HOLE_AT: Vec3 = [78, 263, -1040];

/** Shared basalt reference inside the bay orbit (kept exported for compatibility). */
export const BASALT_POINT: readonly [number, number, number] = [-1.5, 0, -133];
/** Crest height of the basalt point (metres above sea y = 0). */
export const BASALT_POINT_CREST = 2.25;
/** Water level stays flat at y = 0 through the bay and Ad Portal (no rising tide over boots). */
export const TIDE_COVER_Y = 0;
/** World position of the 3D Ad Portal monolith rising out of the mirror sea (stages/post.ts). */
export const AD_PORTAL_AT: readonly [number, number, number] = [0.6, 0, -152.5];
/** Slight yaw (rad) turning the Ad Portal toward Elias hovering at `cloud`. */
export const AD_PORTAL_YAW = 0.08;
/** Center of the closing violet door on the dawn horizon (base at y = 0, facing portrait stone). */
export const VIOLET_DOOR_AT: readonly [number, number, number] = [-18, 0, -34];

/**
 * The footbridge of the first job (stages/rebuild.ts): one deck from shore to shore along -z, its
 * axis at x = 0 except where it bends on the far approach, one arch in the plane x = 0 over the
 * main span. The route keeps him west of it (x < -8) until he rises over the crown.
 */
export const BRIDGE = {
  /** Deck: top of the walking surface (m above the sea), width, near and far ends (z). */
  deckY: 7.2,
  width: 6,
  zNear: -312,
  zFar: -566,
  /** The arch: its springings (z) on the deck's piers, and its rise above the deck. */
  archNear: -362,
  archFar: -478,
  rise: 34,
} as const;

/** The deck's axis (x) at `z`: straight under the arch, a gentle bend on the far approach. */
export function bridgeX(z: number): number {
  const u = Math.max(0, BRIDGE.archFar - 6 - z) / 80;
  return -14 * u * u;
}

/** Height of the arch's axis over the sea at `z` (a parabola), or null outside its span. */
export function archY(z: number): number | null {
  const mid = (BRIDGE.archNear + BRIDGE.archFar) / 2;
  const half = (BRIDGE.archNear - BRIDGE.archFar) / 2;
  const u = (z - mid) / half;
  if (Math.abs(u) > 1) return null;
  return BRIDGE.deckY + BRIDGE.rise * (1 - u * u);
}

export const KNOTS: readonly Knot[] = [
  // 0. The meeting on the stone (about 3% of the trip; the opening's own camera before it,
  // flight/camera.ts OPENING): low and level, a little in front of him to his right, he stands in
  // three quarters on the right of the frame, the circle open behind him on the left.
  {
    id: 'portrait',
    at: [0, 1.95, 0],
    cam: [1.39, 0.2, 3.96],
    look: [-4.57, 0.2, -4.07],
    camTall: [1.75, 0.1, 6.7],
    lookTall: [-2.3, 1.4, -6],
    turn: -4.06,
  },
  // 1. Visor seals while he stays standing on the stone facing the camera; camera begins a
  // smooth rightward orbit around his shoulder before flight begins.
  {
    id: 'helmet',
    at: [-0.1, 1.95, -0.16],
    cam: [0.95, 0.56, 2.24],
    look: [-0.95, 0.48, -1.2],
    camTall: [0.48, 0.64, 2.55],
    lookTall: [-0.42, 0.46, -1.2],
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
  // Opus (22/12): the camera further back on the way in, so he no longer brushes it as the
  // drawing comes up; still low enough to clear the lintel (+5.50) by more than a metre.
  {
    id: 'door',
    at: [0, 3.65, -45],
    cam: [1.3, 0.8, 5.4],
    look: [0, 0.85, -14],
    camTall: [1.0, 0.85, 5.6],
    lookTall: [0, 0.85, -14],
  },
  // 6. Stop 1 (What stands): centered cleanly inside the church nave (|x| < 4.4 gallery beams,
  // y = 4.45 well below y = 12 tie beams), 3/4 side-rear angle at 3.4 m with zero roll.
  // Opus (22/12): the first stop just inside, the whole site of the nave ahead of him.
  {
    id: 'nave',
    at: [0, 3.85, -58.5],
    cam: [-0.9, 1.15, 4.4],
    look: [0.3, -0.4, -12],
    camTall: [-0.6, 1.2, 4.7],
    lookTall: [0.5, -0.4, -12],
  },
  // 7. Second pass down the nave: smooth forward flight well clear of every beam and column.
  // Opus (22/12): the finished church, framed whole from behind and above him down the aisle (the
  // pews, the cedar ceiling, the chancel open to the sea), clear of everything.
  {
    id: 'nave2',
    at: [0, 4.6, -67],
    cam: [0.7, 1.7, 5.8],
    look: [-0.2, -1.1, -15],
    camTall: [0.45, 1.8, 6.6],
    lookTall: [-0.1, -1.4, -15],
  },
  // 8. Exit cleanly through the center of the apse arch bay between column i=4 (x=0, z=-90.05)
  // and column i=5 (x=-2.68, z=-89.44) toward the dark mirror bay of four light portals.
  {
    id: 'apse',
    at: [-1.35, 4.75, -91.5],
    // Straight behind him, on his own line through the arch bay: off it, the camera passed through
    // the column at x = 0 (a grey frame at s 0.20).
    cam: [0.05, 0.78, 3.1],
    look: [-1.8, -0.25, -15],
    camTall: [0.05, 0.85, 3.55],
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
    lookTall: [-1.4, -0.15, -15],
  },
  {
    id: 'loop1',
    at: [6.5, 4.1, -132],
    cam: [-1.6, 0.82, 2.9],
    look: [0.8, 0.2, -13],
    camTall: [-1.3, 0.95, 3.65],
    lookTall: [1.5, 0.28, -13],
  },
  // Stop 2 (Doors): western arc facing Portal 2 (orange triangle) & Portal 3 (twin bars).
  {
    id: 'loop2',
    at: [1.0, 4.2, -144],
    cam: [3.1, 0.88, 1.15],
    look: [-11.5, 0.2, -3.5],
    camTall: [3.6, 1.0, 1.5],
    lookTall: [-9.8, 0.28, -4.4],
  },
  {
    id: 'loop3',
    at: [-11.5, 4.2, -134],
    // The fourth turn is a hairpin: following behind would whip the camera half way round, and
    // level with him it saw him from the side over the water. From above, it reads as a banked
    // turn, his head up, the bay and where he goes in frame.
    cam: [2.0, 2.3, 3.2],
    look: [-4.6, -4.2, -12],
    camTall: [1.7, 2.5, 3.9],
    lookTall: [-5.2, -4.2, -12],
  },
  // 13..15. The Ad Portal place (0.352 to 0.458): descending from the bay to hover upright in
  // midair (feet ~0.55..0.85 m above the y = 0 mirror sea, clear visible gap, full reflection
  // underneath, zero water contact) facing the wide 3D obsidian/daylight doorway at AD_PORTAL_AT
  // ([0.6, 0, -152.5]). The slight upward float from roof -> cloud keeps him naturally hanging
  // upright in the air before launching straight through the center of the 7.4 m opening.
  {
    id: 'shore',
    at: [-4.0, 3.55, -137.5],
    cam: [0.9, 1.9, 3.3],
    look: [0.4, -3.6, -14.5],
    camTall: [0.7, 2.1, 3.8],
    lookTall: [0.6, -3.4, -14.5],
  },
  {
    id: 'roof',
    // Feet well clear of the water, hanging in the air (Opus, integration; was y 1.56).
    at: [-1.45, 3.0, -143.2],
    // Wide on arrival (Opus, integration): the whole portal inside the dark bay, its pillars, the
    // storm and the light of the doorway on the water, before the frame closes in at `cloud`.
    // A little above him, looking down enough to see the water under his boots and his
    // reflection in it (Opus, integration).
    cam: [-2.6, 2.4, 15.5],
    look: [1.9, 1.7, -9.5],
    camTall: [-1.2, 2.6, 17.5],
    lookTall: [1.6, 3.6, -9.5],
  },
  {
    id: 'cloud',
    at: [-1.35, 3.1, -143.5],
    cam: [-1.6, 1.0, 8.5],
    look: [1.85, 2.8, -9.2],
    camTall: [-0.7, 1.3, 9.5],
    lookTall: [1.4, 3.8, -9.2],
  },
  // 16. Stop 3 (It ran): cleanly past the Ad Portal (bay vanished), elevated over calm water.
  {
    id: 'click',
    at: [0.6, 4.4, -162.5],
    cam: [-3.54, 0.44, 0.46],
    look: [1.1, 0.35, 1.2],
    camTall: [-3.85, 0.25, 0.35],
    lookTall: [0.95, 0.55, 0.6],
  },
  // 17..19. Climb Moment 1 (between bright sunlit clouds, astra/03-it-ran-depois.png): steep
  // vertical surge out of It ran into daylight sky and rising cloud walls.
  {
    id: 'runs',
    at: [0.7, 25, -158],
    cam: [-2.95, -1.25, 1.85],
    look: [1.0, 3.2, -1.5],
    camTall: [-3.25, -1.3, 1.75],
    lookTall: [0.85, 2.9, -1.5],
  },
  {
    id: 'burst',
    at: [0.4, 68, -146],
    cam: [1.85, -2.65, 2.35],
    look: [-0.4, 4.8, -5.5],
    camTall: [1.55, -2.75, 2.75],
    lookTall: [-0.3, 4.4, -5.5],
  },
  {
    id: 'above',
    at: [0.6, 94, -152],
    // Further back above the deck so the two arcs and the eclipse fit whole (Opus, integration).
    cam: [-1.7, 0.4, 3.0],
    look: [0.6, 0.1, -11],
    camTall: [-1.6, 0.5, 4.2],
    lookTall: [0.5, 0.3, -11],
  },
  // 20..22. Climb Moment 2 (above the clouds, between the two golden/cyan open arcs,
  // neon/04-decolagem-anel-de-diamante.png): clean symmetric framing on desktop and 390x844 mobile.
  {
    id: 'gate1',
    at: [4.8, 108, -170],
    cam: [1.2, 0.4, 3.1],
    look: [-0.5, 0.1, -12],
    camTall: [0.75, 0.5, 4.4],
    lookTall: [-0.3, 0.3, -12],
  },
  {
    id: 'liftoff',
    at: [-4.8, 126, -190],
    cam: [-1.3, 0.4, 3.1],
    look: [0.7, 0.1, -10.5],
    camTall: [-0.75, 0.5, 4.4],
    lookTall: [0.35, 0.3, -10.5],
  },
  {
    id: 'gate3',
    at: [4.5, 148, -212],
    cam: [1.45, -1.2, 2.9],
    look: [-0.8, 2.8, -12],
    camTall: [0.75, -1.2, 3.85],
    lookTall: [-0.35, 2.5, -12],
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
  // 25..28. The first job (1 March 2021): he goes down through the clouds on purpose, to a footbridge
  // being rebuilt while people walk on it (stages/rebuild.ts, BRIDGE). He comes out of the deck
  // over its near shore, levels over the water to the west of the deck (x < -9, never over it),
  // and holds beside it for Inside and out, the arch ahead and to his right.
  {
    id: 'descend',
    at: [-40, 78, -270],
    // To his left, above and a little behind: he dives across the frame towards the bridge, the
    // cumulus passing at the edges, the sun on the horizon beyond.
    cam: [-5.5, 3, 3.2],
    look: [14, -13, -20],
    camTall: [-4.5, 3.2, 5],
    lookTall: [10, -13, -20],
  },
  {
    id: 'rebuildIn',
    at: [-17, 11.5, -322],
    // Behind him, lower and to his right: him high on the left, the deck running away on the right.
    cam: [-5.5, 0.2, 3],
    look: [12, 1, -12],
    camTall: [0.5, 0.6, 7.2],
    lookTall: [3.2, -0.8, -24],
  },
  {
    id: 'rebuild',
    at: [-14.5, 12.5, -336],
    // Behind him and to his right, between him and the deck: him on the left, the deck, its people
    // and the arch running away on the right.
    cam: [3.2, 0.5, 6.5],
    look: [2, -4.2, -36],
    camTall: [1.8, 0.4, 9],
    lookTall: [4.5, -1.6, -36],
  },
  {
    id: 'rebuildOut',
    at: [-10, 29, -404],
    cam: [-3.4, -1.6, 5.4],
    look: [5.5, 5.5, -12],
    camTall: [-2.8, -1.4, 6.6],
    lookTall: [4.2, 6.2, -12],
  },
  // 29..30. The second take-off (no stop): from the lit node on the crown a thread rises and
  // becomes a beam, a cloth under him and a tunnel above him (stages/scale.ts), up to In time.
  {
    id: 'thread',
    at: [-2, 52, -432],
    // From his left, close: him large, prone on the weave, the lit crown and the deck below.
    cam: [-5.5, 4.5, 3.4],
    look: [6, -15, -9],
    camTall: [-4.4, 4.8, 5],
    lookTall: [4.5, -15, -9],
  },
  {
    id: 'scale',
    // Low over the far half of the span: the bridge stays in frame while the weave lifts him;
    // the tunnel closes ahead of him, and past it there is only In time.
    at: [-4, 70, -472],
    cam: [-6, 5.5, 3.5],
    look: [5, -17, -10],
    camTall: [-4.8, 5.8, 5.2],
    lookTall: [4, -17, -10],
  },
  // The mouth of the tunnel: it runs on ahead of him, gently up, then In time lifts him.
  {
    id: 'tunnel',
    at: [-7, 90, -522],
    cam: [-5.5, 1.6, 3.6],
    look: [3, -2.5, -12],
    camTall: [-4.4, 1.8, 5],
    lookTall: [2.5, -2.5, -12],
  },
  // His right hand opens into the dark centre of the accretion disk.
  {
    id: 'dawnIn',
    at: [1.5, 236, -520],
    cam: [0.42, 0.15, 4.15],
    look: [1.7, 1.35, -15],
    camTall: [0.4, 0.1, 4.45],
    lookTall: [1.6, 1.35, -15],
  },
  {
    id: 'dawn',
    at: [0, 246, -552],
    // He hangs facing the black hole, its lights keeping time on their own (Elias: no wave).
    face: BLACK_HOLE_AT,
    cam: [0.71, -0.03, 3.64],
    look: [2.68, -0.49, -14.5],
    camTall: [-0.09, -0.19, 3.65],
    lookTall: [2.05, 0.62, -14.5],
  },
  // 32..34. Return to the water (0.95 to 0.982): crest forward past `dawn` so Elias stays upright
  // while conducting, then sweep west of the church island ([0, -70], r = 30 m) at 3.0 m over his
  // shoulder with a compact look lever so the reflected trail stays unobstructed and Elias never
  // exits the frame on the bank down to `descent`.
  {
    id: 'photograph',
    at: [-18, 232, -558],
    cam: [1.85, 1.1, 2.1],
    look: [-6.0, -8, -12],
    camTall: [1.65, 1.2, 2.35],
    lookTall: [-11.5, -7.5, -12],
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
    camTall: [0.08, 0.88, 3.05],
    lookTall: [-0.18, 0.6, 0],
    turn: 0.04,
  },
  // 35. Stop 7 (Next): exact frame-0 frontal framing on the starting stone at dawn.
  {
    id: 'home',
    at: [0, 1.95, 0],
    cam: [0.32, 0.56, 2.38],
    look: [-0.46, 0.5, 0],
    camTall: [0.1, 0.8, 3.4],
    lookTall: [-0.2, 0.5, 0],
    turn: 0.04,
  },
];
