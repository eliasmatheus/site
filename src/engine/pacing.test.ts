import { describe, expect, it } from 'vitest';
import {
  BEAT_MS,
  autopilotFrom,
  autopilotMs,
  createWheelGestures,
  crossedStop,
  glideAt,
  glideMs,
  stopFor,
  stopIndex,
  stopY,
} from './pacing';

const stops = [1000, 1300, 1600, 1900];

describe('stopFor', () => {
  it('moves one stop per gesture inside the journey, however big the scroll', () => {
    expect(stopFor(stops, 1000, 40)).toBe(1300);
    expect(stopFor(stops, 1300, 5000)).toBe(1600);
    expect(stopFor(stops, 1600, -900)).toBe(1300);
  });

  it('lands on the next stop from between two stops', () => {
    expect(stopFor(stops, 1450, 10)).toBe(1600);
    expect(stopFor(stops, 1450, -10)).toBe(1300);
  });

  it('lets the browser scroll out past the ends', () => {
    expect(stopFor(stops, 1900, 100)).toBeUndefined();
    expect(stopFor(stops, 1000, -100)).toBeUndefined();
  });

  it('catches a scroll that would jump into or across the stops', () => {
    expect(stopFor(stops, 900, 50)).toBeUndefined();
    expect(stopFor(stops, 900, 150)).toBe(1000);
    expect(stopFor(stops, 800, 3000)).toBe(1000);
    expect(stopFor(stops, 2100, -400)).toBe(1900);
  });

  it('does nothing without a delta or without stops', () => {
    expect(stopFor(stops, 1300, 0)).toBeUndefined();
    expect(stopFor([], 1300, 100)).toBeUndefined();
  });
});

describe('crossedStop', () => {
  it('finds the first stop a native scroll passed, in its direction', () => {
    expect(crossedStop(stops, 700, 1450)).toBe(1000);
    expect(crossedStop(stops, 1310, 1700)).toBe(1600);
    expect(crossedStop(stops, 2400, 1500)).toBe(1900);
    expect(crossedStop(stops, 1000, 1200)).toBeUndefined();
  });
});

describe('stop units', () => {
  it('counts stops, not pixels, so uneven gaps still read as one step each', () => {
    const uneven = [0, 100, 1100, 1200];
    expect(stopIndex(uneven, 50)).toBe(0.5);
    expect(stopIndex(uneven, 600)).toBe(1.5);
    for (const s of [0, 0.25, 1, 1.5, 2.9, 3]) expect(stopIndex(uneven, stopY(uneven, s))).toBe(s);
  });

  it('goes on outside the run, so a glide in from the landing has a length', () => {
    const uneven = [1000, 1100, 2100, 2200];
    expect(stopIndex(uneven, 400)).toBe(-6);
    expect(stopIndex(uneven, 2250)).toBe(3.5);
    for (const s of [-6, -0.5, 3.5]) expect(stopIndex(uneven, stopY(uneven, s))).toBeCloseTo(s);
  });
});

describe('glide', () => {
  it('takes the same time for every step, a short floor for a hop', () => {
    expect(glideMs(1)).toBe(BEAT_MS);
    expect(glideMs(-2)).toBe(2 * BEAT_MS);
    expect(glideMs(0.05)).toBe(300);
  });

  it('eases from rest to rest, and never overshoots the stop', () => {
    expect(glideAt(2, 0, 3, 1000, 0).at).toBe(2);
    expect(glideAt(2, 0, 3, 1000, 500).at).toBeCloseTo(2.5);
    expect(glideAt(2, 0, 3, 1000, 1000)).toEqual({ at: 3, speed: 0 });
    for (const speed of [0, 0.001, 0.01, 1]) {
      let last = 2;
      for (let t = 0; t <= 1000; t += 25) {
        const { at } = glideAt(2, speed, 3, 1000, t);
        expect(at).toBeGreaterThanOrEqual(last - 1e-9);
        expect(at).toBeLessThanOrEqual(3 + 1e-9);
        last = at;
      }
    }
  });

  it('keeps its speed when a gesture extends it mid-way', () => {
    const mid = glideAt(2, 0, 3, 1000, 500);
    const extended = glideAt(mid.at, mid.speed, 4, 1500, 0);
    expect(extended.at).toBeCloseTo(mid.at);
    expect(extended.speed).toBeCloseTo(mid.speed);
  });
});

describe('wheel gestures', () => {
  it('reads a trackpad flick and its momentum tail as one gesture', () => {
    const fresh = createWheelGestures();
    const deltas = [8, 30, 60, 55, 40, 30, 22, 15, 10, 6, 4, 2, 1];
    const starts = deltas.map((d, i) => fresh(d, i * 16));
    expect(starts.filter(Boolean)).toHaveLength(1);
  });

  it('reads the ramp of a flick, as the fingers speed up, as the same gesture', () => {
    const fresh = createWheelGestures();
    const deltas = [2, 3, 10, 25, 48, 105, 200, 320, 300, 260, 180, 120, 80, 40, 20, 10, 5, 2];
    expect(deltas.map((d, i) => fresh(d, i * 16)).filter(Boolean)).toHaveLength(1);
  });

  it('reads a wheel kept turning, or a slow steady drag, as one gesture', () => {
    const fresh = createWheelGestures();
    const turns = Array.from({ length: 80 }, (_, i) => fresh(100, i * 40));
    expect(turns.filter(Boolean)).toHaveLength(1);
  });

  it('starts a new gesture after a pause, a flip or a fresh push over the tail', () => {
    const fresh = createWheelGestures();
    expect(fresh(50, 0)).toBe(true);
    expect(fresh(40, 16)).toBe(false);
    expect(fresh(30, 400)).toBe(true);
    expect(fresh(-30, 416)).toBe(true);
    const tail = createWheelGestures();
    [40, 20, 10, 6, 4].forEach((d, i) => tail(d, i * 16));
    expect(tail(40, 96)).toBe(true);
  });
});

describe('autopilot', () => {
  const span = { from: 1300, to: 1900, ms: 5000 };

  it('goes off from its point of no return, or past it short of its end', () => {
    expect(autopilotFrom([span], 1300)).toBe(span);
    expect(autopilotFrom([span], 1301)).toBe(span);
    expect(autopilotFrom([span], 1600)).toBe(span);
    expect(autopilotFrom([span], 1000)).toBeUndefined();
    expect(autopilotFrom([span], 1900)).toBeUndefined();
    expect(autopilotFrom([], 1300)).toBeUndefined();
  });

  it('plays the whole span in its own time, and only what is left of it', () => {
    expect(autopilotMs(stops, span, 1)).toBe(5000);
    expect(autopilotMs(stops, span, 2)).toBe(2500);
    expect(autopilotMs(stops, span, 2.5)).toBe(1250);
  });

  it('adds a beat a step for the way to the point', () => {
    expect(autopilotMs(stops, span, 0.5)).toBe(BEAT_MS / 2 + 5000);
  });
});
