import { describe, expect, it } from 'vitest';
import {
  activeIndex,
  autopilotSpans,
  beatAt,
  cameraAt,
  createTimeline,
  ease,
  journeyProgress,
  locate,
  sceneProgress,
  scrollFor,
  scrollForScene,
  stopPositions,
} from './timeline';

// a: one beat. b: three, the first one a little into the scene and the last before its end.
// c: two, from its start to its end.
const scenes = [
  { id: 'a', stops: [0], x: 0, y: 0 },
  { id: 'b', stops: [0.2, 0.5, 0.8], x: 400, y: -100 },
  { id: 'c', stops: [0, 1], x: -200, y: 50 },
];
const tl = createTimeline(scenes, { step: 1000, zStep: 3000 });

describe('createTimeline', () => {
  it('lays every stop one step apart, across scenes too', () => {
    expect(tl.first).toEqual([0, 1, 4]);
    expect(tl.starts).toEqual([0, 1000, 4000]);
    expect(tl.count).toBe(6);
    expect(tl.length).toBe(5000);
    expect(stopPositions(tl)).toEqual([0, 1000, 2000, 3000, 4000, 5000]);
  });

  it('refuses an empty journey, a scene without stops and stops out of order', () => {
    expect(() => createTimeline([])).toThrow();
    expect(() => createTimeline([{ id: 'x', stops: [], x: 0, y: 0 }])).toThrow();
    expect(() => createTimeline([{ id: 'x', stops: [0.5, 0.2], x: 0, y: 0 }])).toThrow();
    expect(() => createTimeline([{ id: 'x', stops: [0, 1.2], x: 0, y: 0 }])).toThrow();
  });
});

describe('locate', () => {
  it('rests on a scene between its stops', () => {
    expect(locate(tl, 1000)).toEqual({ f: 1, index: 1, progress: 0.2, travelling: false });
    expect(locate(tl, 1500)).toEqual({ f: 1, index: 1, progress: 0.35, travelling: false });
    expect(locate(tl, 3000)).toMatchObject({ f: 1, index: 1, progress: 0.8, travelling: false });
  });

  it('flies from a scene last stop to the next one first, with easing', () => {
    const mid = locate(tl, 3500);
    expect(mid.travelling).toBe(true);
    expect(mid.index).toBe(1);
    expect(mid.f).toBeCloseTo(1.5);
    expect(locate(tl, 3250).f).toBeCloseTo(1 + ease(0.25));
    expect(locate(tl, 3999.999).f).toBeCloseTo(2, 3);
    expect(locate(tl, 4000)).toMatchObject({ f: 2, index: 2, progress: 0, travelling: false });
  });

  it('rests on a stop the scroll lands on within a pixel (a fractional journey start)', () => {
    expect(locate(tl, 3999.56)).toMatchObject({ f: 2, index: 2, progress: 0, travelling: false });
    expect(locate(tl, 4000.4)).toMatchObject({ f: 2, travelling: false });
    expect(locate(tl, 3998).travelling).toBe(true);
  });

  it('clamps before the start and after the end', () => {
    expect(locate(tl, -300)).toMatchObject({ f: 0, index: 0, travelling: false });
    expect(locate(tl, 99999)).toMatchObject({ f: 2, index: 2, progress: 1, travelling: false });
  });

  it('is monotonic', () => {
    let last = -1;
    for (let y = 0; y <= tl.length; y += 37) {
      const f = locate(tl, y).f;
      expect(f).toBeGreaterThanOrEqual(last);
      last = f;
    }
  });
});

describe('progress', () => {
  it('plays what is left of a scene in the first half of the flight out', () => {
    expect(sceneProgress(tl, 3000, 1)).toBeCloseTo(0.8);
    expect(sceneProgress(tl, 3250, 1)).toBeCloseTo(0.9);
    expect(sceneProgress(tl, 3500, 1)).toBe(1);
    expect(sceneProgress(tl, 3900, 1)).toBe(1);
  });

  it('plays what comes before the first stop in the second half of the flight in', () => {
    expect(sceneProgress(tl, 0, 1)).toBe(0);
    expect(sceneProgress(tl, 500, 1)).toBe(0);
    expect(sceneProgress(tl, 750, 1)).toBeCloseTo(0.1);
    expect(sceneProgress(tl, 1000, 1)).toBeCloseTo(0.2);
  });

  it('gives every scene its own progress, and only moves forward with the scroll', () => {
    expect(sceneProgress(tl, 2000, 0)).toBe(1);
    expect(sceneProgress(tl, 2000, 2)).toBe(0);
    expect(sceneProgress(tl, 2000, 9)).toBe(0);
    scenes.forEach((_, j) => {
      let last = -1;
      for (let y = -500; y <= tl.length + 500; y += 41) {
        const p = sceneProgress(tl, y, j);
        expect(p).toBeGreaterThanOrEqual(last);
        last = p;
      }
    });
  });

  it('finds the scroll for any point of a scene', () => {
    for (const [j, p] of [
      [1, 0.1],
      [1, 0.2],
      [1, 0.42],
      [1, 0.8],
      [1, 0.95],
      [2, 0.3],
      [2, 1],
    ] as const) {
      expect(sceneProgress(tl, scrollFor(tl, j, p), j)).toBeCloseTo(p);
      expect(activeIndex(locate(tl, scrollFor(tl, j, p)).f)).toBe(j);
    }
  });
});

describe('active scene and journey', () => {
  it('switches the active scene halfway through a flight', () => {
    expect(activeIndex(locate(tl, 3400).f)).toBe(1);
    expect(activeIndex(locate(tl, 3600).f)).toBe(2);
  });

  it('reports journey progress in beats, for the header bar', () => {
    expect(journeyProgress(tl, 0)).toBe(0);
    expect(journeyProgress(tl, 2500)).toBe(0.5);
    expect(journeyProgress(tl, 5000)).toBe(1);
    expect(beatAt(tl, 1500)).toBe(1.5);
  });

  it('maps anchors to the first stop of each scene', () => {
    expect(scrollForScene(tl, 1)).toBe(1000);
    expect(locate(tl, scrollForScene(tl, 2)).index).toBe(2);
  });
});

describe('camera', () => {
  it('sits on each scene and interpolates between them', () => {
    expect(cameraAt(tl, 1)).toEqual({ x: 400, y: -100, z: 3000 });
    expect(cameraAt(tl, 0.5)).toEqual({ x: 200, y: -50, z: 1500 });
    expect(cameraAt(tl, 2)).toEqual({ x: -200, y: 50, z: 6000 });
  });
});

describe('autopilot', () => {
  it('places each autopilot at its stops, in scroll px', () => {
    const tl = createTimeline(
      scenes.map((s) =>
        s.id === 'b' ? { ...s, autopilot: [{ from: 0.2, to: 0.8, ms: 5000 }] } : s,
      ),
    );
    expect(autopilotSpans(tl)).toEqual([{ from: 1000, to: 3000, ms: 5000 }]);
  });

  it('keeps how each one takes gestures, placed below the landing', () => {
    const tl = createTimeline(
      scenes.map((s) =>
        s.id === 'b'
          ? { ...s, autopilot: [{ from: 0.2, to: 0.8, ms: 1400, back: true, queue: true }] }
          : s,
      ),
    );
    expect(autopilotSpans(tl, 250.4)).toEqual([
      { from: 1250, to: 3250, ms: 1400, back: true, queue: true },
    ]);
  });

  it('runs only from a stop of the scene to a later one', () => {
    const bad =
      (from: number, to: number, ms = 5000) =>
      () =>
        createTimeline([
          { id: 'b', stops: [0.2, 0.5, 0.8], x: 0, y: 0, autopilot: [{ from, to, ms }] },
        ]);
    expect(bad(0.3, 0.8)).toThrow();
    expect(bad(0.5, 0.2)).toThrow();
    expect(bad(0.5, 0.5)).toThrow();
    expect(bad(0.2, 0.5, 0)).toThrow();
    expect(bad(0.2, 0.5)).not.toThrow();
  });
});
