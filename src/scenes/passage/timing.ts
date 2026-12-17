/**
 * The passage's clock (stops.ts): where a scene's progress is in the plan's seconds, and the
 * two curves that run both acts, the flow V and the exposure E. Pure.
 *
 * The engine eases every glide and pilot (a smoothstep from rest, src/engine/pacing.ts). The
 * plan's seconds are real time, with its own brakes and ramps in them, so between two stops the
 * progress is eased back out: the black lasts 300 ms of the clock, not of the scroll.
 */
import { monotone } from './curve';
import { S, SHIFT, SHIFT_FROM, T } from './stops';
import { PASSAGE_AT, PASSAGE_S } from '../horizon/beats';
import { G_AT, unsmooth } from '../the-fall/beats';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Seconds between two stops at u of the way (0 to 1) along an eased glide. */
const between = (a: number, b: number, u: number): number => a + (b - a) * unsmooth(clamp01(u));

/**
 * The older clock (S) at a moment of the plan's clock (T): the same up to B, three seconds
 * behind from the last ray on, and between them the older two seconds of the dive stretched
 * over the new five (only the cabin reads it there).
 */
export function legacy(t: number): number {
  if (t <= T.B) return t;
  if (t >= SHIFT_FROM) return t - SHIFT;
  return T.B + ((t - T.B) * (SHIFT_FROM - SHIFT - T.B)) / (SHIFT_FROM - T.B);
}

/** The plan's clock at a moment of the older one (the inverse of `legacy`). */
export function planT(s: number): number {
  if (s <= T.B) return s;
  if (s >= SHIFT_FROM - SHIFT) return s + SHIFT;
  return T.B + ((s - T.B) * (SHIFT_FROM - T.B)) / (SHIFT_FROM - SHIFT - T.B);
}

/**
 * The flight from E to F (offset 0 to 1 past E), on the older clock: both scenes read the same
 * second from it, the Horizon leaving and The fall arriving.
 */
export const seamS = (along: number): number => between(S.E, S.F, along);

/** The Horizon's progress (and its offset past the last stop) on the plan's clock; -1 before A. */
export function horizonT(p: number, offset = 0): number {
  if (offset > 0) return seamS(offset) + SHIFT;
  const first = PASSAGE_AT[0] ?? 1;
  if (p < first) return -1;
  for (let i = 0; i < PASSAGE_AT.length - 1; i++) {
    const a = PASSAGE_AT[i] ?? 0;
    const b = PASSAGE_AT[i + 1] ?? 1;
    if (p <= b) return between(PASSAGE_S[i] ?? 0, PASSAGE_S[i + 1] ?? 0, (p - a) / (b - a));
  }
  return T.E;
}

/** The same on the older clock (S), for the curves written in it; -1 before A. */
export function horizonS(p: number, offset = 0): number {
  const t = horizonT(p, offset);
  return t < 0 ? -1 : legacy(t);
}

/** The fall's progress (and its offset before the first stop) on the older clock; G from G_AT. */
export function fallS(p: number, offset = 0): number {
  if (offset < 0) return seamS(1 + offset);
  if (p >= G_AT) return S.G;
  return between(S.F, S.G, p / G_AT);
}

/**
 * V: how fast the world seems to rush past, 0 to 10 (10 the fastest pass of the near beams),
 * not how far the camera goes. On the plan's clock (T). After the film cut Elias sent (handoff
 * of 16/12/2026): the skim builds up to 8 by B2 and 9 past the last ray, eases to 6 at C, the
 * last streaks are gone by 6.8 s, then a hold with almost no flow down to D; small again at
 * E, as before from F on.
 */
export const flowAt = monotone([
  [T.A, 3],
  [T.B, 5],
  [T.B1, 7],
  [T.B2, 8],
  [5.1, 9],
  [T.C, 6],
  [6.8, 0.8],
  [7.4, 0.3],
  [T.D, 0.5],
  [T.E, 3],
  [11, 4],
  [T.F, 6],
  [12.02, 8],
  [13.95, 10],
  [14.14, 0],
  [14.4, 1],
  [T.G, 0],
]);

/**
 * E: the linear gain before tone mapping, 1 in orbit. On the plan's clock (T). It is the near
 * light: the cabin, the last reflection, the suit and the boots. The far world (the hole, its
 * gas, the lattice) has its own gain, `worldAt`, the same up to C.
 */
export const exposureAt = monotone([
  [T.A, 0.82],
  [T.B, 0.76],
  [T.B1, 0.68],
  [T.B2, 0.48],
  [T.C, 0.32],
  [7.1, 0.24],
  [T.D, 0.26],
  [T.E, 0.52],
  [T.F, 0.72],
  [12.02, 0.8],
  [13.95, 0.9],
  [14.14, 0.9],
  [T.G, 0.9],
]);

/**
 * The far world's gain: E up to C, then down to 0.08 for the hold, and nothing at all only
 * while the renderers swap (7.0 to 7.3 s), back to 0.08 and up with the near light by D. The
 * swap waits for this one, not for E: the near light never has to go out.
 */
export const worldAt = monotone([
  [T.A, 0.82],
  [T.B, 0.76],
  [T.B1, 0.68],
  [T.B2, 0.48],
  [T.C, 0.32],
  [6.8, 0.08],
  [6.98, 0],
  [7.3, 0],
  [7.45, 0.08],
  [8.1, 0.12],
  [T.D, 0.26],
  [T.E, 0.52],
  [T.F, 0.72],
  [12.02, 0.8],
  [13.95, 0.9],
  [14.14, 0.9],
  [T.G, 0.9],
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
