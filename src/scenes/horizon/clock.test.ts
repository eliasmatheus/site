import { describe, expect, it } from 'vitest';
import { CALM_END, MOUTH_AT, TUNNEL_END } from './beats';
import { advanceClocks, startClocks, type ClockStep, type Clocks } from './clock';

/** `seconds` of frames at 60 fps, resting at `shown`, from `from`. */
const rest = (from: Clocks, step: Omit<ClockStep, 'dt'>, seconds: number): Clocks => {
  let c = from;
  for (let t = 0; t < seconds; t += 1 / 60) c = advanceClocks(c, { ...step, dt: 1 / 60 });
  return c;
};

const inTunnel = { speed: 0, rush: 3, dive: 0 };

describe('the Horizon shader clocks', () => {
  it('without reduced motion, the tunnel runs at rest and the disk turns', () => {
    const c = rest(startClocks(), { ...inTunnel, reduce: false, shown: TUNNEL_END }, 1);
    expect(c.clock).toBeCloseTo(3, 1);
    expect(c.disk).toBeCloseTo(1, 1);
    expect(c.flow).toBeCloseTo(0.3, 1);
  });

  it('without reduced motion, a scroll makes the tunnel rush faster, up to six times', () => {
    const still = rest(startClocks(), { ...inTunnel, reduce: false, shown: 0.4 }, 1);
    const fast = rest(startClocks(), { ...inTunnel, reduce: false, shown: 0.4, speed: 1 }, 1);
    expect(fast.clock / still.clock).toBeCloseTo(6, 1);
  });

  it('with reduced motion, the tunnel stands still at a stop', () => {
    const step = { ...inTunnel, reduce: true, shown: TUNNEL_END };
    const a = rest(startClocks(), step, 0.1);
    const b = rest(a, step, 5);
    expect(b.clock).toBe(a.clock);
  });

  it('with reduced motion, a stop shows the same tunnel going down and coming back up', () => {
    const down = [MOUTH_AT, TUNNEL_END].reduce(
      (c, shown) => rest(c, { ...inTunnel, reduce: true, shown }, 2),
      startClocks(),
    );
    const up = [CALM_END, TUNNEL_END].reduce(
      (c, shown) => rest(c, { ...inTunnel, reduce: true, shown }, 7),
      startClocks(),
    );
    expect(up.clock).toBe(down.clock);
  });

  it('with reduced motion, two stops of the tunnel are two pictures', () => {
    const at = (shown: number) =>
      rest(startClocks(), { ...inTunnel, reduce: true, shown }, 0.1).clock;
    expect(at(TUNNEL_END)).not.toBe(at(MOUTH_AT));
  });

  it('with reduced motion, the disk keeps its slowed clock (almost still, a choice)', () => {
    const c = rest(startClocks(), { ...inTunnel, reduce: true, shown: 0.9 }, 1);
    expect(c.disk).toBeCloseTo(0.25, 1);
    expect(c.flow).toBeCloseTo(0.1, 1);
  });

  it('frozen (test builds), no clock moves, with or without reduced motion', () => {
    for (const reduce of [false, true]) {
      const step = { ...inTunnel, reduce, shown: 0.9, speed: 1, frozen: true };
      const a = rest(startClocks(), step, 0.1);
      expect(rest(a, step, 3)).toEqual(a);
    }
  });
});
