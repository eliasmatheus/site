/**
 * How much the Horizon draws, and when to change it. Pure, no DOM.
 *
 * Quality goes down when frames run under 50 fps for a while: the planet's extra sharpness
 * first (only where it shows, at the departure), then resolution, then ray-marching steps.
 * It comes back up, one step at a time, once frames have kept well above that (55 fps) for
 * a few seconds. A step up that gets taken back soon after makes the next one wait twice as
 * long, so quality settles instead of see-sawing. A pause the page knows about (the tab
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

/** One step up, back towards `top`, in the reverse order. False when already there. */
export function raise(q: Quality, top: Quality): boolean {
  if (q.steps < top.steps) q.steps = Math.min(top.steps, q.steps + STEPS_STEP);
  else if (q.scale < top.scale - 1e-6) q.scale = Math.min(top.scale, round(q.scale + SCALE_STEP));
  else if (q.bonus < top.bonus) q.bonus = top.bonus;
  else return false;
  return true;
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
/** A step up taken back within this many seconds counts as a see-saw. */
const SEESAW = 10;
/** The longest wait before a step up, in seconds. */
const RAISE_MAX = 48;
/** Frames ignored after a pause: the browser catching up. */
const SETTLE_FRAMES = 10;

export type Verdict = 'lower' | 'raise' | null;

export interface Governor {
  /**
   * Feed one frame's duration in seconds (unclamped), and whether quality is below its top
   * (only then is there anything to raise). Says whether to change quality.
   */
  frame(dt: number, below: boolean): Verdict;
  /** Something stalled the page that is not the drawing (tab back in view, a rebuild). */
  pause(): void;
}

export function createGovernor(): Governor {
  let slow = 0;
  let roomy = 0;
  let skip = 0;
  let clock = 0;
  let wait = RAISE_AFTER;
  /** When the last step up happened, on this governor's clock. */
  let raisedAt = -Infinity;
  return {
    frame(dt, below) {
      if (skip > 0) {
        skip--;
        slow = 0;
        roomy = 0;
        return null;
      }
      clock += dt;
      slow = dt > SLOW_FRAME ? slow + 1 : Math.max(0, slow - 1);
      roomy = below && dt < FAST_FRAME ? roomy + dt : 0;
      if (slow > SLOW_COUNT) {
        slow = 0;
        roomy = 0;
        if (clock - raisedAt < SEESAW) wait = Math.min(RAISE_MAX, wait * 2);
        return 'lower';
      }
      if (roomy >= wait) {
        roomy = 0;
        raisedAt = clock;
        return 'raise';
      }
      return null;
    },
    pause() {
      skip = SETTLE_FRAMES;
      slow = 0;
      roomy = 0;
    },
  };
}
