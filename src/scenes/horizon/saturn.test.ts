import { describe, expect, it } from 'vitest';
import { ringPhase } from '../ship';
import { HORIZON_STOPS, MOUTH_AT, PLANET_END } from './beats';
import {
  CABIN,
  CUT_AT,
  FLAT,
  FLY_OUT,
  flyOut,
  type V3,
  wormDir,
  HULL,
  LIMB,
  SUN,
  project,
  rayAt,
  saturnPose,
  shotAt,
  shipAtProgress,
  norm,
  scale,
  dot,
  fwOf,
  sub,
} from './saturn';

/** The ship where it is in the picture (the tests only ask where it is). */
const shipAt = (p: number, w: number, h: number) => {
  const s = shipAtProgress(p, w, h);
  if (!s) throw new Error(`no ship at ${p}`);
  return s;
};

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
      const first = shipAt(0.194, w, h),
        last = shipAt(0.22, w, h);
      expect(first.x).toBeGreaterThan(last.x);
      expect(last.x).toBeGreaterThan((0.25 * w) / h);
      expect(first.r).toBeGreaterThan(last.r);
    },
  );
});

/** The camera over the whole planet part: the takes, then the turn out of the cabin. */
const camera = (p: number, aspect: number): { pos: V3; fw: V3; shot: number } => {
  if (p >= FLY_OUT) return { ...flyOut(p, aspect), shot: 6 };
  const pose = saturnPose(p, aspect);
  return { pos: pose.pos, fw: fwOf(pose.yaw, pose.pitch), shot: shotAt(p) };
};
/** Saturn's rings, as the shader draws them (shader.ts): from 1.24 to 2.33 radii. */
const RINGS = [1.24, 2.33] as const;

describe('the camera from the first stop to the wormhole', () => {
  it('holds on the cabin at the instruments stop, clear of the cut and of the turn out', () => {
    const cabin = HORIZON_STOPS.filter((p) => shotAt(p) === 5 && p < PLANET_END);
    expect(cabin).toHaveLength(1);
    const stop = cabin[0] ?? 0;
    expect(stop - CABIN).toBeGreaterThan(0.002);
    expect(FLY_OUT - stop).toBeGreaterThan(0.002);
    expect(FLY_OUT).toBeLessThan(PLANET_END);
    for (const aspect of [1.6, 390 / 844]) {
      expect(saturnPose(stop, aspect)).toEqual(saturnPose(CABIN, aspect));
      expect(flyOut(FLY_OUT, aspect).pos).toEqual(saturnPose(CABIN, aspect).pos);
    }
  });

  it.each(SCREENS)(
    'never flies through the planet or the rings, and moves without a jump within a shot, on $name',
    ({ w, h }) => {
      const aspect = w / h;
      const step = 0.0002;
      let last = camera(0, aspect);
      for (let p = step; p <= PLANET_END + 1e-9; p += step) {
        const c = camera(p, aspect);
        const [x, y, z] = c.pos;
        const at = `at ${p.toFixed(4)}`;
        // Outside the squashed globe, with room to spare.
        expect(Math.hypot(x, z, y / FLAT), at).toBeGreaterThan(1.05);
        // Never skimming the ring plane over the rings, nor crossing it through them.
        const r = Math.hypot(x, z);
        if (r > RINGS[0] - 0.05 && r < RINGS[1] + 0.05)
          expect(Math.abs(y), at).toBeGreaterThan(0.02);
        const [lx, ly, lz] = last.pos;
        if (ly * y < 0) {
          const k = ly / (ly - y);
          const rr = Math.hypot(lx + (x - lx) * k, lz + (z - lz) * k);
          expect(rr > RINGS[0] && rr < RINGS[1], at).toBe(false);
        }
        if (c.shot === last.shot) {
          expect(Math.hypot(...sub(c.pos, last.pos)), at).toBeLessThan(c.shot === 6 ? 0.25 : 0.02);
          expect(dot(c.fw, last.fw), at).toBeGreaterThan(0.999);
        }
        last = c;
      }
    },
  );

  it.each(SCREENS)(
    'turns out of the cabin to face the wormhole by its first stop on $name',
    ({ w, h }) => {
      const aspect = w / h;
      const end = flyOut(PLANET_END, aspect);
      expect(end.c).toBe(1);
      // The wormhole is in front of the camera, so it shows from its first stop (controller.ts).
      expect(dot(wormDir(aspect), end.fw)).toBeGreaterThan(0.9);
      // Leaving the cabin, the camera is still on the cabin's heading.
      const start = flyOut(FLY_OUT + 1e-4, aspect);
      const cabin = saturnPose(CABIN, aspect);
      expect(dot(start.fw, fwOf(cabin.yaw, cabin.pitch))).toBeGreaterThan(0.9999);
    },
  );
});

describe('the ship', () => {
  /** The shots where the ship is on screen: not the first, not the hull close-up, not the cabin. */
  const shown = (p: number): boolean =>
    p >= CUT_AT && p <= MOUTH_AT && !(p >= HULL && p < LIMB) && !(p >= CABIN && p < PLANET_END);
  /** Its size on screen, in px, per shot: a speck on the rings, larger at the limb. */
  const SIZE: Record<string, readonly [number, number]> = {
    wide: [16, 32],
    rings: [5, 8],
    limb: [14, 36],
    wormhole: [16, 32],
  };
  const shotName = (p: number): string =>
    p < CUT_AT ? 'wide' : p < LIMB ? 'rings' : p < PLANET_END ? 'limb' : 'wormhole';
  /** Where the ship is drawn on the canvas, in px, y down (controller.ts, drawTraveller). */
  const onCanvas = (p: number, w: number, h: number) => {
    const s = shipAt(p, w, h);
    return { x: w / 2 + s.x * h, y: h / 2 - s.y * h, d: s.r * 2 * h, roll: s.roll };
  };

  it.each([
    ...SCREENS,
    { name: '320x568', w: 320, h: 568 },
    { name: '3840x2160', w: 3840, h: 2160 },
  ])("keeps its size within each shot's bounds on $name", ({ w, h }) => {
    for (let p = 0; p <= MOUTH_AT + 1e-9; p += 0.0005) {
      if (!shown(p)) continue;
      const [lo, hi] = SIZE[shotName(p)] ?? [0, 0];
      const { d } = onCanvas(p, w, h);
      expect(d, `at ${p.toFixed(4)}`).toBeGreaterThanOrEqual(lo - 1e-9);
      expect(d, `at ${p.toFixed(4)}`).toBeLessThanOrEqual(hi + 1e-9);
    }
  });

  it.each(SCREENS)(
    'rests on screen at every stop it is in, and never overshoots between two, on $name',
    ({ w, h }) => {
      const stops = HORIZON_STOPS.filter(shown);
      for (const p of stops) {
        const { x, y, d } = onCanvas(p, w, h);
        expect(x - d / 2, `at ${p}`).toBeGreaterThan(0);
        expect(x + d / 2, `at ${p}`).toBeLessThan(w);
        expect(y - d / 2, `at ${p}`).toBeGreaterThan(0);
        expect(y + d / 2, `at ${p}`).toBeLessThan(h);
      }
      for (let i = 1; i < stops.length; i++) {
        const a = stops[i - 1] ?? 0;
        const b = stops[i] ?? 0;
        if (shotName(a) !== shotName(b)) continue;
        const A = onCanvas(a, w, h);
        const B = onCanvas(b, w, h);
        const len = Math.hypot(B.x - A.x, B.y - A.y);
        for (let k = 1; k < 10; k++) {
          const m = onCanvas(a + ((b - a) * k) / 10, w, h);
          // On the way from one mark to the next, never past either.
          const t = len ? ((m.x - A.x) * (B.x - A.x) + (m.y - A.y) * (B.y - A.y)) / len ** 2 : 0;
          expect(t).toBeGreaterThanOrEqual(-1e-9);
          expect(t).toBeLessThanOrEqual(1 + 1e-9);
        }
      }
    },
  );

  it('is not in the first take, the planet from afar', () => {
    for (let p = 0; p < CUT_AT; p += 0.0005) expect(shipAtProgress(p, 1440, 900)).toBeNull();
  });

  it.each(SCREENS)('points its bow the way it moves past the planet on $name', ({ w, h }) => {
    // ship.ts draws the bow up at roll 0 and turns it clockwise on the canvas (y down). The way
    // it moves is the one seen against the planet: the ship a moment later, in this moment's
    // view. Up to the cabin the camera is the takes' (saturnPose); the rings' take, a speck on
    // a pan, keeps its own line within 12 degrees, the limb's follows it exactly.
    for (let p = CUT_AT; p < CABIN; p += 0.0005) {
      if (!shown(p) || !shown(p + 1e-4) || shotName(p) !== shotName(p + 1e-4)) continue;
      const a = shipAt(p, w, h);
      const b = shipAt(p + 1e-4, w, h);
      const seen = project(saturnPose(p, w / h), rayAt(saturnPose(p + 1e-4, w / h), b.x, b.y));
      const dx = seen.x - a.x;
      const dy = seen.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;
      const bow = [Math.sin(a.roll), Math.cos(a.roll)] as const;
      expect((bow[0] * dx + bow[1] * dy) / len, `at ${p.toFixed(4)}`).toBeGreaterThan(
        shotName(p) === 'limb' ? 0.999 : 0.97,
      );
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
