/**
 * Single source of truth for world geometry in the Neon Lab first-screen proposal.
 * World units are metres; the calm tidal mirror sits at y = 0.
 */

/** Center of the flat basalt terrace where the astronaut stands. */
export const TERRACE_X = 2.05;
export const TERRACE_Z = -1.65;
/** Flat bearing plane height of the central basalt slab (metres above y = 0 waterline). */
export const TERRACE_Y = 0.24;
/** Outer radius of the terrace footprint (used by the GPU shallow-water obstacle mask). */
export const TERRACE_OBSTACLE_R = 1.95;

/** Center of the 3D monolithic architectural ring (seated deep beneath y = 0). */
export const RING_X = -1.95;
export const RING_Y = 2.75;
export const RING_Z = -14.8;
/** Radius of the architectural ring. */
export const RING_RADIUS = 4.25;
/** Slight yaw turning the ring gently toward the opening camera and the basalt terrace. */
export const RING_YAW = 0.18;

/** Horizontal half-span where the ring's lower arch intersects the y = 0 waterline. */
const RING_WATERLINE_HALF = Math.sqrt(Math.max(0, RING_RADIUS * RING_RADIUS - RING_Y * RING_Y));
const COS_YAW = Math.cos(RING_YAW);
const SIN_YAW = Math.sin(RING_YAW);

/** Exact world XZ coordinates of the two submerged pier contact zones where the ring meets y = 0. */
export const RING_PIERS: readonly [readonly [number, number], readonly [number, number]] = [
  [RING_X - RING_WATERLINE_HALF * COS_YAW, RING_Z + RING_WATERLINE_HALF * SIN_YAW],
  [RING_X + RING_WATERLINE_HALF * COS_YAW, RING_Z - RING_WATERLINE_HALF * SIN_YAW],
];

/** World XZ square covered by the real-time GPU 2D shallow-water wave simulation. */
export const WATER_SIM_CENTER_X = -0.2;
export const WATER_SIM_CENTER_Z = -8.2;
export const WATER_SIM_SIZE = 28.0;

/** Start Z of the church structural threshold beyond the ring (Stop 01 handoff). */
export const CHURCH_Z1 = -40.0;
export const CHURCH_X = -3.4;
