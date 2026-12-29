/**
 * Half turn, the scroll: the opening and the trip on one line. The trip keeps its own places (its
 * `s`, from frame 07 to 1); the opening is laid out before them, from FROM to S07, and `uAt` says
 * how far along the shot (0 to 1) each place of it is.
 *
 * At frame 07 the trip is at its fastest: the shot arrives there as s = 0.112 + 0.03 (u - 1), some
 * nine times what a pixel of scroll moves over the rest of the opening. So the rate climbs to it
 * over the last stretch, and around the join, on both sides, the same wheel weighs less (the way
 * flight/pace.ts holds the trip around a line): he crosses it at an even speed.
 */
import { paceAt } from '../unified/flight/pace';
import { S07 } from './path';

/** Units of the shot per unit of scroll: at the join, and over most of the opening. */
const RATE_END = 1 / 0.03;
const RATE = 4;
/** How long before the join the rate climbs (scroll). */
const CLIMB = 0.042;
/** The hold around the join: how much of the wheel is left there, and how far it reaches. */
const HOLD = 0.12;
const REACH = 0.045;
/** Ceiling of the opening's own speed: the whole shot in no less than about five seconds. */
const MAX_SPEED = 0.053;

const CELLS = 512;
const rate = (x: number): number =>
  RATE * Math.exp(Math.log(RATE_END / RATE) * (x * x * (3 - 2 * x)));
/** The climb, added up from its start to each cell. */
const SUM = [0];
for (let i = 0; i < CELLS; i++) SUM.push((SUM[i] ?? 0) + (rate((i + 0.5) / CELLS) * CLIMB) / CELLS);
const CLIMBED = SUM[CELLS] ?? 0;

export const JOIN = S07;
export const FROM = JOIN - CLIMB - (1 - CLIMBED) / RATE;

/** The place in the shot (0 to 1) at scroll `s`. */
export function uAt(s: number): number {
  const x = (s - (JOIN - CLIMB)) / CLIMB;
  if (x <= 0) return Math.max(0, (s - FROM) * RATE);
  if (x >= 1) return 1;
  const i = Math.floor(x * CELLS);
  // Whole cells, then the rest of this one at its own rate.
  const rest = x - i / CELLS;
  return 1 - CLIMBED + (SUM[i] ?? 0) + rate(i / CELLS + rest / 2) * rest * CLIMB;
}

/** And back: the scroll at place `u` of the shot. */
export function sAt(u: number): number {
  let a = FROM;
  let b = JOIN;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    if (uAt(m) < u) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** Around the join the same wheel moves less, eased in and out. */
function holdAt(s: number): number {
  const d = Math.abs(s - JOIN) / REACH;
  return d < 1 ? 1 - (1 - HOLD) * (0.5 + 0.5 * Math.cos(Math.PI * d)) : 1;
}

export function pace(s: number): { weight: number; maxSpeed: number } {
  const h = holdAt(s);
  if (s >= JOIN) {
    const p = paceAt(s);
    return h < 1 ? { weight: p.weight * h, maxSpeed: p.maxSpeed * h } : p;
  }
  const end = paceAt(JOIN);
  const t = Math.max(0, 1 - (JOIN - s) / CLIMB);
  return {
    weight: (1 + (end.weight - 1) * t) * h,
    maxSpeed: (MAX_SPEED + (end.maxSpeed - MAX_SPEED) * t) * h,
  };
}

/**
 * A flight that crosses the opening takes longer, so the horizon is never spun: the most from one
 * rest to the next, less when it comes from far along the trip (Home, Fly again, a chapter).
 */
export function seconds(a: number, b: number): number {
  const part = Math.abs(uAt(Math.min(a, JOIN)) - uAt(Math.min(b, JOIN)));
  return part * (Math.max(a, b) > 0.2 ? 3.5 : 9);
}

/** The two frames of the shot a key press rests on, between the door and the trip. */
export const MARKS = [sAt(0.3), sAt(0.8)];
