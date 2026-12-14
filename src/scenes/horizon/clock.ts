/**
 * The Horizon shader's three clocks, advanced once a frame by the controller. Pure, no DOM.
 *
 * - `clock` runs the tunnel (its wall, ribs and sparks), the calm's last streaks and the arcs of
 *   lensed stars round the black hole.
 * - `disk` turns the disk and makes the stars twinkle.
 * - `flow` rushes the disk's clouds past the camera on the way down to it.
 *
 * With reduced motion the tunnel stands still: its clock is a function of the scroll alone, so a
 * stop shows one picture, the same every time it is reached, going down or coming back up, and a
 * move to another stop is a change of picture, never a run. The disk and its clouds keep a
 * slowed clock (almost still, a choice: docs/cenas/horizon.md).
 */

export interface Clocks {
  clock: number;
  disk: number;
  flow: number;
}

export interface ClockStep {
  /** Seconds since the last frame. */
  dt: number;
  reduce: boolean;
  /** The scroll's progress through the scene (0 to 1). */
  shown: number;
  /** How fast the scroll moves (progress per second). */
  speed: number;
  /** How fast the tunnel's sparks rush (frame.ts: turbulence, calm and still). */
  rush: number;
  /** How fast the disk's clouds rush under the camera, 0 to 1 (frame.ts `rush`). */
  dive: number;
  /** Test builds only (src/testing/hooks.ts): no clock moves, with or without reduced motion. */
  frozen?: boolean;
}

/**
 * With reduced motion, the tunnel's clock at a point of the scroll: about one rib of the wall
 * per stop of the tunnel, so the stops differ and each one is the same picture every time.
 */
export const stillClock = (shown: number): number => shown * 40;

export const startClocks = (): Clocks => ({ clock: 0, disk: 0, flow: 0 });

export function advanceClocks(c: Clocks, s: ClockStep): Clocks {
  const dt = s.frozen ? 0 : s.dt;
  return {
    clock: s.reduce
      ? stillClock(s.shown)
      : c.clock + dt * (1 + Math.min(5, Math.abs(s.speed) * 40)) * s.rush,
    disk: c.disk + dt * (s.reduce ? 0.25 : 1),
    flow: c.flow + dt * (s.reduce ? 0.1 : 0.3 + 2.6 * Math.pow(s.dive, 1.5)),
  };
}
