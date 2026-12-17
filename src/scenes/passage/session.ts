/**
 * One tesseract renderer for two scenes. The Horizon builds it in the dark between C and D and
 * draws D and E with it; at the seam the engine gives the page's one WebGL context to The fall
 * (src/engine/renderers.ts), and the renderer goes with it: the scene that frees parks it, the
 * one that builds takes it, canvas and all (src/scenes/gl-slot.ts, `exchange`). Nothing is
 * rebuilt, so both sides draw the same pose, projection, gain and lattice, and the last frame
 * stays on screen until the first one drawn after it. Coming back up, it goes the other way.
 *
 * The engine frees and builds in one call. A parked renderer nobody takes by the end of it (a
 * jump far away) is let go the usual way, its last frame left as a still.
 */
import { exchange, type GlSlot } from '../gl-slot';
import type { World } from '../the-fall/world';

interface Parked {
  world: World;
  slot: GlSlot;
  /** Free it the usual way: last frame into the still, context lost. */
  release(): void;
}

let parked: Parked | null = null;

export function park(p: Parked): void {
  parked?.release();
  parked = p;
  queueMicrotask(() => {
    if (parked !== p) return;
    parked = null;
    p.release();
  });
}

/** Take the parked renderer into this slot, if there is one. */
export function adopt(into: GlSlot): World | null {
  const p = parked;
  if (!p) return null;
  parked = null;
  exchange(p.slot, into);
  return p.world;
}

/** The world module (three.js), fetched once for both scenes. */
let module: Promise<typeof import('../the-fall/world')> | null = null;
export const worldModule = (): Promise<typeof import('../the-fall/world')> =>
  (module ??= import('../the-fall/world'));
