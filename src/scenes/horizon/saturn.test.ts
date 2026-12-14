import { describe, expect, it } from 'vitest';
import { ringPhase } from '../ship';
import { HORIZON_STOPS } from './beats';
import {
  add,
  basis,
  CLOSE_AT,
  CUT_AT,
  dot,
  exposureFloor,
  FLAT,
  fwOf,
  norm,
  project,
  rayAt,
  saturnPose,
  scale,
  shipAtProgress,
  sub,
  SUN,
  UNDER_AT,
  type Pose,
} from './saturn';

const SCREENS = [
  { name: '1440x900', w: 1440, h: 900 },
  { name: '1280x720', w: 1280, h: 720 },
  { name: '390x844', w: 390, h: 844 },
  { name: '375x667', w: 375, h: 667 },
] as const;

/** Screen units to CSS px. */
const css = (s: { w: number; h: number }, x: number, y: number) => ({
  X: s.w / 2 + x * s.h,
  Y: s.h / 2 - y * s.h,
});

/**
 * Where the ring plane's circle of radius r crosses column x on screen (screen units), from the
 * top: the rays hit the plane y = 0 at that distance from the pole.
 */
const crossings = (c: Pose, x: number, r: number): number[] => {
  const f = (y: number): number => {
    const d = rayAt(c, x, y);
    const t = -c.pos[1] / d[1];
    return t > 0 ? Math.hypot(c.pos[0] + d[0] * t, c.pos[2] + d[2] * t) - r : NaN;
  };
  const ys: number[] = [];
  const N = 1000;
  let prev = f(0.5);
  for (let j = 1; j <= N; j++) {
    const y = 0.5 - j / N;
    const v = f(y);
    if (!Number.isNaN(prev) && !Number.isNaN(v) && Math.sign(prev) !== Math.sign(v)) {
      let lo = y + 1 / N;
      let hi = y;
      for (let k = 0; k < 40; k++) {
        const m = (lo + hi) / 2;
        if (Math.sign(f(m)) === Math.sign(f(lo))) lo = m;
        else hi = m;
      }
      ys.push((lo + hi) / 2);
    }
    prev = v;
  }
  return ys;
};
const nearest = (ys: number[], y0: number): number =>
  ys.reduce((b, v) => (Math.abs(v - y0) < Math.abs(b - y0) ? v : b), Infinity);
/** The Cassini Division, the dark line the cut is made on. */
const DIVISION = 1.935;

/** The planet's limb on screen: its center and horizontal half width (sampled). */
const limb = (c: Pose) => {
  const sp = [c.pos[0], c.pos[1] / FLAT, c.pos[2]] as [number, number, number];
  const ds = Math.hypot(...sp);
  const center = scale(sp, 1 / (ds * ds));
  const rad = Math.sqrt(1 - 1 / (ds * ds));
  const n = norm(sp);
  const a = norm([n[2], 0, -n[0]]);
  const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]] as [
    number,
    number,
    number,
  ];
  let lo = Infinity;
  let hi = -Infinity;
  let top = -Infinity;
  let bottom = Infinity;
  for (let i = 0; i < 720; i++) {
    const t = (i / 720) * Math.PI * 2;
    const q = add(center, add(scale(a, rad * Math.cos(t)), scale(b, rad * Math.sin(t))));
    const s = project(c, sub([q[0], q[1] * FLAT, q[2]], c.pos));
    lo = Math.min(lo, s.x);
    hi = Math.max(hi, s.x);
    top = Math.max(top, s.y);
    bottom = Math.min(bottom, s.y);
  }
  return { half: (hi - lo) / 2, top, bottom };
};

describe('06, the planet against the light', () => {
  const MARKS = {
    wide: [
      [0, 1040, 450, 229],
      [0.04, 1020, 450, 250],
      [0.099, 760, 450, 279],
    ],
    tall: [
      [0, 195, 260, 130],
      [0.04, 195, 260, 144],
      [0.099, 195, 270, 158],
    ],
  } as const;

  it.each(SCREENS)('on $name, frames the planet and the Sun where the plan puts them', (s) => {
    const tall = s.w / s.h < 0.8;
    const [W, H] = tall ? [390, 844] : [1440, 900];
    const k = tall
      ? Math.min(s.w / 390, s.h / 844)
      : Math.min(s.w / 1440, Math.min(s.h, s.w / 2.39) / 602);
    for (const [p, X, Y, R] of tall ? MARKS.tall : MARKS.wide) {
      const c = saturnPose(p, s.w / s.h);
      const at = project(c, norm(scale(c.pos, -1)));
      const pc = css(s, at.x, at.y);
      // Within 2% of each dimension, the radius within 2%.
      expect(Math.abs(pc.X - (X / W) * s.w), `${p} x`).toBeLessThan(0.02 * s.w);
      expect(Math.abs(pc.Y - (Y / H) * s.h), `${p} y`).toBeLessThan(0.02 * s.h);
      expect(limb(c).half * s.h, `${p} radius`).toBeCloseTo(R * k, -1);
      expect(Math.abs(limb(c).half * s.h - R * k) / (R * k)).toBeLessThan(0.02);
      // The Sun just past the limb at ten o'clock.
      const sun = project(c, SUN);
      const angle = (Math.atan2(sun.y - at.y, sun.x - at.x) * 180) / Math.PI;
      expect(Math.abs(angle - 150), `${p} sun angle`).toBeLessThan(2);
    }
  });

  it('holds the whole disk between the bars at 0.099 on 1440 x 900', () => {
    const c = saturnPose(0.099, 1.6);
    const l = limb(c);
    expect(450 - l.top * 900).toBeGreaterThan(149);
    expect(450 - l.bottom * 900).toBeLessThan(751);
  });
});

describe('06 to 07, the cut on the ring', () => {
  const EPS = 1e-6;
  it.each(SCREENS)('on $name, keeps the aim, the roll and the lens across it', (s) => {
    const a = saturnPose(CUT_AT - EPS, s.w / s.h);
    const b = saturnPose(CUT_AT, s.w / s.h);
    const fa = fwOf(a.yaw, a.pitch);
    const fb = fwOf(b.yaw, b.pitch);
    expect(dot(fa, fb)).toBeGreaterThan(1 - 1e-9);
    expect(dot(basis(fa, a.roll).up, basis(fb, b.roll).up)).toBeGreaterThan(1 - 1e-9);
    expect(b.fov).toBeCloseTo(a.fov, 6);
    // Only the place the camera stands changes: every star is where it was.
    expect(Math.hypot(...sub(a.pos, b.pos))).toBeGreaterThan(0.1);
  });

  it.each(SCREENS)(
    'on $name, the division is the same line on both sides, within 8 px, and keeps moving',
    (s) => {
      const aspect = s.w / s.h;
      const before = saturnPose(CUT_AT - EPS, aspect);
      const after = saturnPose(CUT_AT, aspect);
      for (const fx of [0.25, 0.5, 0.75]) {
        const x = (fx - 0.5) * aspect;
        const y0 = nearest(crossings(before, x, DIVISION), 0);
        const y1 = nearest(crossings(after, x, DIVISION), y0);
        expect(Math.abs(y1 - y0) * s.h, `${fx} W`).toBeLessThan(8);
      }
      // Extrapolated from either side at its own speed, the line meets itself at the cut.
      const d = 0.001;
      const yb = nearest(crossings(saturnPose(CUT_AT - d, aspect), 0, DIVISION), 0);
      const ya = nearest(crossings(saturnPose(CUT_AT + d, aspect), 0, DIVISION), 0);
      const yc0 = nearest(crossings(before, 0, DIVISION), 0);
      const yc1 = nearest(crossings(after, 0, DIVISION), 0);
      const vb = (yc0 - yb) / d;
      const va = (ya - yc1) / d;
      // The same way up, at about the same rate.
      expect(vb).toBeGreaterThan(0);
      expect(va).toBeGreaterThan(0);
      expect(Math.abs(yc0 + vb * d - (yc1 + va * d)) * s.h).toBeLessThan(8);
      // Through the middle at 0.49 of the height, rising 12° to the right (within 2°).
      expect(0.5 - yc1).toBeCloseTo(0.49, 2);
      const yl = nearest(crossings(after, -0.25 * aspect, DIVISION), yc1);
      const yr = nearest(crossings(after, 0.25 * aspect, DIVISION), yc1);
      const tilt = (Math.atan2(yr - yl, 0.5 * aspect) * 180) / Math.PI;
      expect(Math.abs(tilt - 12)).toBeLessThan(2);
    },
  );

  it.each(SCREENS)('on $name, the band runs edge to edge over more than half the picture', (s) => {
    const aspect = s.w / s.h;
    const c = saturnPose(CUT_AT, aspect);
    // The picture between the bars (all of it upright).
    const useful = aspect < 0.8 ? 1 : Math.min(1, aspect / 2.39);
    /** The share of a column's picture the B and A rings cover. */
    const cover = (fx: number): number => {
      const x = (fx - 0.5) * aspect;
      let n = 0;
      const N = 400;
      for (let j = 0; j < N; j++) {
        const y = useful * ((j + 0.5) / N - 0.5);
        const d = rayAt(c, x, y);
        const t = -c.pos[1] / d[1];
        const r = t > 0 ? Math.hypot(c.pos[0] + d[0] * t, c.pos[2] + d[2] * t) : 0;
        if (r > 1.53 && r < 2.27) n++;
      }
      return n / N;
    };
    expect(cover(0.5)).toBeGreaterThan(0.55);
    expect(cover(0.02)).toBeGreaterThan(0.2);
    expect(cover(0.98)).toBeGreaterThan(0.2);
  });

  it('keeps some stars up through the cut', () => {
    for (let p = 0.12; p <= 0.144; p += 0.001) expect(exposureFloor(p)).toBeCloseTo(0.18, 6);
    expect(exposureFloor(0.1)).toBe(0);
    expect(exposureFloor(0.16)).toBe(0);
  });
});

describe('the camera between the stops', () => {
  it.each(SCREENS)('on $name, moves without a jump anywhere but the cut', (s) => {
    const aspect = s.w / s.h;
    let last = saturnPose(0, aspect);
    for (let p = 0.0005; p <= UNDER_AT + 0.002; p += 0.0005) {
      const c = saturnPose(p, aspect);
      if (Math.abs(p - CUT_AT) > 0.0006) {
        expect(Math.hypot(...sub(c.pos, last.pos)), `at ${p.toFixed(4)}`).toBeLessThan(0.15);
        expect(dot(fwOf(c.yaw, c.pitch), fwOf(last.yaw, last.pitch))).toBeGreaterThan(0.995);
      }
      last = c;
    }
  });

  it.each(SCREENS)('on $name, never flies through the planet or the rings', (s) => {
    const aspect = s.w / s.h;
    let last = saturnPose(CLOSE_AT, aspect);
    for (let p = CLOSE_AT; p <= UNDER_AT; p += 0.0002) {
      const c = saturnPose(p, aspect);
      expect(Math.hypot(...c.pos)).toBeGreaterThan(1.3);
      // Through the ring plane only outside the rings.
      if (Math.sign(c.pos[1]) !== Math.sign(last.pos[1]))
        expect(Math.hypot(c.pos[0], c.pos[2])).toBeGreaterThan(2.3);
      last = c;
    }
  });
});

describe('the ship', () => {
  const WIDE = [
    [0, 745, 348, 30],
    [0.04, 722, 377, 28],
    [0.099, 639, 531, 26],
    [0.1655, 573, 562, 24],
    [0.2255, 482, 626, 24],
    [0.25, 456, 637, 23],
    [0.285, 427, 644, 22],
    [0.35, 395, 651, 21],
  ] as const;
  const TALL = [
    [0, 135, 354, 22],
    [0.04, 157, 377, 21],
    [0.099, 215, 403, 20],
    [0.1655, 235, 450, 18],
    [0.2255, 260, 510, 18],
    [0.25, 247, 536, 18],
    [0.285, 196, 567, 17],
    [0.35, 116, 582, 16],
  ] as const;

  it('sits on its marks at 1440 x 900 and 390 x 844', () => {
    for (const [s, marks] of [
      [{ w: 1440, h: 900 }, WIDE],
      [{ w: 390, h: 844 }, TALL],
    ] as const) {
      for (const [p, X, Y, D] of marks) {
        const m = shipAtProgress(p, s.w, s.h);
        const at = css(s, m.x, m.y);
        expect(at.X).toBeCloseTo(X, 1);
        expect(at.Y).toBeCloseTo(Y, 1);
        // The ring's long diameter within 2 px, never under 16 or over 32.
        expect(Math.abs(m.r * 2 * s.h - Math.min(32, Math.max(16, D)))).toBeLessThan(2);
      }
    }
  });

  it('is one of the stops: every mark is a stop of the scene', () => {
    for (const [p] of WIDE) {
      if (p === 0.04 || p === 0) continue;
      expect(HORIZON_STOPS.some((s) => Math.abs(s - p) < 0.0011)).toBe(true);
    }
  });

  it('never overshoots a mark between two of them', () => {
    for (let i = 0; i < WIDE.length - 1; i++) {
      const [p0, x0, y0] = WIDE[i] ?? [0, 0, 0];
      const [p1, x1, y1] = WIDE[i + 1] ?? [0, 0, 0];
      for (let t = 0; t <= 1; t += 0.05) {
        const m = shipAtProgress(p0 + (p1 - p0) * t, 1440, 900);
        const at = css({ w: 1440, h: 900 }, m.x, m.y);
        expect(at.X).toBeGreaterThanOrEqual(Math.min(x0, x1) - 1e-6);
        expect(at.X).toBeLessThanOrEqual(Math.max(x0, x1) + 1e-6);
        expect(at.Y).toBeGreaterThanOrEqual(Math.min(y0, y1) - 1e-6);
        expect(at.Y).toBeLessThanOrEqual(Math.max(y0, y1) + 1e-6);
      }
    }
  });

  it('keeps 16 to 32 px across on any screen', () => {
    for (const [w, h] of [
      [320, 568],
      [2560, 1440],
      [3840, 2160],
    ] as const) {
      for (let p = 0; p <= 0.35; p += 0.01) {
        const d = shipAtProgress(p, w, h).r * 2 * h;
        expect(d).toBeGreaterThanOrEqual(16 - 1e-9);
        expect(d).toBeLessThanOrEqual(32 + 1e-9);
      }
    }
  });

  it("starts in the Earth departure's pose and turns its bow to the wormhole the short way", () => {
    expect(shipAtProgress(0, 1440, 900).roll).toBeCloseTo(-1.45, 6);
    expect(shipAtProgress(0, 390, 844).roll).toBeCloseTo(1.57, 6);
    expect(shipAtProgress(0.099, 1440, 900).roll).toBeCloseTo(-1.12, 6);
    expect(shipAtProgress(0.099, 390, 844).roll).toBeCloseTo(1.12, 6);
    // The wormhole up and to the right of the ship: the bow points at it by 0.285.
    const worm = { x: 0.3, y: 0.02 };
    const at = shipAtProgress(0.285, 1440, 900, worm);
    const want = Math.atan2(worm.x - at.x, worm.y - at.y);
    expect(Math.cos(at.roll - want)).toBeCloseTo(1, 6);
    // On the way, never more than the short way round.
    let last = shipAtProgress(UNDER_AT, 1440, 900, worm).roll;
    for (let p = UNDER_AT; p <= 0.285; p += 0.001) {
      const r = shipAtProgress(p, 1440, 900, worm).roll;
      expect(Math.abs(r - last)).toBeLessThan(0.2);
      last = r;
    }
    expect(Math.abs(last - shipAtProgress(UNDER_AT, 1440, 900).roll)).toBeLessThanOrEqual(Math.PI);
  });

  it("passes into the planet's shadow under the rings, its drive never dimmed", () => {
    expect(shipAtProgress(0.17, 1440, 900).lit).toBe(1);
    expect(shipAtProgress(0.21, 1440, 900).lit).toBeCloseTo(0.45, 6);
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

describe('07, under the rings', () => {
  /** What a ray from the camera meets first: the planet, the rings, or nothing. */
  const meets = (c: Pose, x: number, y: number): 'planet' | 'ring' | 'sky' => {
    const d = rayAt(c, x, y);
    const o = [c.pos[0], c.pos[1] / FLAT, c.pos[2]] as const;
    const v = [d[0], d[1] / FLAT, d[2]] as const;
    const a = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    const b = o[0] * v[0] + o[1] * v[1] + o[2] * v[2];
    const h = b * b - a * (o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - 1);
    const tp = h > 0 ? (-b - Math.sqrt(h)) / a : Infinity;
    const tr = -c.pos[1] / d[1];
    const rr = tr > 0 ? Math.hypot(c.pos[0] + d[0] * tr, c.pos[2] + d[2] * tr) : 0;
    const ring = tr > 0 && rr > 1.53 && rr < 2.27;
    if (tp > 0 && Number.isFinite(tp) && (!ring || tp < tr)) return 'planet';
    return ring ? 'ring' : 'sky';
  };

  it.each(SCREENS)(
    'on $name, the planet reads over the ring behind it, the ship in the dark',
    (s) => {
      const aspect = s.w / s.h;
      const c = saturnPose(UNDER_AT, aspect);
      // Down the middle: the dark globe, then the ring it hides part of, then sky.
      const column = [0.45, 0.3, 0.15, 0, -0.15, -0.3, -0.45].map((y) => meets(c, 0, y));
      expect(column[0]).toBe('planet');
      expect(column).toContain('ring');
      expect(column.at(-1)).toBe('sky');
      expect(column.indexOf('ring')).toBeGreaterThan(column.indexOf('planet'));
      // The planet stands in front of the ring: the band never crosses the globe's middle.
      expect(meets(c, 0, 0.3)).toBe('planet');
      // The ship is against the dark sky, not on the band.
      const ship = shipAtProgress(UNDER_AT, s.w, s.h);
      expect(meets(c, ship.x, ship.y)).toBe('sky');
    },
  );
});
