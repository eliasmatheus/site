import { describe, expect, it } from 'vitest';
import { ringPhase } from '../ship';
import { HORIZON_STOPS } from './beats';
import {
  CABIN,
  CUT_AT,
  HULL,
  LIMB,
  SUN,
  project,
  saturnPose,
  shotAt,
  shipAtProgress,
  norm,
  scale,
  dot,
  fwOf,
  sub,
} from './saturn';

const SCREENS = [
  { name: '1440x900', w: 1440, h: 900 },
  { name: '1280x720', w: 1280, h: 720 },
  { name: '390x844', w: 390, h: 844 },
  { name: '375x667', w: 375, h: 667 },
] as const;

describe('Saturn edit', () => {
  it('keeps each take on its own stops, away from the cuts', () => {
    const stops = HORIZON_STOPS.filter((p) => p < 0.25);
    expect(stops.map(shotAt)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5]);
    for (const p of stops)
      for (const cut of [CUT_AT, HULL, LIMB, CABIN])
        expect(Math.abs(p - cut)).toBeGreaterThan(0.002);
  });
  it('matches the first frame and pans the sun to the left edge', () => {
    const aspect = 16 / 9;
    const start = project(saturnPose(0, aspect), SUN);
    expect(start.x / aspect + 0.5).toBeCloseTo(690 / 1280, 3);
    expect(0.5 - start.y).toBeCloseTo(148 / 720, 3);
    expect(project(saturnPose(0.078, aspect), SUN).x / aspect + 0.5).toBeCloseTo(0.04, 1);
  });
  it.each(SCREENS)(
    'pans left across the planet and holds the limb ship on the right on $name',
    ({ w, h }) => {
      const center = (p: number) => {
        const pose = saturnPose(p, w / h);
        return project(pose, norm(scale(pose.pos, -1))).x;
      };
      expect(center(0)).toBeGreaterThan(center(0.04));
      expect(center(0.04)).toBeGreaterThan(center(0.078));
      expect(center(0.09)).toBeGreaterThan(center(0.146));
      const first = shipAtProgress(0.194, w, h),
        last = shipAtProgress(0.22, w, h);
      expect(first.x).toBeGreaterThan(last.x);
      expect(last.x).toBeGreaterThan((0.25 * w) / h);
      expect(first.r).toBeGreaterThan(last.r);
    },
  );
  it.each(SCREENS)(
    'stays outside the planet with continuous aim within each shot on $name',
    ({ w, h }) => {
      for (let i = 1; i <= 450; i++) {
        const p = i * 0.0005;
        const c = saturnPose(p, w / h),
          last = saturnPose(p - 0.0005, w / h);
        expect(Math.hypot(...c.pos)).toBeGreaterThan(1.3);
        if (shotAt(p) !== shotAt(p - 0.0005)) continue;
        expect(Math.hypot(...sub(c.pos, last.pos))).toBeLessThan(0.02);
        expect(dot(fwOf(c.yaw, c.pitch), fwOf(last.yaw, last.pitch))).toBeGreaterThan(0.999);
      }
    },
  );
  it.each(SCREENS)('aligns the bow to each projected track on $name', ({ w, h }) => {
    for (const p of [0, 0.04, 0.078, 0.09, 0.118, 0.146, 0.194, 0.22, 0.25, 0.285]) {
      const a = shipAtProgress(p, w, h),
        b = shipAtProgress(p + 0.0001, w, h);
      expect(a.roll).toBeCloseTo(Math.atan2(b.x - a.x, b.y - a.y), 6);
    }
  });
});
describe('the ring turning', () => {
  it('is the same phase for the same frame time, in every scene, once every 40 s', () => {
    expect(ringPhase(12_345)).toBeCloseTo(ringPhase(12_345 + 40_000), 6);
    expect(ringPhase(10_000)).toBeCloseTo(Math.PI / 2, 6);
  });

  it('holds still with reduced motion', () => {
    expect(ringPhase(0, true)).toBe(ringPhase(30_000, true));
  });
});
