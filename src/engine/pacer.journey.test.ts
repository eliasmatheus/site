import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODE_CONFIG } from './engine';
import type { StageMode } from './layers';
import { createPacer, stopIndex, type AutopilotSpan, type Gesture, type Pacer } from './pacing';
import { autopilotGestureOk } from './gesture-rules';
import { autopilotSpans, createTimeline, stopPositions } from './timeline';
import { SCENES } from '../scenes/registry';

// The whole journey, walked against a fake window whose frames take as long as the test says:
// 16 ms (a fast machine), 100, 350 and 1000 ms (a slow phone, a CI runner drawing WebGL on its
// CPU). Input events arrive on the wall clock, between frames, stamped with their own time, as
// a browser delivers them. The pacer's promises do not depend on the frame time: one gesture
// moves one stop, an autopilot plays its own length on the pacer's clock, and no frame jumps.
// tests/e2e/pacing.spec.ts walks the same journey in real browsers, slowly.

/** The landing above the journey (px): the journey's stops start below it. */
const ORIGIN = 3000;
const HEIGHT = 844;

const journey = (mode: StageMode) => {
  const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
  const stops = stopPositions(tl).map((y) => ORIGIN + y);
  const spans: AutopilotSpan[] = autopilotSpans(tl, ORIGIN);
  /** Each autopilot as stop indices. */
  const autos = spans.map((a) => ({ from: stops.indexOf(a.from), to: stops.indexOf(a.to) }));
  return { stops, spans, autos };
};

interface World {
  readonly now: number;
  readonly y: number;
  /** Every scroll position drawn, one per frame. */
  drawn: number[];
  /** Each gesture the pacer took, with the position drawn when it came (`y`, px). */
  gestures: (Gesture & { y: number })[];
  /** Runs `fn` at time `t` (ms), between frames. */
  at(t: number, fn: () => void): void;
  /** Runs frames and events until time `t`. */
  until(t: number): void;
  /** Runs until nothing is left to do: no frame callback, no coast, no event. */
  settle(limit?: number): void;
  fire(type: string, event?: object): void;
  /** The browser's own scroll (a native swipe under the finger). */
  scrollBy(dy: number): void;
  /** A native swipe's momentum, from `v` px per ms, frame by frame. */
  coast(v: number): void;
}

const createWorld = (start: number, frameMs: number): World => {
  let now = 0;
  let next = frameMs;
  let y = start;
  let scrolled = false;
  let coast: { v: number; expected: number } | undefined;
  let id = 0;
  let callbacks = new Map<number, (t: number) => void>();
  const events: { t: number; seq: number; fn: () => void }[] = [];
  let seq = 0;
  const listeners = new Map<string, ((e: unknown) => void)[]>();
  const html = { style: { overflow: '' } };
  const win = {
    get scrollY() {
      return y;
    },
    innerHeight: HEIGHT,
    visualViewport: { scale: 1 },
    scrollTo({ top }: { top: number }) {
      const v = Math.round(top);
      if (v !== y) scrolled = true;
      y = v;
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
  vi.stubGlobal('document', { documentElement: html });
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) => {
    callbacks.set(++id, fn);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (n: number) => callbacks.delete(n));

  const fire = (type: string, event: object = {}): void => {
    const e = { timeStamp: now, cancelable: true, preventDefault: () => undefined, ...event };
    for (const fn of listeners.get(type) ?? []) fn(e);
  };

  const frame = (): void => {
    now = next;
    next += frameMs;
    // The browser's momentum moves the page, then scroll events, then frame callbacks.
    if (coast) {
      const c = coast;
      if (y !== c.expected || html.style.overflow === 'hidden' || Math.abs(c.v) < 0.02) {
        coast = undefined;
      } else {
        y = Math.round(y + c.v * frameMs);
        scrolled = true;
        c.expected = y;
        c.v *= 0.968 ** (frameMs / 16);
      }
    }
    if (scrolled) {
      scrolled = false;
      fire('scroll');
    }
    const run = callbacks;
    callbacks = new Map();
    run.forEach((fn) => fn(now));
    world.drawn.push(y);
  };

  const world: World = {
    get now() {
      return now;
    },
    get y() {
      return y;
    },
    drawn: [],
    gestures: [],
    at(t, fn) {
      events.push({ t: Math.max(t, now), seq: seq++, fn });
      events.sort((a, b) => a.t - b.t || a.seq - b.seq);
    },
    until(t) {
      for (;;) {
        const e = events[0];
        if (e && e.t < next && e.t <= t) {
          events.shift();
          now = e.t;
          e.fn();
        } else if (next <= t) frame();
        else {
          now = t;
          return;
        }
      }
    },
    settle(limit = 600_000) {
      const end = now + limit;
      let quiet = 0;
      while (quiet < 3) {
        if (now > end) throw new Error(`still busy after ${limit} ms`);
        const busy = callbacks.size > 0 || coast !== undefined || events.length > 0 || scrolled;
        world.until(next);
        quiet = busy ? 0 : quiet + 1;
      }
    },
    fire,
    scrollBy(dy) {
      y = Math.round(y + dy);
      scrolled = true;
    },
    coast(v) {
      coast = { v, expected: y };
    },
  };
  return world;
};

/** An input: schedules one gesture from time `t0` on, in direction `dir` (1: down). */
type Input = (w: World, dir: number, t0: number) => void;

const wheel = (w: World, deltas: number[], gap: number, t0: number): void =>
  deltas.forEach((d, i) => {
    w.at(t0 + i * gap, () => w.fire('wheel', { deltaY: d, deltaX: 0, deltaMode: 0 }));
  });

/** A trackpad flick: a ramp, a peak, a long momentum tail, one event every 16 ms. */
const FLICK = [2, 4, 10, 25, 48, 105, 180, 240, 220, 190, 160, 130, 105, 85, 68, 54, 43, 34]
  .concat([27, 21, 17, 13, 10, 8, 6, 5, 4, 3, 3, 2, 2])
  .concat(Array<number>(25).fill(1));
const BURST = [80, 200, 320, 300, 260, 220, 180, 140, 100, 80, 60, 40, 20, 10];

/** A finger swipe: `px` over ten moves 16 ms apart, then let go. Natively scrolled if `native`. */
const swipe =
  (native: boolean): Input =>
  (w, dir, t0) => {
    const y0 = dir > 0 ? HEIGHT * 0.7 : HEIGHT * 0.3;
    const at = (cy: number) => ({ touches: [{ clientX: 195, clientY: cy }] });
    let last = y0;
    w.at(t0, () => w.fire('touchstart', at(y0)));
    for (let i = 1; i <= 10; i++) {
      const cy = y0 - dir * 260 * (i / 10) ** 2;
      w.at(t0 + i * 16, () => {
        w.fire('touchmove', { ...at(cy), cancelable: !native });
        if (native) w.scrollBy(last - cy);
        last = cy;
      });
    }
    w.at(t0 + 176, () => {
      w.fire('touchend', { touches: [] });
      if (native) w.coast(dir * 2.6);
    });
  };

const INPUTS: Record<string, Input> = {
  flick: (w, dir, t0) =>
    wheel(
      w,
      FLICK.map((d) => d * dir),
      16,
      t0,
    ),
  burst: (w, dir, t0) =>
    wheel(
      w,
      BURST.map((d) => d * dir),
      0,
      t0,
    ),
  notches: (w, dir, t0) => wheel(w, Array<number>(5).fill(100 * dir), 40, t0),
  keys: (w, dir, t0) =>
    w.at(t0, () => w.fire('keydown', { key: dir > 0 ? 'ArrowDown' : 'ArrowUp', target: null })),
  swipe: swipe(false),
  'native swipe': swipe(true),
};

/** The stage mode each input is used in: a finger on a phone, the rest on a desktop. */
const modeOf = (input: string): StageMode => (input.includes('swipe') ? 'stack' : 'fly');

const FRAMES = [16, 100, 350, 1000];

let pacer: Pacer | undefined;
afterEach(() => {
  pacer?.destroy();
  pacer = undefined;
  vi.unstubAllGlobals();
});

const setup = (mode: StageMode, start: number, frameMs: number, reduced = false) => {
  const j = journey(mode);
  const w = createWorld(start, frameMs);
  pacer = createPacer(
    () => j.stops,
    () => reduced,
    () => j.spans,
    { gesture: (g) => w.gestures.push({ ...g, y: w.y }) },
  );
  const at = (y: number) => j.stops.findIndex((s) => Math.abs(s - y) <= 2);
  /** Where one gesture from stop `i` lands, going `dir`. */
  const nextStop = (i: number, dir: number): number =>
    (dir > 0 ? j.autos.find((a) => a.from === i)?.to : undefined) ?? i + dir;
  return { ...j, w, at, nextStop };
};

/** Largest move from one drawn frame to the next, in stops. */
const largestMove = (stops: number[], drawn: number[]): number =>
  Math.max(
    0,
    ...drawn
      .slice(1)
      .map((y, i) => Math.abs(stopIndex(stops, y) - stopIndex(stops, drawn[i] ?? y))),
  );

describe('the whole journey, one gesture at a time', () => {
  for (const [name, input] of Object.entries(INPUTS)) {
    for (const frameMs of FRAMES) {
      it(`${name}, ${frameMs} ms frames: each gesture moves exactly one stop, down and back up`, () => {
        const { stops, w, at, nextStop, spans } = setup(modeOf(name), 0, frameMs);
        w.scrollBy(stops[0] ?? 0);
        w.settle();
        const last = stops.length - 1;
        for (const dir of [1, -1]) {
          const end = dir > 0 ? last : 0;
          while (at(w.y) !== end) {
            const before = at(w.y);
            w.gestures.length = 0;
            w.drawn.length = 0;
            input(w, dir, w.now);
            w.settle();
            expect(at(w.y), `one gesture from stop ${before}`).toBe(nextStop(before, dir));
            const span = spans.find((a) => a.from === stops[before] && dir > 0);
            // Every frame glides: well under half a step (a native coast is the browser's).
            if (!name.startsWith('native')) {
              expect(largestMove(stops, w.drawn), `frames from stop ${before}`).toBeLessThan(0.4);
            }
            // An autopilot plays its own length on the pacer's clock, whatever the frames.
            if (span && !name.startsWith('native')) {
              const tick = Math.min(frameMs, 100);
              const moving = w.drawn.filter(
                (y, i) => i > 0 && y !== w.drawn[i - 1] && y > span.from,
              ).length;
              expect(moving * tick, `the autopilot from stop ${before}`).toBeGreaterThan(
                span.ms * 0.85 - 3 * tick,
              );
              expect(moving * tick).toBeLessThan(span.ms + 3 * tick);
            }
          }
        }
      });
    }
  }
});

describe('the whole journey, gestures piling up mid-glide', () => {
  for (const name of ['burst', 'notches', 'keys', 'swipe']) {
    const input = INPUTS[name] as Input;
    for (const frameMs of FRAMES) {
      it(`${name}, ${frameMs} ms frames: never more than one stop a gesture, never far ahead`, () => {
        const { stops, w, at, autos } = setup(modeOf(name), 0, frameMs);
        w.scrollBy(stops[0] ?? 0);
        w.settle();
        const last = stops.length - 1;
        for (const dir of [1, -1]) {
          const end = dir > 0 ? last : 0;
          let n = 0;
          w.gestures.length = 0;
          while (at(w.y) !== end || w.gestures.length === 0) {
            // On 1000 ms frames a step takes ten frames, ten seconds: forty gestures each.
            expect(n++, 'gestures to cross the journey').toBeLessThan(stops.length * 60);
            input(w, dir, w.now);
            // A mouse wheel's notches 250 ms apart would be one turn of the wheel.
            w.until(w.now + (name === 'notches' ? 400 : 250));
            if (at(w.y) === end) w.settle();
          }
          for (const g of w.gestures) {
            // Queued: at most two stops (MAX_AHEAD) ahead of the picture, plus the half stop
            // of slack the pacer gives a glide about to land.
            if (!g.auto) {
              expect(Math.abs(g.to - stopIndex(stops, g.y))).toBeLessThanOrEqual(2.5);
            }
            if (g.auto) {
              // Set off or rewound, from inside its autopilot (src/engine/gesture-rules.ts).
              if (g.to !== g.from) {
                expect(autopilotGestureOk(g, autos), `gesture ${g.from} to ${g.to}`).toBe(true);
              }
            } else
              expect(Math.abs(g.to - g.from), `gesture ${g.from} to ${g.to}`).toBeLessThanOrEqual(
                1.01,
              );
          }
        }
      });
    }
  }
});

describe('an autopilot, on any frame time', () => {
  for (const frameMs of FRAMES) {
    it(`${frameMs} ms frames: gestures down while it plays are absorbed, one up rewinds`, () => {
      const { spans, w, stops } = setup('fly', 0, frameMs);
      // A run that drops gestures (the tunnel), not one of the passage's pilots that hold them.
      const ap = spans.filter((a) => !a.queue).at(-1) as AutopilotSpan;
      w.scrollBy(ap.from);
      w.settle();
      INPUTS['keys']?.(w, 1, w.now);
      w.until(w.now + Math.min(frameMs, 100) * 8);
      for (let i = 0; i < 6; i++) INPUTS['burst']?.(w, 1, w.now + i * 250);
      w.settle();
      expect(w.y, 'it ends where it ends').toBe(ap.to);
      expect(w.gestures.filter((g) => g.to > stopIndex(stops, ap.to) + 0.01)).toEqual([]);

      // Again, and a step up on the way rewinds to the point.
      w.scrollBy(ap.from - w.y);
      w.settle();
      INPUTS['keys']?.(w, 1, w.now);
      w.until(w.now + Math.min(frameMs, 100) * 10 + frameMs);
      expect(w.y).toBeGreaterThan(ap.from);
      INPUTS['keys']?.(w, -1, w.now);
      w.settle();
      expect(w.y, 'rewound to the point').toBe(ap.from);
    });
  }
});

describe('with reduced motion', () => {
  for (const name of ['flick', 'notches', 'keys', 'swipe']) {
    for (const frameMs of [16, 350]) {
      it(`${name}, ${frameMs} ms frames: a cut per stop, down and back up, an autopilot in one cut`, () => {
        const mode = modeOf(name);
        const j = journey(mode);
        const { w, at, nextStop } = setup(mode, 0, frameMs, true);
        w.scrollBy(j.stops[0] ?? 0);
        w.settle();
        for (const dir of [1, -1]) {
          const end = dir > 0 ? j.stops.length - 1 : 0;
          while (at(w.y) !== end) {
            const before = at(w.y);
            w.drawn.length = 0;
            INPUTS[name]?.(w, dir, w.now);
            w.settle();
            expect(at(w.y), `one cut from stop ${before}`).toBe(nextStop(before, dir));
            // Nothing drawn in between: from the stop to the next one.
            expect([...new Set(w.drawn)].filter((y) => at(y) < 0)).toEqual([]);
            // A cut ends at once: the next turn of the wheel comes after a pause, or it would
            // be the tail of this one (createWheelGestures, 180 ms).
            w.until(w.now + 250);
          }
        }
      });
    }
  }
});

describe('what an autopilot gesture may be', () => {
  const spans = [{ from: 12, to: 14 }];
  it('set off from its point, or rewound from inside it', () => {
    expect(autopilotGestureOk({ from: 12, to: 14 }, spans)).toBe(true);
    expect(autopilotGestureOk({ from: 13.4, to: 12 }, spans)).toBe(true);
    expect(autopilotGestureOk({ from: 14, to: 11 }, spans)).toBe(true);
  });
  it('not set off from a stop before its point, nor rewound past it', () => {
    expect(autopilotGestureOk({ from: 10, to: 14 }, spans)).toBe(false);
    expect(autopilotGestureOk({ from: 11, to: 14 }, spans)).toBe(false);
    expect(autopilotGestureOk({ from: 13, to: 10 }, spans)).toBe(false);
    expect(autopilotGestureOk({ from: 16, to: 12 }, spans)).toBe(false);
  });
});
