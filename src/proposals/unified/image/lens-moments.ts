/**
 * Where the picture bends through the lens pass (core/lens.ts): moments on the trip, by knot. Each one eases in before
 * `from` and out after `to` over `ease` knots. Stages can also ask for a lens each frame through
 * `f.lens.add(...)` (core/stage.ts).
 *
 * Owner: Astra. The bends of the trip are Astra's bevel in the grade
 * (image/lens.ts). A moment here goes through the pass instead, with its own centre and reach.
 */
export interface LensMoment {
  from: readonly [knot: string, offset: number];
  to: readonly [knot: string, offset: number];
  /** Barrel (positive) or pinch (negative), about -1 to 1. */
  amount: number;
  /** Colour split, 0 to 1. */
  chroma?: number;
  /** 'body': centred on him; [x, y]: a point on screen (0 to 1 from the bottom left). */
  center?: 'body' | readonly [number, number];
  /** Reach in screen heights from the centre (1: the whole picture). */
  radius?: number;
  /** Knots to ease in and out. Default 0.25. */
  ease?: number;
}

export const LENS_MOMENTS: readonly LensMoment[] = [
  // Pull the facade inward as it gives way. The next stop is sharp again.
  {
    from: ['test', 0.19],
    to: ['test', 0.24],
    amount: -0.33,
    chroma: 0.07,
    center: 'body',
    radius: 0.65,
    ease: 0.18,
  },
];
