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
import { clearOf, mouthFor, overText, wormSpot, type Circle, type TitleBox } from './worm';

/**
 * The first line as the browser lays it out (eyebrow and title, measured in Chromium with the
 * site's fonts), in fractions of the height from the middle.
 */
const SCREENS: { name: string; w: number; h: number; box: TitleBox }[] = [
  { name: '1440x900', w: 1440, h: 900, box: { half: 0.231, top: 0.019, bottom: -0.124 } },
  { name: '1920x1080', w: 1920, h: 1080, box: { half: 0.214, top: 0.017, bottom: -0.115 } },
  { name: '390x844', w: 390, h: 844, box: { half: 0.215, top: 0.032, bottom: -0.097 } },
  // Squarer and narrower windows, and a long title, for the cases in between.
  { name: '1024x1024', w: 1024, h: 1024, box: { half: 0.2, top: 0.02, bottom: -0.12 } },
  { name: '768x1024', w: 768, h: 1024, box: { half: 0.25, top: 0.03, bottom: -0.12 } },
  { name: '2560x1080', w: 2560, h: 1080, box: { half: 0.214, top: 0.017, bottom: -0.115 } },
  { name: '1280x720, long title', w: 1280, h: 720, box: { half: 0.42, top: 0.05, bottom: -0.2 } },
];

/** A camera operator that snaps to its aim (the first frame after a cut). */
const operator = (): Operator => ({ fw: [0, 0, -1], fov: 0.2, ready: false, shot: 0 });

const wormAtP = (p: number, w: number, h: number, box: TitleBox): Circle => {
  const aspect = w / h;
  return departureLayout(horizonFrame(p, aspect), aspect, { x: 0, y: 0 }, operator(), 1, box).worm;
};

describe('the wormhole beside the title', () => {
  it.each(SCREENS)('at the mouth, on $name, sits clear of the eyebrow and the title', (s) => {
    const spot = wormSpot(s.w / s.h, s.box);
    expect(overText({ ...spot, r: spot.r + 0.02 }, s.box)).toBe(false);
    // On screen, whole.
    expect(Math.abs(spot.x) + spot.r).toBeLessThanOrEqual(s.w / s.h / 2);
    expect(spot.y + spot.r).toBeLessThan(0.5);
  });

  it.each(SCREENS)(
    'on $name, never covers the text on the way from the point to the mouth',
    (s) => {
      for (let p = PLANET_END; p <= MOUTH_AT; p += 0.0005) {
        const c = wormAtP(p, s.w, s.h, s.box);
        if (c.r <= 0) continue;
        expect(overText(c, s.box), `at ${p.toFixed(4)}`).toBe(false);
      }
    },
  );

  it.each(SCREENS)('on $name, the small sphere is a sphere and clear of the text', (s) => {
    const c = wormAtP(WORM_SMALL, s.w, s.h, s.box);
    expect(c.r).toBeGreaterThan(0.02);
    expect(overText({ ...c, r: c.r + 0.02 }, s.box)).toBe(false);
  });

  it('moves out of the way continuously, never jumping', () => {
    const box: TitleBox = { half: 0.3, top: 0.05, bottom: -0.1 };
    let last: Circle | null = null;
    for (let x = -0.6; x <= 0.6; x += 0.002) {
      const c = clearOf({ x, y: 0.12, r: 0.08 }, box);
      expect(overText(c, box)).toBe(false);
      if (last) expect(Math.hypot(c.x - last.x, c.y - last.y)).toBeLessThan(0.02);
      last = c;
    }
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

/** The first line's fade out (Horizon.astro). */
const TITLE_FADE_MS = 300;

describe('the plunge', () => {
  it('starts on the autopilot, and the title is gone before the sphere moves over it', () => {
    expect(autopilotAt(0)).toBeCloseTo(MOUTH_AT, 6);
    expect(autopilotAt(HORIZON_AUTOPILOT.ms)).toBeCloseTo(CALM_END, 6);
    for (const s of SCREENS) {
      let left: number | null = null;
      for (let t = 0; t <= 2000; t += 5) {
        const p = autopilotAt(t);
        if (left === null && beatAt(p) !== 0) left = t;
        const c = wormAtP(p, s.w, s.h, s.box);
        if (!overText(c, s.box)) continue;
        // The sphere reaches the text only once the line has faded out.
        expect(left, `${s.name} at ${t} ms`).not.toBeNull();
        expect(t - (left ?? 0), `${s.name} at ${t} ms`).toBeGreaterThanOrEqual(TITLE_FADE_MS);
      }
    }
  });

  it.each(SCREENS)('on $name, carries the sphere into the tunnel without a jump', (s) => {
    const aspect = s.w / s.h;
    const mouth = mouthFor(aspect < 0.8);
    let last: Circle | null = null;
    let lastIn = 0;
    for (let p = MOUTH_AT; p <= TUNNEL_END; p += 0.0001) {
      const c = wormAtP(p, s.w, s.h, s.box);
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
    const end = wormAtP(ENTER_END, s.w, s.h, s.box);
    for (const k of ['x', 'y', 'r'] as const) expect(end[k]).toBeCloseTo(mouth[k], 9);
    const tunnel = wormAtP(TUNNEL_END, s.w, s.h, s.box);
    for (const k of ['x', 'y', 'r'] as const) expect(tunnel[k]).toBeCloseTo(mouth[k], 9);
  });
});
