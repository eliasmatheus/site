import { describe, expect, it } from 'vitest';
import { EDGE } from './stops';
import { CATCH_UP_MS, TOWER, WALK_M, WALK_TURN, catchUp, walkPose } from './walk';

const REST = 0.85;
const ps = Array.from({ length: 201 }, (_, i) => i / 200);

describe('the walk to the tower', () => {
  it('heads into the painting and a little right, where the tower stands', () => {
    // Forward is (sin, cos): away from the camera (-z), to the right (+x), mostly ahead.
    expect(Math.cos(TOWER)).toBeLessThan(-0.95);
    expect(Math.sin(TOWER)).toBeGreaterThan(0.1);
    expect(Math.sin(TOWER)).toBeLessThan(0.3);
  });

  it('starts on his spot, as he stood, and ends at the lip facing the tower', () => {
    const start = walkPose(0, REST);
    expect(start).toMatchObject({ ry: REST, dist: 0, stride: 0 });
    expect(Math.hypot(start.dx, start.dz)).toBe(0);
    const end = walkPose(1, REST);
    expect(Math.cos(end.ry - TOWER)).toBeCloseTo(1, 6);
    expect(end.dist).toBeCloseTo(WALK_M, 6);
    expect(Math.hypot(end.dx, end.dz)).toBeCloseTo(WALK_M, 6);
  });

  it('turns first, then walks: he does not move until he faces the tower', () => {
    for (const p of ps.filter((v) => v <= WALK_TURN)) {
      expect(walkPose(p, REST).dist).toBe(0);
    }
    expect(Math.cos(walkPose(WALK_TURN, REST).ry - TOWER)).toBeCloseTo(1, 6);
  });

  it('always walks the way he faces, never backwards or sideways', () => {
    for (let i = 1; i < ps.length; i++) {
      const a = walkPose(ps[i - 1] ?? 0, REST);
      const b = walkPose(ps[i] ?? 0, REST);
      const mx = b.dx - a.dx;
      const mz = b.dz - a.dz;
      const step = Math.hypot(mx, mz);
      if (step < 1e-9) continue;
      // The step lies along his forward (sin ry, cos ry).
      const along = (mx * Math.sin(b.ry) + mz * Math.cos(b.ry)) / step;
      expect(along).toBeGreaterThan(0.999);
    }
  });

  it('turns the short way round, from however the visitor turned him', () => {
    for (const rest of [REST, REST + 1.2, REST - 1.5, -2.5]) {
      const end = walkPose(1, rest);
      expect(Math.abs(end.ry - rest)).toBeLessThanOrEqual(Math.PI + 1e-9);
    }
  });

  it('is the same pose on the way back: the progress alone sets it', () => {
    expect(walkPose(0.6, REST)).toEqual(walkPose(0.6, REST));
    expect(walkPose(0.6, REST).dist).toBeGreaterThan(walkPose(0.4, REST).dist);
  });
});

describe('catching up with the scroll', () => {
  it('turns at the autopilot pace from the plate pose and stops where the scroll is', () => {
    // From his first pose, the turn (WALK_TURN of the walk to the lip) takes about a second.
    expect(catchUp(0, EDGE, CATCH_UP_MS * WALK_TURN)).toBeCloseTo(WALK_TURN * EDGE, 6);
    expect(catchUp(0, 0.2, CATCH_UP_MS)).toBe(0.2);
    expect(catchUp(0.2, 0.2, 16)).toBe(0.2);
  });

  it('plays nothing late past the lip: there he is where the scroll is', () => {
    expect(catchUp(0, 1, CATCH_UP_MS)).toBe(1);
    expect(catchUp(EDGE * 0.9, 0.6, CATCH_UP_MS * 0.2)).toBe(0.6);
  });

  it('never steps back', () => {
    expect(catchUp(0.1, EDGE, -50)).toBe(0.1);
  });
});
