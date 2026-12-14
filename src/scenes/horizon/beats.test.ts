import { describe, expect, it } from 'vitest';
import {
  ARRIVE_END as ARRIVE_Q,
  atQ,
  CALM_END,
  DAWN_END,
  DEPARTURE_END,
  DESCENT_Q,
  DIVE_START as DIVE_Q,
  FALL_START as FALL_Q,
  GLOW_Q,
  HORIZON_STOPS,
  LAST_LINE,
  MOUTH_AT,
  ORBIT_Q,
  PAN_END,
  PLANET_END,
  TITLE_AT,
  TITLE_LEAVES,
  TUNNEL_END,
} from './beats';
import {
  ALERT_AT,
  beatAt,
  ENTER_END,
  ENTER_FROM,
  horizonFrame,
  instruments,
  SKY_SWAP,
} from './frame';

const ARRIVE_END = atQ(ARRIVE_Q);
const GLOW = atQ(GLOW_Q);
const ORBIT = atQ(ORBIT_Q);
const DIVE_START = atQ(DIVE_Q);
const FALL_START = atQ(FALL_Q);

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

  it('frames the orbit lower and farther on a phone, so the hole is not cut off at the top', () => {
    const desk = horizonFrame(ORBIT, 1.6);
    const phone = horizonFrame(ORBIT, 390 / 844);
    expect(phone.sy).toBeLessThan(desk.sy);
    expect(phone.dist).toBeGreaterThan(desk.dist);
    // The hole's center stays in the upper part of the screen, inside it.
    expect(phone.sy).toBeGreaterThan(0);
    expect(phone.sy).toBeLessThan(0.25);
  });

  it('only closes in, from the star to the Off-axis view', () => {
    let last = Infinity;
    for (let p = DEPARTURE_END; p <= ARRIVE_END; p += 0.002) {
      const d = horizonFrame(p, 1.6).dist;
      expect(d).toBeLessThanOrEqual(last + 1e-9);
      last = d;
    }
  });

  it('skims the disk from just above, faster and faster, before the dive', () => {
    const orbit = horizonFrame(ORBIT, 1.6);
    expect(orbit.near).toBe(1);
    // Just above the disk: the camera's height is a small share of its distance.
    expect(orbit.dist * Math.sin(orbit.tilt)).toBeLessThan(1.5);
    expect(orbit.dist).toBeLessThan(8);
    expect(horizonFrame(ARRIVE_END, 1.6).near).toBe(0);
    expect(horizonFrame(DIVE_START, 1.6).rush).toBe(1);
    // Along the orbit the camera moves more in the second half of the skim than in the first.
    const mid = (ORBIT + DIVE_START) / 2;
    const yaw = (p: number) => horizonFrame(p, 1.6).yaw;
    expect(yaw(DIVE_START) - yaw(mid)).toBeGreaterThan(yaw(mid) - yaw(ORBIT));
  });
});

describe('horizonFrame', () => {
  it('arrives at the Off-axis view, then dives to the center', () => {
    const off = horizonFrame(ARRIVE_END, 1.6);
    expect(off.dist).toBeCloseTo(15);
    expect(off.sx).toBeGreaterThan(0.2);
    const end = horizonFrame(1, 1.6);
    expect(end.dist).toBeCloseTo(2.4);
    expect(end.sx).toBeCloseTo(0);
  });

  it('only gets closer once the dive starts', () => {
    let last = Infinity;
    for (let p = ARRIVE_END; p <= 1; p += 0.01) {
      const d = horizonFrame(p, 1.6).dist;
      expect(d).toBeLessThanOrEqual(last + 1e-9);
      last = d;
    }
  });

  it('keeps the hole on screen on a phone: less shift, a farther camera', () => {
    const desk = horizonFrame(ARRIVE_END, 1.6);
    const phone = horizonFrame(ARRIVE_END, 390 / 844);
    expect(phone.sx).toBeLessThan(desk.sx);
    expect(phone.dist).toBeGreaterThan(desk.dist);
  });

  it('falls only after FALL_START', () => {
    expect(horizonFrame(FALL_START, 1.6).fall).toBe(0);
    expect(horizonFrame(1, 1.6).fall).toBe(1);
  });
});

describe('instruments', () => {
  it('lose the hull and raise every alert by the end of the fall', () => {
    const start = instruments(horizonFrame(FALL_START, 1.6));
    expect(start.hull).toBe(100);
    expect(start.alerts).toBe(0);
    const end = instruments(horizonFrame(1, 1.6));
    expect(end.hull).toBeLessThan(10);
    expect(end.alerts).toBe(ALERT_AT.length);
  });

  it('slow time down near the hole', () => {
    const far = instruments(horizonFrame(ARRIVE_END, 1.6));
    const near = instruments(horizonFrame(1, 1.6));
    expect(near.dilation).toBeLessThan(far.dilation);
    expect(near.dilation).toBeGreaterThan(0);
  });
});

describe('beatAt', () => {
  it('shows one line at a time, and none in the gaps', () => {
    expect(beatAt(TITLE_AT)).toBe(0);
    expect(beatAt(CALM_END)).toBe(-1);
    expect(beatAt(atQ(0.3))).toBe(-1);
    expect(beatAt(atQ(0.36))).toBe(1);
    expect(beatAt(atQ(0.6))).toBe(2);
    expect(beatAt(atQ(0.8))).toBe(-1);
    expect(beatAt(atQ(0.95))).toBe(3);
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
  it('rest on each black hole beat: the glow, Elias, two steps down, the orbit, the skim, an alert, the last line', () => {
    expect(HORIZON_STOPS).toContain(DEPARTURE_END);
    const hole = HORIZON_STOPS.filter((p) => p > DEPARTURE_END);
    expect(hole.map((p) => beatAt(p))).toEqual([-1, 1, 1, 2, 2, 2, -1, 3]);
    expect(hole.slice(1).map((p) => horizonFrame(p, 1.6).focus)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(hole.map((p) => Math.round(horizonFrame(p, 1.6).near))).toEqual([
      0, 0, 0, 1, 1, 1, 1, 1,
    ]);
    expect(hole.map((p) => instruments(horizonFrame(p, 1.6)).alerts)).toEqual([
      0, 0, 0, 0, 0, 0, 1, 4,
    ]);
    expect(LAST_LINE).toBeLessThan(1);
  });

  it('takes the way down from "Meet Elias." to the disk in three even gestures', () => {
    const down = [ARRIVE_END, ...DESCENT_Q.map(atQ), ORBIT].map((p) => horizonFrame(p, 1.6));
    const steps = down.slice(1).map((f, i) => (down[i]?.dist ?? 0) - f.dist);
    // Every gesture closes in by the same distance, a third of the way each.
    for (const s of steps) expect(s).toBeCloseTo(steps[0] ?? 0, 5);
    expect(steps.reduce((a, b) => a + b, 0)).toBeCloseTo(
      (down[0]?.dist ?? 0) - (down[3]?.dist ?? 0),
    );
    expect(HORIZON_STOPS).toEqual(expect.arrayContaining(DESCENT_Q.map(atQ)));
  });
});
