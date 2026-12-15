/**
 * The passage's clock (stops.ts): where a scene's progress is in the plan's seconds, and the
 * two curves that run both acts, the flow V and the exposure E. Pure.
 *
 * The engine eases every glide and pilot (a smoothstep from rest, src/engine/pacing.ts). The
 * plan's seconds are real time, with its own brakes and ramps in them, so between two stops the
 * progress is eased back out: the black lasts 300 ms of the clock, not of the scroll.
 */
import { monotone } from './curve';
import { S } from './stops';
import { PASSAGE_AT, PASSAGE_S } from '../horizon/beats';
import { G_AT, unsmooth } from '../the-fall/beats';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Seconds between two stops at u of the way (0 to 1) along an eased glide. */
const between = (a: number, b: number, u: number): number => a + (b - a) * unsmooth(clamp01(u));

/**
 * The flight from E to F (offset 0 to 1 past E): both scenes read the same second from it,
 * the Horizon leaving and The fall arriving.
 */
export const seamS = (along: number): number => between(S.E, S.F, along);

/** The Horizon's progress (and its offset past the last stop) in seconds; -1 before A. */
export function horizonS(p: number, offset = 0): number {
  if (offset > 0) return seamS(offset);
  const first = PASSAGE_AT[0] ?? 1;
  if (p < first) return -1;
  for (let i = 0; i < PASSAGE_AT.length - 1; i++) {
    const a = PASSAGE_AT[i] ?? 0;
    const b = PASSAGE_AT[i + 1] ?? 1;
    if (p <= b) return between(PASSAGE_S[i] ?? 0, PASSAGE_S[i + 1] ?? 0, (p - a) / (b - a));
  }
  return S.E;
}

/** The fall's progress (and its offset before the first stop) in seconds; G from G_AT on. */
export function fallS(p: number, offset = 0): number {
  if (offset < 0) return seamS(1 + offset);
  if (p >= G_AT) return S.G;
  return between(S.F, S.G, p / G_AT);
}

/**
 * V: how fast the world seems to rush past, 0 to 10 (10 the fastest pass of the near beams),
 * not how far the camera goes.
 */
export const flowAt = monotone([
  [S.A, 5],
  [S.B, 7],
  [1.35, 9],
  [1.96, 8],
  [2.04, 8],
  [S.C, 9],
  [3.98, 0],
  [4.28, 0],
  [S.D, 1],
  [S.E, 3],
  [8, 4],
  [S.F, 6],
  [9.02, 8],
  [10.95, 10],
  [11.14, 0],
  [11.4, 1],
  [S.G, 0],
]);

/** E: the linear gain before tone mapping, 1 in orbit; 0 is black. */
export const exposureAt = monotone([
  [S.A, 1],
  [S.B, 1.1],
  [1.35, 1.24],
  [1.96, 0],
  [2.04, 0],
  [S.C, 1],
  [3.32, 1],
  [3.98, 0],
  [4.28, 0],
  [5.4, 0.55],
  [S.D, 0.55],
  [S.E, 0.74],
  [8, 0.79],
  [S.F, 0.84],
  [9.02, 0.88],
  [10.95, 0.96],
  [11.14, 0.93],
  [11.4, 0.91],
  [S.G, 0.9],
]);

/**
 * In the dark between C and D the Horizon swaps its ray marcher for the tesseract's renderer:
 * at this second going down, and back a little earlier going up (both inside the black, so a
 * stop in the middle does not swap back and forth).
 */
export const SWAP_DOWN = 4.18;
export const SWAP_UP = 4.08;

/**
 * The light never jumps: the shown exposure follows the curve at most so fast in real time.
 * Played forward it keeps up with every ramp of the table. Going back (a rewind lasts one beat,
 * shorter than the pilot it undoes) it is held to the table's own ramps mirrored: it dims no
 * faster than the light came back after the dark before D (0.55 in 1.12 s) and comes up no
 * faster than it went down into it (1 in 0.66 s). Turning back and forth fast, a new pulse
 * waits for the last one to settle.
 */
export const EXPOSURE_RATE = { forward: 2.6, backFall: 0.5, backRise: 1.5 } as const;

/** The shown exposure, eased towards the curve by real time (dt in s). */
export function chaseExposure(
  shown: number,
  target: number,
  dt: number,
  cut: boolean,
  backward = false,
): number {
  if (cut) return target;
  const up = target > shown;
  const rate = backward
    ? up
      ? EXPOSURE_RATE.backRise
      : EXPOSURE_RATE.backFall
    : EXPOSURE_RATE.forward;
  const step = rate * dt;
  return shown + Math.max(-step, Math.min(step, target - shown));
}

/** The swap happens in the dark only: the light shown must be all but gone. */
export const DARK = 0.02;
