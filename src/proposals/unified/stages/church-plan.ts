/**
 * The church's plan, shared by its skeleton (stages/structures.ts) and its building site and
 * finish (stages/church-build.ts): levels, axes and the roof's slope, as in the memorial.
 *
 * Owner: Opus.
 */
/** The rock of the plateau, where the footings bear: the skeleton stands before the backfill. */
export const ROCK = 0.2;
/** Floor level (0.00 on the drawing): the top of the ground beams, 70 cm over the rock. */
export const GROUND = 0.9;
/** Pad footings: a 25 cm base (h0) and a 25 cm chamfer (h1), as on his setting-out plan. */
export const H0 = 0.25;
export const H1 = 0.25;
/** The knee of every portal frame, +10.00. */
export const KNEE = GROUND + 10;
/** Roof pitch, 30 %: the ridge at +12.10. */
export const PITCH = 0.3;
export const HALF = 7;
export const RIDGE = KNEE + HALF * PITCH;
/** Ring beam at +5.30, above the door: its lintel clears the camera by more than a metre. */
export const RING = GROUND + 5.3;
/** Chancel beams and slab, top at +7.00. */
export const CHANCEL = GROUND + 7;
/** Shifted forward (+68 m) so the church sits directly after the opening circle, before the bay. */
export const Z_SHIFT = 68;
/** Axes 1 to 6: the portal frames, 6 m apart (axis 1 is the facade, axis 6 the chancel arch). */
export const FRAMES = [-120, -126, -132, -138, -144, -150].map((z) => z + Z_SHIFT);
export const Z1 = FRAMES[0] ?? -52;
export const Z6 = FRAMES[FRAMES.length - 1] ?? -82;
/** Axis 7: the back of the chancel. */
export const Z7 = Z6 - 6;
/** Axes A to F across: the portal columns, the door columns, the chancel columns. */
export const AXES_X = { A: -HALF, B: -4, C: -2.4, D: 2.4, E: 4, F: HALF } as const;

/** The underside of the rafter's axis at a given x. */
export const rafterY = (x: number): number => KNEE + (HALF - Math.abs(x)) * PITCH;
