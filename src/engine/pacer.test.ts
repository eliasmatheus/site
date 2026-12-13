import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPacer, type AutopilotSpan, type Pacer } from './pacing';

// createPacer against a fake window: a scroll position, listeners, and a frame clock the test
// turns by hand, 16 ms a frame. Every frame records where the page was drawn.

const FRAME = 16;
const HEIGHT = 844;

interface Fake {
  /** Every scroll position written, in order. */
  writes: number[];
  /** Runs one frame: the clock moves on, the frame callbacks run, the position is recorded. */
  frame(): void;
  /** Frames until the page stands still on `y` (or `limit` frames): the frames it took. */
  until(y: number, limit?: number): number;
  fire(type: string, event: object): void;
  readonly y: number;
}

const fakeWindow = (start: number): Fake => {
  let now = 0;
  let y = start;
  const writes: number[] = [];
  const listeners = new Map<string, ((e: unknown) => void)[]>();
  let callbacks = new Map<number, (t: number) => void>();
  let id = 0;
  const win = {
    get scrollY() {
      return y;
    },
    innerHeight: HEIGHT,
    visualViewport: { scale: 1 },
    scrollTo({ top }: { top: number }) {
      y = Math.round(top);
      writes.push(y);
    },
    addEventListener(type: string, fn: (e: unknown) => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      listeners.set(
        type,
        (listeners.get(type) ?? []).filter((f) => f !== fn),
      );
    },
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', { documentElement: { style: {} } });
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) => {
    callbacks.set(++id, fn);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (n: number) => callbacks.delete(n));
  const fake: Fake = {
    writes,
    frame() {
      now += FRAME;
      const run = callbacks;
      callbacks = new Map();
      run.forEach((fn) => fn(now));
    },
    until(target, limit = 1000) {
      let n = 0;
      let still = 0;
      while (n < limit && still < 5) {
        const before = y;
        fake.frame();
        n++;
        still = y === target && before === target ? still + 1 : 0;
      }
      return n - still;
    },
    fire(type, event) {
      for (const fn of listeners.get(type) ?? []) fn({ timeStamp: now, ...event });
    },
    get y() {
      return y;
    },
  };
  return fake;
};

/** A finger, moving `px` (positive: the page goes down) over `frames` frames, then let go. */
const swipe = (w: Fake, px: number, frames = 12): void => {
  const y0 = px > 0 ? 700 : 150;
  const touch = (cy: number) => ({ touches: [{ clientX: 195, clientY: cy }] });
  const noop = () => undefined;
  w.fire('touchstart', touch(y0));
  for (let i = 1; i <= frames; i++) {
    w.frame();
    w.fire('touchmove', {
      ...touch(y0 - px * (i / frames)),
      cancelable: true,
      preventDefault: noop,
    });
  }
  w.fire('touchend', { touches: [] });
};

// Stops in px: the walk (an autopilot), two plain stops, then the tunnel (another autopilot).
const STOPS = [1000, 1600, 2200, 2800, 3400];
const WALK: AutopilotSpan = { from: 1000, to: 1600, ms: 3200 };
const TUNNEL: AutopilotSpan = { from: 2800, to: 3400, ms: 5000 };

let pacer: Pacer | undefined;
let reduce = false;
const setup = (start: number): Fake => {
  const w = fakeWindow(start);
  pacer = createPacer(
    () => STOPS,
    () => reduce,
    () => [WALK, TUNNEL],
  );
  return w;
};

beforeEach(() => {
  reduce = false;
});
afterEach(() => {
  pacer?.destroy();
  pacer = undefined;
  vi.unstubAllGlobals();
});

describe('a swipe onto an autopilot is the button', () => {
  for (const span of [WALK, TUNNEL]) {
    it(`plays the whole run, as long as the button (${span.ms} ms)`, () => {
      const button = setup(span.from);
      pacer?.next();
      const buttonFrames = button.until(span.to);
      const buttonPath = [...button.writes];
      pacer?.destroy();
      vi.unstubAllGlobals();

      const finger = setup(span.from);
      // A 432 px swipe, the one the review measured: the finger alone could cover most of it.
      swipe(finger, 432);
      const fingerFrames = 12 + finger.until(span.to);
      expect(finger.y).toBe(span.to);
      // Set off once the finger pulled past the threshold, then the same run, frame by frame.
      expect(Math.abs(fingerFrames - buttonFrames)).toBeLessThanOrEqual(12);
      // The last few px round to the stop a little early: the run is its length, give or take.
      expect(Math.abs(buttonFrames * FRAME - span.ms)).toBeLessThan(6 * FRAME);
      expect(finger.writes.filter((y) => y !== span.from)).toEqual(
        buttonPath.filter((y) => y !== span.from),
      );
    });
  }

  it('does not drag the walk under the finger', () => {
    const w = setup(WALK.from);
    w.fire('touchstart', { touches: [{ clientX: 195, clientY: 700 }] });
    const noop = () => undefined;
    // Under the threshold: the page holds.
    for (const cy of [695, 690, 680, 670]) {
      w.frame();
      w.fire('touchmove', {
        touches: [{ clientX: 195, clientY: cy }],
        cancelable: true,
        preventDefault: noop,
      });
    }
    expect(w.y).toBe(WALK.from);
    // Past it, the walk plays at its own pace, wherever the finger goes.
    w.fire('touchmove', {
      touches: [{ clientX: 195, clientY: 300 }],
      cancelable: true,
      preventDefault: noop,
    });
    for (let i = 0; i < 10; i++) w.frame();
    const early = w.y - WALK.from;
    expect(early).toBeGreaterThan(0);
    // 160 ms into a 3.2 s walk: a few px, not the 400 the finger pulled.
    expect(early).toBeLessThan(20);
    w.fire('touchend', { touches: [] });
    expect(10 + w.until(WALK.to)).toBeGreaterThan(WALK.ms / FRAME - 6);
  });

  it('a swipe too short to count sets nothing off', () => {
    const w = setup(WALK.from);
    swipe(w, 10, 4);
    w.until(WALK.from, 30);
    expect(w.y).toBe(WALK.from);
    expect(w.writes.filter((y) => y !== WALK.from)).toEqual([]);
  });

  it('a swipe up on the way rewinds to the point', () => {
    const w = setup(TUNNEL.from);
    swipe(w, 432);
    for (let i = 0; i < 60; i++) w.frame();
    expect(w.y).toBeGreaterThan(TUNNEL.from + 50);
    swipe(w, -300);
    w.until(TUNNEL.from);
    expect(w.y).toBe(TUNNEL.from);
  });

  it('more swipes down while it plays queue nothing past its end', () => {
    const w = setup(WALK.from);
    swipe(w, 432);
    for (let i = 0; i < 40; i++) w.frame();
    swipe(w, 432);
    w.until(WALK.to);
    for (let i = 0; i < 60; i++) w.frame();
    expect(w.y).toBe(WALK.to);
  });
});

describe('elsewhere the page follows the finger', () => {
  it('drags towards the next stop, then glides onto it', () => {
    const w = setup(1600);
    w.fire('touchstart', { touches: [{ clientX: 195, clientY: 700 }] });
    const noop = () => undefined;
    w.frame();
    w.fire('touchmove', {
      touches: [{ clientX: 195, clientY: 600 }],
      cancelable: true,
      preventDefault: noop,
    });
    expect(w.y).toBe(1700);
    w.frame();
    w.fire('touchmove', {
      touches: [{ clientX: 195, clientY: 500 }],
      cancelable: true,
      preventDefault: noop,
    });
    expect(w.y).toBe(1800);
    w.fire('touchend', { touches: [] });
    w.until(2200);
    expect(w.y).toBe(2200);
  });

  it('one swipe, one stop', () => {
    const w = setup(1600);
    swipe(w, 2000);
    w.until(2200);
    for (let i = 0; i < 60; i++) w.frame();
    expect(w.y).toBe(2200);
  });

  it('a swipe up from the end of the walk follows the finger back', () => {
    const w = setup(WALK.to);
    w.fire('touchstart', { touches: [{ clientX: 195, clientY: 150 }] });
    w.frame();
    w.fire('touchmove', {
      touches: [{ clientX: 195, clientY: 350 }],
      cancelable: true,
      preventDefault: () => undefined,
    });
    expect(w.y).toBe(WALK.to - 200);
    w.fire('touchend', { touches: [] });
    w.until(WALK.from);
    expect(w.y).toBe(WALK.from);
  });
});

describe('with reduced motion a swipe is one cut on release', () => {
  beforeEach(() => {
    reduce = true;
  });

  for (const [from, to] of [
    [1600, 2200],
    [WALK.from, WALK.to],
    [TUNNEL.from, TUNNEL.to],
    [2200, 1600],
  ] as const) {
    it(`from ${from} to ${to}, nothing in between`, () => {
      const w = setup(from);
      swipe(w, Math.sign(to - from) * 432);
      expect(w.y).toBe(to);
      expect(w.writes.filter((y) => y !== from && y !== to)).toEqual([]);
    });
  }

  it('the page holds under the finger until it lets go', () => {
    const w = setup(1600);
    w.fire('touchstart', { touches: [{ clientX: 195, clientY: 700 }] });
    w.frame();
    w.fire('touchmove', {
      touches: [{ clientX: 195, clientY: 400 }],
      cancelable: true,
      preventDefault: () => undefined,
    });
    expect(w.y).toBe(1600);
    expect(w.writes).toEqual([]);
    w.fire('touchend', { touches: [] });
    expect(w.y).toBe(2200);
  });
});
