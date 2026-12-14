import { describe, expect, it } from 'vitest';
import { glideAt } from '../../engine/pacing';
import {
  CALM_END,
  HORIZON_AUTOPILOT,
  HORIZON_STOPS,
  MOUTH_AT,
  PLANET_END,
  TUNNEL_END,
  WORM_SMALL,
} from './beats';
import { departureLayout, type Operator } from './controller';
import { beatAt, ENTER_END, horizonFrame } from './frame';
import { mouthFor, wormSpot, type Circle } from './worm';

/** The screens the sphere is checked on: the plan's four, and wider and squarer windows. */
const SCREENS: { name: string; w: number; h: number }[] = [
  { name: '1440x900', w: 1440, h: 900 },
  { name: '1280x720', w: 1280, h: 720 },
  { name: '1920x1080', w: 1920, h: 1080 },
  { name: '390x844', w: 390, h: 844 },
  { name: '375x667', w: 375, h: 667 },
  { name: '1024x1024', w: 1024, h: 1024 },
  { name: '768x1024', w: 768, h: 1024 },
  { name: '2560x1080', w: 2560, h: 1080 },
];

/** A camera operator that snaps to its aim (the first frame after a cut). */
const operator = (): Operator => ({ fw: [0, 0, -1], fov: 0.2, ready: false, shot: 0 });

const wormAtP = (p: number, w: number, h: number): Circle => {
  const aspect = w / h;
  return departureLayout(horizonFrame(p, aspect), aspect, { x: 0, y: 0 }, operator(), 1).worm;
};

describe("the wormhole in the planet's sky", () => {
  it('sits where the plan puts it at the mouth: right of the middle wide, above it upright', () => {
    // 1440 x 900: center (996, 432), radius 234; 390 x 844: center (195, 344), radius 143.
    const wide = wormSpot(1440 / 900);
    expect(720 + wide.x * 900).toBeCloseTo(996, -1);
    expect(450 - wide.y * 900).toBeCloseTo(432, 0);
    expect(wide.r * 900).toBeCloseTo(234, 0);
    const tall = wormSpot(390 / 844);
    expect(195 + tall.x * 844).toBeCloseTo(195, 6);
    expect(422 - tall.y * 844).toBeCloseTo(344, 0);
    expect(tall.r * 844).toBeCloseTo(143, 0);
  });

  it.each(SCREENS)('on $name, is whole on screen at the mouth', (s) => {
    const c = wormAtP(MOUTH_AT, s.w, s.h);
    const aspect = s.w / s.h;
    expect(Math.abs(c.x) + c.r).toBeLessThanOrEqual(aspect / 2);
    expect(Math.abs(c.y) + c.r).toBeLessThan(0.5);
  });

  it.each(SCREENS)('on $name, grows from a point to the sphere with no jump', (s) => {
    let last: Circle | null = null;
    for (let p = PLANET_END; p <= MOUTH_AT; p += 0.0005) {
      const c = wormAtP(p, s.w, s.h);
      if (c.r <= 0) continue;
      if (last) {
        expect(Math.hypot(c.x - last.x, c.y - last.y), `at ${p.toFixed(4)}`).toBeLessThan(0.03);
        expect(c.r, `at ${p.toFixed(4)}`).toBeGreaterThanOrEqual(last.r - 1e-9);
      }
      last = c;
    }
    expect(wormAtP(WORM_SMALL, s.w, s.h).r).toBeGreaterThan(0.02);
    // At the mouth's stop it has settled on its spot (the operator's aim is exact here).
    const spot = wormSpot(s.w / s.h);
    const at = wormAtP(MOUTH_AT, s.w, s.h);
    expect(Math.hypot(at.x - spot.x, at.y - spot.y)).toBeLessThan(0.02);
    expect(at.r).toBeCloseTo(spot.r, 6);
  });
});

/** The autopilot from the mouth: where the scene is t ms in (src/engine/pacing.ts). */
const autopilotAt = (t: number): number => {
  const from = HORIZON_STOPS.indexOf(HORIZON_AUTOPILOT.from);
  const to = HORIZON_STOPS.indexOf(HORIZON_AUTOPILOT.to);
  const s = glideAt(from, 0, to, HORIZON_AUTOPILOT.ms, t).at;
  const k = Math.min(Math.floor(s), to - 1);
  const a = HORIZON_STOPS[k] ?? 0;
  const b = HORIZON_STOPS[k + 1] ?? a;
  return a + (b - a) * (s - k);
};

describe('the plunge', () => {
  it('plays on the autopilot from the mouth, with no line up to cross', () => {
    expect(autopilotAt(0)).toBeCloseTo(MOUTH_AT, 6);
    expect(autopilotAt(HORIZON_AUTOPILOT.ms)).toBeCloseTo(CALM_END, 6);
    for (let t = 0; t <= 2000; t += 5) expect(beatAt(autopilotAt(t))).toBe(-1);
  });

  it.each(SCREENS)('on $name, carries the sphere into the tunnel without a jump', (s) => {
    const aspect = s.w / s.h;
    const mouth = mouthFor(aspect);
    let last: Circle | null = null;
    let lastIn = 0;
    for (let p = MOUTH_AT; p <= TUNNEL_END; p += 0.0001) {
      const c = wormAtP(p, s.w, s.h);
      const inside = horizonFrame(p, aspect).inside;
      if (last) {
        // Each 0.0001 of progress is under 10 ms of the autopilot: small steps only.
        expect(Math.hypot(c.x - last.x, c.y - last.y), `at ${p.toFixed(4)}`).toBeLessThan(0.02);
        expect(Math.log(c.r / last.r), `at ${p.toFixed(4)}`).toBeLessThan(0.05);
        expect(c.r).toBeGreaterThanOrEqual(last.r - 1e-9);
        expect(Math.abs(inside - lastIn)).toBeLessThan(0.05);
      }
      // The tunnel shows through the sphere while it grows: none of it before the plunge.
      if (p <= MOUTH_AT + 0.002) expect(inside).toBe(0);
      last = c;
      lastIn = inside;
    }
    // Through: the mouth holds where the tunnel is drawn, the same circle to the end.
    const end = wormAtP(ENTER_END, s.w, s.h);
    for (const k of ['x', 'y', 'r'] as const) expect(end[k]).toBeCloseTo(mouth[k], 9);
    const tunnel = wormAtP(TUNNEL_END, s.w, s.h);
    for (const k of ['x', 'y', 'r'] as const) expect(tunnel[k]).toBeCloseTo(mouth[k], 9);
  });
});

describe('the Sun across the cut', () => {
  it.each(SCREENS)('on $name, its flare fades through the cut, never blinks', (s) => {
    const aspect = s.w / s.h;
    let last: number | null = null;
    for (let p = 0.126; p <= 0.138; p += 0.0002) {
      const seen = departureLayout(horizonFrame(p, aspect), aspect, { x: 0, y: 0 }, operator(), 1)
        .saturn.sun.seen;
      if (last !== null) expect(Math.abs(seen - last), `at ${p.toFixed(4)}`).toBeLessThan(0.05);
      last = seen;
    }
  });
});
