/**
 * Single source of truth for world geometry in Neon Lab R2 ("A Mare da Alvorada").
 * World units are metres; the calm shallow tidal mirror sits at y = 0.
 */

/** Center of the weathered volcanic coastal outcrop where the astronaut stands.
 * Positioned in the right-midground so the entire lower 28% of the viewport stays open dark water
 * beneath both bottom typography columns (zero rock behind copy). */
export const TERRACE_X = 2.65;
export const TERRACE_Z = -4.2;
/** Level natural basalt saddle height on top of the outcrop (metres above y = 0 waterline). */
export const TERRACE_Y = 0.28;
/** Approximate obstacle radius of the volcanic outcrop for GPU wave diffraction. */
export const TERRACE_OBSTACLE_R = 2.05;

/** Center of the monolithic board-formed concrete architectural portal standing in the tidal mirror. */
export const PORTAL_X = -1.65;
export const PORTAL_Z = -19.2;
/** Clear opening width between the two concrete piers (metres). */
export const PORTAL_CLEAR_W = 5.4;
/** Pier thickness (X) and depth (Z) in metres. */
export const PORTAL_PIER_W = 1.18;
export const PORTAL_PIER_D = 1.85;
/** Clear soffit height under the monolithic lintel above y = 0 (metres). */
export const PORTAL_CLEAR_H = 6.0;
/** Lintel beam depth (height) above the opening. */
export const PORTAL_LINTEL_H = 1.08;
/** Slight yaw angling the portal gently toward the opening camera and coastal outcrop. */
export const PORTAL_YAW = 0.16;

const HALF_SPAN = PORTAL_CLEAR_W * 0.5 + PORTAL_PIER_W * 0.5;
const COS_Y = Math.cos(PORTAL_YAW);
const SIN_Y = Math.sin(PORTAL_YAW);

/** Exact world XZ coordinates of the two submerged concrete portal piers (for GPU wave diffraction). */
export const PORTAL_PIERS: readonly [readonly [number, number], readonly [number, number]] = [
  [PORTAL_X - HALF_SPAN * COS_Y, PORTAL_Z + HALF_SPAN * SIN_Y],
  [PORTAL_X + HALF_SPAN * COS_Y, PORTAL_Z - HALF_SPAN * SIN_Y],
];

/** Center of the luminous architectural aperture (used for sky scatter & lighting). */
export const PORTAL_LIGHT_Y = 3.2;

/** World XZ square covered by the real-time GPU 2D shallow-water wave simulation. */
export const WATER_SIM_CENTER_X = 0.0;
export const WATER_SIM_CENTER_Z = -9.0;
export const WATER_SIM_SIZE = 32.0;

/** Start Z and center X of the church structural threshold beyond the portal (Stop 01, no bell tower). */
export const CHURCH_Z1 = -45.0;
export const CHURCH_X = -2.8;
