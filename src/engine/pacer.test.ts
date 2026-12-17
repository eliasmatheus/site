import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPacer, HURRY_MS, type AutopilotSpan, type Pacer } from './pacing';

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

/** Fingers on the glass, one touch per entry of `ys` (client y), all at the same x. */
const fingers = (...ys: number[]) => ({
  touches: ys.map((clientY, i) => ({ clientX: 120 + i * 150, clientY })),
});

/** A move of the fingers: whether the pacer kept it (prevented the browser's scroll). */
const move = (w: Fake, ...ys: number[]): boolean => {
  let held = false;
  w.fire('touchmove', {
    ...fingers(...ys),
    cancelable: true,
    preventDefault: () => {
      held = true;
    },
  });
  return held;
};

/** The path the button plays from `from`, every scroll position it writes. */
const buttonPath = (from: number, to: number): number[] => {
  const w = setup(from);
  pacer?.next();
  w.until(to);
  const path = [...w.writes];
  pacer?.destroy();
  pacer = undefined;
  vi.unstubAllGlobals();
  return path;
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
      pacer = undefined;
      vi.unstubAllGlobals();

      const finger = setup(span.from);
      // A 432 px swipe, the one the review measured: the finger alone could cover most of it.
      swipe(finger, 432);
      const fingerFrames = 12 + finger.until(span.to);
      expect(finger.y).toBe(span.to);
      // Set off once the finger pulled past the threshold, then the same run, frame by frame.
      // (432 px over 12 frames crosses SWIPE_ON on the second, so it starts 2 frames in.)
      expect(Math.abs(fingerFrames - buttonFrames)).toBeLessThanOrEqual(3);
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

  it('a flick too short to set it off on the way sets it off on release, as the button', () => {
    const path = buttonPath(WALK.from, WALK.to);
    const w = setup(WALK.from);
    // 30 px in 3 frames: under SWIPE_ON while it moves, fast enough to count on release.
    swipe(w, 30, 3);
    w.until(WALK.to);
    expect(w.y).toBe(WALK.to);
    expect(w.writes.filter((y) => y !== WALK.from)).toEqual(path.filter((y) => y !== WALK.from));
  });

  it('a cancelled touch presses nothing', () => {
    for (const r of [false, true]) {
      reduce = r;
      const w = setup(TUNNEL.from);
      // A fast 20 px pull (a flick on release), or 100 px with reduced motion, then the
      // system takes the gesture.
      w.fire('touchstart', fingers(700));
      w.frame();
      move(w, r ? 600 : 680);
      w.fire('touchcancel', { touches: [] });
      for (let i = 0; i < 60; i++) w.frame();
      expect(w.y, r ? 'reduced' : 'motion').toBe(TUNNEL.from);
      pacer?.destroy();
      pacer = undefined;
      vi.unstubAllGlobals();
    }
  });

  it('a cancelled drag between plain stops glides back where it was', () => {
    const w = setup(1600);
    w.fire('touchstart', fingers(700));
    w.frame();
    move(w, 600);
    expect(w.y).toBe(1700);
    w.fire('touchcancel', { touches: [] });
    w.until(1600);
    expect(w.y).toBe(1600);
  });

  it('a second finger while it plays does not let the page scroll under the run', () => {
    const w = setup(WALK.from);
    w.fire('touchstart', fingers(700));
    w.frame();
    move(w, 600);
    w.fire('touchstart', fingers(600, 650));
    w.frame();
    expect(move(w, 500, 550), 'two fingers').toBe(true);
    // One up, the other still down and moving.
    w.fire('touchend', fingers(500));
    w.frame();
    expect(move(w, 400), 'the finger left').toBe(true);
    w.fire('touchend', { touches: [] });
    w.until(WALK.to);
    expect(w.y).toBe(WALK.to);
    // Once the run is over and the fingers up, the next touch is a fresh swipe again.
    w.fire('touchstart', fingers(150));
    w.frame();
    move(w, 250);
    expect(w.y).toBe(WALK.to - 100);
  });

  it('a finger turned back before letting go rewinds, as a swipe up', () => {
    const w = setup(WALK.from);
    w.fire('touchstart', fingers(700));
    w.frame();
    // Hold at 40 px, set it off at 41, then back up past where it started.
    move(w, 660);
    expect(w.y).toBe(WALK.from);
    move(w, 659);
    for (let i = 0; i < 20; i++) {
      w.frame();
      move(w, 659 + i * 3);
    }
    for (let i = 0; i < 30; i++) w.frame();
    w.fire('touchend', { touches: [] });
    w.until(WALK.from);
    expect(w.y).toBe(WALK.from);
    expect(Math.max(...w.writes)).toBeGreaterThan(WALK.from);
    for (let i = 0; i < 300; i++) w.frame();
    expect(w.y, 'it stays rewound').toBe(WALK.from);
  });

  it('a finger that only slows down does not rewind', () => {
    const w = setup(WALK.from);
    w.fire('touchstart', fingers(700));
    w.frame();
    move(w, 500);
    w.frame();
    // Back 30 px: under SWIPE_ON, still the same push.
    move(w, 530);
    w.fire('touchend', { touches: [] });
    w.until(WALK.to);
    expect(w.y).toBe(WALK.to);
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

describe('pilots that hold gestures (the passage, A to G)', () => {
  // Three plain stops (the orbit) then A, B, B1, B2, C, D, E, F, G: one gesture each. A to B
  // and E to F are plain glides; the rest play by themselves, at the passage's pace, and B to C
  // rewinds at that pace too. at(-1) is the stop above A, where a swipe too many would land.
  const P = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => 10000 + i * 900);
  const at = (i: number): number => 10000 + i * 900;
  const span = (a: number, b: number, ms: number, back = false): AutopilotSpan => ({
    from: at(a),
    to: at(b),
    ms,
    queue: true,
    ...(back ? { back } : {}),
  });
  const PILOTS = [
    span(1, 2, 1400, true),
    span(2, 3, 1600, true),
    span(3, 4, 2000, true),
    span(4, 5, 2500),
    span(5, 6, 2000),
    span(7, 8, 4000),
  ];
  const run = (start: number): Fake => {
    const w = fakeWindow(start);
    pacer = createPacer(
      () => P,
      () => reduce,
      () => PILOTS,
    );
    return w;
  };
  /** One swipe every `ms` (the swipe itself takes 12 frames). */
  const swipes = (w: Fake, dir: number, n: number, ms: number): void => {
    for (let i = 0; i < n; i++) {
      swipe(w, dir * 300);
      for (let f = 12 * FRAME; f < ms; f += FRAME) w.frame();
    }
  };

  for (const ms of [700, 1000, 1600, 2400]) {
    it(`five round trips, a swipe every ${ms} ms, end on A`, () => {
      const w = run(at(0));
      for (let trip = 0; trip < 5; trip++) {
        swipes(w, 1, 8, ms);
        swipes(w, -1, 8, ms);
      }
      w.until(at(0), 3000);
      expect(w.y).toBe(at(0));
    });
  }

  it('slow swipes go A to G through every stop, and back', () => {
    const w = run(at(0));
    for (let i = 1; i <= 8; i++) {
      swipe(w, 300);
      w.until(at(i), 1000);
      expect(w.y).toBe(at(i));
    }
    for (let i = 7; i >= 0; i--) {
      swipe(w, -300);
      w.until(at(i), 1000);
      expect(w.y).toBe(at(i));
    }
  });

  it('a swipe down while a pilot plays is taken when it ends', () => {
    const w = run(at(4));
    swipe(w, 300);
    for (let i = 0; i < 40; i++) w.frame();
    swipe(w, 300);
    w.until(at(6), 1000);
    expect(w.y).toBe(at(6));
  });

  it('one held at most: more swipes the same way wait for nothing more', () => {
    const w = run(at(4));
    swipe(w, 300);
    for (let i = 0; i < 20; i++) w.frame();
    swipe(w, 300);
    swipe(w, 300);
    w.until(at(6), 1000);
    for (let i = 0; i < 400; i++) w.frame();
    expect(w.y).toBe(at(6));
  });

  it('a pilot holding a swipe plays the rest of its run in HURRY_MS at most', () => {
    const w = run(at(4));
    swipe(w, 300);
    for (let i = 0; i < 20; i++) w.frame();
    // C to D plays 2.5 s; with a swipe held, it is at D within HURRY_MS, then on to E.
    swipe(w, 300);
    let frames = 0;
    while (w.y < at(5) && frames < 1000) {
      w.frame();
      frames++;
    }
    expect(frames * FRAME).toBeLessThanOrEqual(HURRY_MS + 2 * FRAME);
    w.until(at(6), 1000);
    expect(w.y).toBe(at(6));
    for (let i = 1; i < w.writes.length; i++) {
      expect(Math.abs((w.writes[i] ?? 0) - (w.writes[i - 1] ?? 0)), 'no jump').toBeLessThan(120);
    }
  });

  it('a swipe the other way cancels the one held', () => {
    const w = run(at(4));
    swipe(w, 300);
    for (let i = 0; i < 20; i++) w.frame();
    swipe(w, 300);
    swipe(w, -300);
    w.until(at(5), 1000);
    for (let i = 0; i < 400; i++) w.frame();
    expect(w.y).toBe(at(5));
  });

  it('a swipe up while a pilot plays goes back once it ends', () => {
    const w = run(at(4));
    swipe(w, 300);
    for (let i = 0; i < 40; i++) w.frame();
    expect(w.y).toBeGreaterThan(at(4));
    swipe(w, -300);
    w.until(at(5), 1000);
    w.until(at(4), 1000);
    expect(w.y).toBe(at(4));
  });

  it('with reduced motion every swipe is a cut, one stop each', () => {
    reduce = true;
    const w = run(at(0));
    for (let i = 1; i <= 8; i++) {
      swipe(w, 300);
      w.frame();
      expect(w.y).toBe(at(i));
    }
  });
});
