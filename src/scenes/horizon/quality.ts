/**
 * How much the Horizon draws, and when to change it. Pure, no DOM.
 *
 * Quality goes down when frames run under 50 fps for a while: the planet's extra sharpness
 * first (only where it shows, at the departure), then resolution, then ray-marching steps.
 * It comes back up, one step at a time, resolution first, once nearly all frames of a few
 * seconds have run well above that (55 fps); a dropped frame here and there, normal on a
 * phone, does not stop it. A step up that does not hold (frames slow down again within a few
 * seconds) is taken back, the next one waits twice as long, and after a few of those
 * quality stays where it settled. A pause the page knows about (the tab
 * coming back, a rebuild, the scene coming back on screen) is not a slow frame: the frames
 * right after it do not count. A long frame on its own is just one slow frame: on a device
 * that draws WebGL on the CPU every frame is long, and quality has to come down there.
 */

export interface Quality {
  /** Share of the device's pixels drawn, 0 to 1. */
  scale: number;
  /** Ray-marching steps for the black hole. */
  steps: number;
  /** Extra resolution for the planet while frames keep up. */
  bonus: number;
}

/** The floor: below this the picture is not worth the saving. */
export const MIN_SCALE = 0.4;
export const MIN_STEPS = 90;
const SCALE_STEP = 0.1;
const STEPS_STEP = 30;

/**
 * One step down. At the departure the planet's bonus goes first; past it the bonus does not
 * show, so the step goes straight to resolution. False at the floor.
 */
export function lower(q: Quality, departure: boolean): boolean {
  if (departure && q.bonus > 0) q.bonus = 0;
  else if (q.scale > MIN_SCALE + 1e-6) q.scale = Math.max(MIN_SCALE, round(q.scale - SCALE_STEP));
  else if (q.steps > MIN_STEPS) q.steps = Math.max(MIN_STEPS, q.steps - STEPS_STEP);
  else return false;
  return true;
}

/**
 * One step up, back towards `top`: resolution first (what shows most), then steps, then, at
 * the departure only, the planet's bonus. False when there is nothing to raise here.
 */
export function raise(q: Quality, top: Quality, departure: boolean): boolean {
  if (q.scale < top.scale - 1e-6) q.scale = Math.min(top.scale, round(q.scale + SCALE_STEP));
  else if (q.steps < top.steps) q.steps = Math.min(top.steps, q.steps + STEPS_STEP);
  else if (departure && q.bonus < top.bonus) q.bonus = top.bonus;
  else return false;
  return true;
}

/** Whether `raise` has anything to do: the bonus only counts at the departure. */
export function below(q: Quality, top: Quality, departure: boolean): boolean {
  return q.scale < top.scale - 1e-6 || q.steps < top.steps || (departure && q.bonus < top.bonus);
}

const round = (v: number): number => Math.round(v * 100) / 100;

/** Slower than this (50 fps, with a little slack for timer jitter) is a slow frame. */
export const SLOW_FRAME = 1 / 50 + 0.001;
/** Faster than this (55 fps) is a frame with room to spare. */
export const FAST_FRAME = 1 / 55;
/** Slow frames, net of good ones, before a step down. */
const SLOW_COUNT = 30;
/** Seconds of frames with room to spare before a step up, at first. */
export const RAISE_AFTER = 3;
/** Share of that time that must be spent in frames with room to spare. */
const ROOMY_SHARE = 0.9;
/** See-saws before quality stops going up for good. */
const SEESAWS = 3;
/** A step up taken back within this many seconds counts as a see-saw. */
const SEESAW = 10;
/** The longest wait before a step up, in seconds. */
const RAISE_MAX = 48;
/** Frames ignored after a pause: the browser catching up. */
const SETTLE_FRAMES = 10;

export type Verdict = 'lower' | 'undo' | 'raise' | null;

export interface Governor {
  /**
   * Feed one frame's duration in seconds (unclamped), and whether quality is below its top
   * (only then is there anything to raise). Says whether to change quality: `undo` is a
   * step down right after a step up, which should take that step back.
   */
  frame(dt: number, below: boolean): Verdict;
  /** Something stalled the page that is not the drawing (tab back in view, a rebuild). */
  pause(): void;
}

export function createGovernor(): Governor {
  let slow = 0;
  let skip = 0;
  let clock = 0;
  let wait = RAISE_AFTER;
  let seesaws = 0;
  /** When the last step up happened, on this governor's clock. */
  let raisedAt = -Infinity;
  /** The last frames, as long as `wait` seconds: their durations, their total, and the time
   * spent in frames with room to spare. */
  const recent: number[] = [];
  let span = 0;
  let roomy = 0;
  const clear = (): void => {
    recent.length = 0;
    span = 0;
    roomy = 0;
  };
  return {
    frame(dt, below) {
      if (skip > 0) {
        skip--;
        slow = 0;
        clear();
        return null;
      }
      clock += dt;
      slow = dt > SLOW_FRAME ? slow + 1 : Math.max(0, slow - 1);
      if (slow > SLOW_COUNT) {
        slow = 0;
        clear();
        if (clock - raisedAt < SEESAW) {
          // The step up did not hold: take it back, and wait longer before the next one.
          raisedAt = -Infinity;
          seesaws++;
          wait = Math.min(RAISE_MAX, wait * 2);
          return 'undo';
        }
        return 'lower';
      }
      if (!below || seesaws >= SEESAWS) {
        clear();
        return null;
      }
      recent.push(dt);
      span += dt;
      if (dt < FAST_FRAME) roomy += dt;
      while (recent.length > 1 && span - (recent[0] ?? 0) >= wait) {
        const old = recent.shift() ?? 0;
        span -= old;
        if (old < FAST_FRAME) roomy -= old;
      }
      // The last `wait` seconds, nearly all with room to spare.
      if (span < wait || roomy < span * ROOMY_SHARE) return null;
      clear();
      raisedAt = clock;
      return 'raise';
    },
    pause() {
      skip = SETTLE_FRAMES;
      slow = 0;
      clear();
    },
  };
}

export interface QualityControl {
  /** The quality to draw with (the same object all along, so a rebuilt renderer keeps it). */
  readonly quality: Quality;
  /** One drawn frame; `departure` while the planet's bonus shows. */
  frame(dt: number, departure: boolean): void;
  pause(): void;
}

/** Quality and its governor together: what the scene uses. */
export function createQualityControl(start: Quality): QualityControl {
  const quality = { ...start };
  const top = { ...start };
  const governor = createGovernor();
  /** Quality before the last step up, to take it back if it does not hold. */
  let before: Quality | null = null;
  return {
    quality,
    frame(dt, departure) {
      const v = governor.frame(dt, below(quality, top, departure));
      if (v === 'undo' && before) Object.assign(quality, before);
      else if (v === 'lower' || v === 'undo') lower(quality, departure);
      if (v === 'lower' || v === 'undo') before = null;
      if (v === 'raise') {
        const snap = { ...quality };
        if (raise(quality, top, departure)) before = snap;
      }
    },
    pause: () => governor.pause(),
  };
}

/** The floor: the least the Horizon draws. */
export const FLOOR: Quality = { scale: MIN_SCALE, steps: MIN_STEPS, bonus: 0 };

/** Quality that never changes, whatever the frames (the E2E tests, src/testing/hooks.ts). */
export function createFixedQuality(at: Quality): QualityControl {
  return { quality: { ...at }, frame: () => undefined, pause: () => undefined };
}
