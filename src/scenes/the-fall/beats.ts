/**
 * The fall: maps the scene's progress (0 to 1) to the descent and the overlays. Pure.
 *
 *   before 0      the seam from the Horizon (the flight in): over the tesseract's mouth
 *   0 to G_AT     F to G of the passage (src/scenes/passage): through the mouth, a free fall
 *                 down the shaft, half a turn, level, brake, sway, afloat at the center
 *   G_AT to 1     the old course: a diagonal glide past four memories, through the last gap
 *                 (a pixel iris opens on an old computer), then loading and a save file
 *
 * From G on, the old course is the second part of the path (src/scenes/the-fall/path.ts, from
 * FREE): `course` maps the scene's progress onto the old progress, so its beats did not change.
 */
import { FREE, MEMORY_T } from './path';
import { pilotMs, S } from '../passage/stops';

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const FALL_START = 0.03;
export const FALL_END = 0.82;
export const THROUGH_END = 0.9;

/** Inverse of a smoothstep: where it reaches y. */
export const unsmooth = (y: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3);

/** Afloat at the tesseract's center (G): the end of the free fall. */
export const G_AT = 0.2;
/** The old progress where the free fall ended: the path at FREE. */
const OLD_G = FALL_START + (FALL_END - FALL_START) * unsmooth(FREE);
/** The scene's progress for a point of the old course (OLD_G to 1). */
const fromOld = (o: number): number => G_AT + ((o - OLD_G) / (1 - OLD_G)) * (1 - G_AT);
/** The old course's progress at a point of the scene: OLD_G up to G, then on to 1. */
export const course = (p: number): number =>
  p <= G_AT ? OLD_G : OLD_G + ((p - G_AT) / (1 - G_AT)) * (1 - OLD_G);

/** When each memory is passed, in the old course's progress. */
const OLD_GAPS: readonly number[] = MEMORY_T.map(
  (t) => FALL_START + (FALL_END - FALL_START) * unsmooth(t),
);

/** When each memory is passed, in scene progress. */
export const GAPS: readonly { at: number }[] = OLD_GAPS.map((o) => ({ at: fromOld(o) }));

/** The first computer waits at the bottom: the descent slows on it (old course). */
const OLD_BOTTOM = 0.79;
export const BOTTOM_AT = fromOld(OLD_BOTTOM);

/** The old computer's screens: loading, then the save file, then its menu (old course). */
export const SAVE_AT = 0.93;
export const MENU_AT = 0.96;

/**
 * The scene's stops, one gesture each (src/engine/pacing.ts): F over the mouth, G afloat at the
 * center with the title, each memory as it is passed, the first computer at the bottom, the
 * iris open on its screen, the save file and the menu.
 */
export const FALL_STOPS: readonly number[] = [
  0,
  G_AT,
  ...GAPS.map((g) => g.at),
  BOTTOM_AT,
  fromOld(THROUGH_END),
  fromOld((SAVE_AT + MENU_AT) / 2),
  1,
];

/**
 * F to G plays by itself, about four seconds: through the mouth, down the shaft, the turn, the
 * brake and the sway. A gesture while it plays waits for it to end, as in the passage
 * (src/scenes/horizon/beats.ts); Work, an anchor, Home or End let go at once.
 */
export const FALL_AUTOPILOT = { from: 0, to: G_AT, ms: pilotMs(S.F, S.G), queue: true } as const;

/** How far along the path (0 to 1, src/scenes/the-fall/path.ts) the camera is. */
export const fallAt = (p: number): number => smooth(FALL_START, FALL_END, course(p));

export interface FallState {
  fall: number;
  /** Going through the last gap, 0 to 1. */
  through: number;
  /** The title. */
  intro: number;
  /** Index of the moment being passed, -1 for none, GAPS.length for the first computer. */
  glimpse: number;
  /** Pixel iris on the old computer, 0 to 1 in hard steps. */
  hole: number;
  /** The old computer's screen: 0 loading, 1 the save file, 2 the menu. */
  retro: 0 | 1 | 2;
}

/** The iris grows in twelve hard steps, like a low-resolution screen. */
const IRIS_STEPS = 12;

export function fallState(p: number): FallState {
  const o = course(p);
  const fall = fallAt(p);
  const through = smooth(FALL_END, THROUGH_END, o);
  let glimpse = -1;
  if (o > 0.08 && o < 0.86) {
    GAPS.forEach((g, i) => {
      if (Math.abs(fallAt(g.at) - fall) < 0.05) glimpse = i;
    });
    if (o > 0.74) glimpse = GAPS.length;
  }
  const hole = Math.round(smooth(0.85, THROUGH_END, o) * IRIS_STEPS) / IRIS_STEPS;
  // The title waits for G (the controller shows it from 12 s of the passage on) and leaves with
  // the first glide after it.
  const after = (p - G_AT) / (1 - G_AT);
  return {
    fall,
    through,
    intro: p < G_AT ? 0 : 1 - smooth(0.02, 0.06, after),
    glimpse,
    hole,
    retro: o < SAVE_AT ? 0 : o < MENU_AT ? 1 : 2,
  };
}

/**
 * Without a GPU the shaft is a still (src/scenes/the-fall/controller.ts): F and G are the
 * passage's (public/images/passage/), then one view per stop from G to the first computer,
 * each with that stop's memory in sight (public/images/the-fall/, scripts/fall-stills.mjs).
 * Index 0 is G's own view.
 */
export const STILL_VIEWS: readonly number[] = FALL_STOPS.slice(1, GAPS.length + 3);

/** The still view for a point of the scene: the one of the nearest stop. */
export function stillView(p: number): number {
  let best = 0;
  STILL_VIEWS.forEach((s, i) => {
    if (Math.abs(s - p) < Math.abs((STILL_VIEWS[best] ?? 0) - p)) best = i;
  });
  return best;
}
