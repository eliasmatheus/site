import { describe, expect, it } from 'vitest';
import {
  ARRIVE_END as ARRIVE_Q,
  atQ,
  CALM_END,
  DEPARTURE_END,
  DESCENT_Q,
  GLOW_Q,
  HORIZON_STOPS,
  MOUTH_AT,
  ORBIT_Q,
  PLANET_END,
  TUNNEL_END,
} from './beats';
import {
  beatAt,
  ENTER_END,
  ENTER_FROM,
  horizonFrame,
  SKY_SWAP,
  DAWN_END,
  TITLE_AT,
  TITLE_LEAVES,
  PAN_END,
} from './frame';

const ARRIVE_END = atQ(ARRIVE_Q);
const GLOW = atQ(GLOW_Q);
const ORBIT = atQ(ORBIT_Q);

describe('the departure', () => {
  it('is already lit at the first stop, and opens up with the first gesture', () => {
    const start = horizonFrame(0, 1.6);
    expect(start.dawn).toBeCloseTo(0.68, 6);
    expect(horizonFrame(DAWN_END, 1.6).dawn).toBe(1);
    expect(horizonFrame(PAN_END, 1.6).planet).toBe(1);
  });

  it('opens on the ringed planet, then the wormhole, then the tunnel', () => {
    const start = horizonFrame(0, 1.6);
    expect(start.inside).toBe(0);
    expect(horizonFrame(PAN_END, 1.6).pan).toBe(1);
    expect(horizonFrame(PAN_END, 1.6).zoom).toBe(0);
    expect(horizonFrame(PLANET_END, 1.6).zoom).toBe(1);
    expect(horizonFrame(PLANET_END + 0.02, 1.6).planet).toBe(0);
    expect(horizonFrame(MOUTH_AT + 0.02, 1.6).inside).toBe(1);
  });

  it("holds the whole sphere at the mouth's stop, then plunges into it", () => {
    // Keyframe 08: the sphere waits beside the title; no tunnel shows through it yet.
    const mouth = horizonFrame(MOUTH_AT, 1.6);
    expect(mouth.inside).toBe(0);
    expect(mouth.enter).toBe(0);
    expect(mouth.turbulence).toBe(0);
    // The plunge is the first moment of the autopilot, not a stop of its own.
    expect(horizonFrame(ENTER_FROM, 1.6).enter).toBe(0);
    expect(horizonFrame((ENTER_FROM + ENTER_END) / 2, 1.6).enter).toBe(0.5);
    expect(horizonFrame(ENTER_END, 1.6).enter).toBe(1);
  });

  it('reveals the wormhole a little at a time', () => {
    let last = -1;
    for (let p = PLANET_END; p <= MOUTH_AT; p += 0.005) {
      const r = horizonFrame(p, 1.6).reveal;
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
    expect(last).toBe(1);
  });

  it('shakes only in the tunnel, then calms and stills', () => {
    expect(horizonFrame(PLANET_END, 1.6).turbulence).toBe(0);
    expect(horizonFrame((MOUTH_AT + TUNNEL_END) / 2, 1.6).turbulence).toBe(1);
    expect(horizonFrame(CALM_END, 1.6).turbulence).toBe(0);
    expect(horizonFrame(CALM_END, 1.6).calm).toBe(1);
    expect(horizonFrame(DEPARTURE_END, 1.6).still).toBe(1);
  });

  it('rests after the tunnel on the same sky as the next stop: same camera, star, no flare', () => {
    for (const aspect of [1.6, 390 / 844]) {
      const rest = horizonFrame(CALM_END, aspect);
      const still = horizonFrame(DEPARTURE_END, aspect);
      for (const k of ['dist', 'tilt', 'yaw', 'roll', 'sx', 'sy', 'fov', 'star'] as const)
        expect(rest[k]).toBe(still[k]);
      expect(rest.star).toBe(1);
      // The lens flare grows in only on the way to the glow.
      expect(rest.lens).toBe(0);
      expect(still.lens).toBe(0);
      expect(horizonFrame(GLOW, aspect).lens).toBe(1);
    }
  });

  it('hands over to the black hole program inside the still sky, before the star stop', () => {
    expect(horizonFrame(SKY_SWAP - 0.001, 1.6).warp).toBe(1);
    expect(horizonFrame(SKY_SWAP - 0.001, 1.6).still).toBe(1);
    expect(horizonFrame(DEPARTURE_END, 1.6).warp).toBe(0);
  });
});

describe('act II: a star that turns out to be a black hole', () => {
  it('shows a star in the still sky, a point and nothing in focus', () => {
    const star = horizonFrame(DEPARTURE_END, 1.6);
    expect(star.star).toBe(1);
    expect(star.focus).toBe(0);
    // So far that the whole disk is under a pixel on a 900 px tall screen.
    expect(9 / (star.dist * star.fov)).toBeLessThan(1 / 900);
  });

  it('closer, resolves it: a disk some pixels wide, inside a wider zone the lens bends', () => {
    const glow = horizonFrame(GLOW, 1.6);
    expect(glow.focus).toBeGreaterThan(0.5);
    // On a 900 px tall screen: the disk (radius about 12) a few dozen pixels across...
    const disk = (12 / (glow.dist * glow.fov)) * 900;
    expect(disk).toBeGreaterThan(10);
    expect(disk).toBeLessThan(80);
    // ...and the stars bent within the lens's reach, sqrt(2 / d) radians, wider still.
    expect(Math.sqrt(2 / glow.dist)).toBeGreaterThan(12 / glow.dist);
  });

  it('comes into focus as the black hole, in place: the star sat where the hole is', () => {
    const star = horizonFrame(DEPARTURE_END, 1.6);
    const sharp = horizonFrame(ARRIVE_END, 1.6);
    expect(sharp.focus).toBe(1);
    expect(sharp.dist).toBeCloseTo(15);
    expect([star.sx, star.sy]).toEqual([sharp.sx, sharp.sy]);
  });

  it.each([
    ['desktop', 1.6],
    ['phone', 390 / 844],
  ])('on a %s, keeps the star where the hole comes into focus', (_, aspect) => {
    const star = horizonFrame(DEPARTURE_END, aspect);
    const sharp = horizonFrame(ARRIVE_END, aspect);
    expect(star.sx).toBeCloseTo(sharp.sx);
    expect(star.sy).toBeCloseTo(sharp.sy);
  });

  it('skims from the same place on a phone, turned further off the hole through a taller lens', () => {
    // Since the film cut (handoff of 16/12/2026) the hole sits up left, half out of the frame,
    // on purpose: a phone keeps the camera's place and turns its view further, so the arc still
    // meets the gas inside the narrow screen.
    const desk = horizonFrame(ORBIT, 1.6);
    const phone = horizonFrame(ORBIT, 390 / 844);
    expect(phone.dist).toBeCloseTo(desk.dist);
    expect(phone.lookX).toBeGreaterThan(desk.lookX);
    expect(phone.fov).toBeGreaterThan(desk.fov);
  });

  it('only closes in, from the star to the Off-axis view', () => {
    let last = Infinity;
    for (let p = DEPARTURE_END; p <= ARRIVE_END; p += 0.002) {
      const d = horizonFrame(p, 1.6).dist;
      expect(d).toBeLessThanOrEqual(last + 1e-9);
      last = d;
    }
  });
});

describe('horizonFrame', () => {
  it('keeps the hole on screen on a phone: less shift, a farther camera', () => {
    const desk = horizonFrame(ARRIVE_END, 1.6);
    const phone = horizonFrame(ARRIVE_END, 390 / 844);
    expect(phone.sx).toBeLessThan(desk.sx);
    expect(phone.dist).toBeGreaterThan(desk.dist);
  });
});

describe('beatAt', () => {
  it('shows one line at a time, and none in the gaps', () => {
    expect(beatAt(TITLE_AT)).toBe(0);
    expect(beatAt(CALM_END)).toBe(-1);
    expect(beatAt(atQ(0.3))).toBe(-1);
    expect(beatAt(atQ(0.36))).toBe(1);
    // The point of no return from there to A, where the passage's clock takes its opacity
    // (passageLine); no line after it until G (handoff of 16/12/2026).
    expect(beatAt(atQ(0.6))).toBe(2);
    expect(beatAt(atQ(0.8))).toBe(2);
    expect(beatAt(atQ(0.95))).toBe(2);
  });

  it('keeps the first line on the first stop only: it is gone by the next one', () => {
    expect(HORIZON_STOPS.slice(0, 2).map((p) => beatAt(p))).toEqual([0, -1]);
    expect(TITLE_LEAVES).toBeLessThan(HORIZON_STOPS[1] ?? 0);
    expect(horizonFrame(HORIZON_STOPS[1] ?? 0, 1.6).pan).toBe(0);
    expect(beatAt(TITLE_LEAVES)).toBe(-1);
    expect(horizonFrame(TITLE_LEAVES, 1.6).pan).toBe(0);
    // From the planet in the middle to the wormhole's mouth, no line over the takes.
    expect(HORIZON_STOPS.filter((p) => p >= PAN_END - 0.01 && p <= MOUTH_AT).map(beatAt)).toEqual(
      HORIZON_STOPS.filter((p) => p >= PAN_END - 0.01 && p <= MOUTH_AT).map(() => -1),
    );
  });
});

describe('stops', () => {
  it('takes the way down from "Meet Elias." to the disk in three even gestures', () => {
    const down = [ARRIVE_END, ...DESCENT_Q.map(atQ), ORBIT].map((p) => horizonFrame(p, 1.6));
    const steps = down.slice(1).map((f, i) => Math.log(down[i]?.dist ?? 1) - Math.log(f.dist));
    // Every gesture closes in by the same factor (the distance runs on a log scale down to A),
    // a third of the way each.
    for (const s of steps) expect(s).toBeCloseTo(steps[0] ?? 0, 5);
    expect(steps.reduce((a, b) => a + b, 0)).toBeCloseTo(
      Math.log(down[0]?.dist ?? 1) - Math.log(down[3]?.dist ?? 1),
    );
    expect(HORIZON_STOPS).toEqual(expect.arrayContaining(DESCENT_Q.map(atQ)));
  });
});
