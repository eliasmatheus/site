import { describe, expect, it } from 'vitest';
import {
  fadeTrail,
  FADE_PER_SECOND,
  easeToward,
  lightKey,
  pushPoint,
  TRAIL_SIZE,
  wanderer,
  type TrailPoint,
  visibleSpots,
} from './trail';

describe('pushPoint', () => {
  it('puts the newest point first and keeps the trail bounded', () => {
    const trail: TrailPoint[] = [];
    for (let i = 0; i < TRAIL_SIZE + 5; i++) pushPoint(trail, { x: i, y: 0, s: 1 });
    expect(trail).toHaveLength(TRAIL_SIZE);
    expect(trail[0]?.x).toBe(TRAIL_SIZE + 4);
  });
});

describe('fadeTrail', () => {
  it('fades a fresh point out in 1 / FADE_PER_SECOND seconds and never below zero', () => {
    const trail = [{ x: 0, y: 0, s: 1 }];
    fadeTrail(trail, 1);
    expect(trail[0]?.s).toBeCloseTo(1 - FADE_PER_SECOND);
    fadeTrail(trail, 10);
    expect(trail[0]?.s).toBe(0);
  });
});

describe('easeToward', () => {
  it('approaches the target steadily and never passes it', () => {
    let v = 0;
    const seen: number[] = [];
    for (let i = 0; i < 300; i++) {
      v = easeToward(v, 0.6, 1 / 60, 1.2);
      seen.push(v);
    }
    // Monotonic: a light driven by this never blinks.
    expect(seen.every((x, i) => i === 0 || x >= (seen[i - 1] ?? 0))).toBe(true);
    expect(v).toBeLessThanOrEqual(0.6);
    expect(v).toBeGreaterThan(0.55);
  });
});

describe('wanderer', () => {
  it('stays inside the screen', () => {
    for (let t = 0; t < 600; t += 7) {
      const { x, y } = wanderer(t, 390, 844);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(390);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(844);
    }
  });
});

describe('visibleSpots', () => {
  it('keeps only the points still lit', () => {
    const spots = visibleSpots([
      { x: 100, y: 50, s: 1 },
      { x: 0, y: 0, s: 0 },
    ]);
    expect(spots).toEqual([{ x: 100, y: 50, s: 1 }]);
  });
});

describe('lightKey', () => {
  it('is empty when nothing is lit, so a dark sky is drawn once', () => {
    expect(lightKey([], 120)).toBe('');
  });

  it('changes when a spot moves or fades, or the view pans', () => {
    const spot = { x: 100, y: 50, s: 1 };
    const key = lightKey([spot], 400);
    expect(lightKey([{ ...spot }], 400)).toBe(key);
    expect(lightKey([{ ...spot, x: 101 }], 400)).not.toBe(key);
    expect(lightKey([{ ...spot, s: 0.9 }], 400)).not.toBe(key);
    expect(lightKey([spot], 400.2)).not.toBe(key);
  });

  it('ignores changes too small to see', () => {
    const key = lightKey([{ x: 100, y: 50, s: 1 }], 400);
    expect(lightKey([{ x: 100.3, y: 49.8, s: 0.998 }], 400.01)).toBe(key);
  });
});
