import { describe, expect, it } from 'vitest';
import {
  below,
  createFixedQuality,
  createGovernor,
  createQualityControl,
  FLOOR,
  lower,
  MIN_SCALE,
  MIN_STEPS,
  raise,
  RAISE_AFTER,
  type Quality,
  type QualityControl,
} from './quality';

const TOP: Quality = { scale: 0.75, steps: 200, bonus: 0.25 };
const at60 = 1 / 60;
const at30 = 1 / 30;
const at45 = 1 / 45;

/**
 * A device: given the quality, how long the next frame takes (n counts frames). Runs the
 * scene's quality control on it for `seconds`; returns how quality moved, step by step.
 */
function run(
  c: QualityControl,
  device: (q: Quality, n: number) => number,
  seconds: number,
  departure = false,
) {
  const said: string[] = [];
  const q = c.quality;
  const level = () => q.scale * 1000 + q.steps + q.bonus;
  let n = 0;
  for (let t = 0; t < seconds; n++) {
    const dt = device(q, n);
    t += dt;
    const was = level();
    c.frame(dt, departure);
    if (level() < was) said.push('lower');
    if (level() > was) said.push('raise');
  }
  return said;
}
const control = () => createQualityControl(TOP);
const steady = (dt: number) => () => dt;
/** 60 fps with one dropped frame (33 ms) every `every` frames: a phone on a normal day. */
const jitter = (every: number) => (_: Quality, n: number) =>
  n % every === every - 1 ? at30 : at60;

describe('quality steps', () => {
  it('go down resolution first, then steps, and stop at the floor', () => {
    const q = { ...TOP };
    expect(lower(q, false)).toBe(true);
    // Past the departure the bonus does not show: the first step is real resolution.
    expect(q.scale).toBeCloseTo(0.65);
    expect(q.bonus).toBe(0.25);
    while (lower(q, false));
    expect(q.scale).toBeCloseTo(MIN_SCALE);
    expect(q.steps).toBe(MIN_STEPS);
  });

  it('give up the planet bonus first at the departure', () => {
    const q = { ...TOP };
    lower(q, true);
    expect(q).toEqual({ ...TOP, bonus: 0 });
  });

  it('come back up resolution first, then steps, then the bonus, and no further', () => {
    const q = { ...TOP };
    while (lower(q, true));
    raise(q, TOP, true);
    expect(q.scale).toBeCloseTo(MIN_SCALE + 0.1);
    expect(q.steps).toBe(MIN_STEPS);
    while (raise(q, TOP, true));
    expect(q).toEqual(TOP);
  });

  it('past the departure, do not count or spend a raise on the bonus', () => {
    const q = { ...TOP, bonus: 0 };
    expect(below(q, TOP, false)).toBe(false);
    expect(raise(q, TOP, false)).toBe(false);
    expect(below(q, TOP, true)).toBe(true);
  });
});

describe('the governor', () => {
  it('lowers quality when frames stay under 50 fps', () => {
    const c = control();
    expect(run(c, steady(at30), 2)).toContain('lower');
    expect(c.quality.scale).toBeLessThan(TOP.scale);
  });

  it('leaves a steady 60 fps alone, and a lone dropped frame too', () => {
    const c = control();
    expect(run(c, jitter(20), 30)).toEqual([]);
    expect(c.quality).toEqual(TOP);
  });

  it('raises it again, one step at a time, once frames have room to spare', () => {
    const c = control();
    run(c, steady(at30), 6);
    expect(c.quality.scale).toBeLessThan(TOP.scale);
    // Not right away.
    expect(run(c, steady(at60), RAISE_AFTER - 0.5)).toEqual([]);
    expect(run(c, steady(at60), 1)).toEqual(['raise']);
    // Back to the top in time.
    run(c, steady(at60), 120);
    expect(c.quality).toEqual(TOP);
  });

  it.each([60, 120])(
    'raises it again with a dropped frame every %i frames, as on a real phone',
    (every) => {
      const c = control();
      run(c, steady(at30), 6);
      expect(c.quality.scale).toBeLessThan(TOP.scale);
      run(c, jitter(every), 60);
      expect(c.quality).toEqual(TOP);
    },
  );

  it('does not raise while many frames still run short of 55 fps', () => {
    const c = control();
    run(c, steady(at30), 6);
    const low = { ...c.quality };
    // Every fifth frame dropped: 48 fps on average, not room to spare.
    expect(run(c, jitter(5), 60)).not.toContain('raise');
    expect(c.quality).toEqual(low);
  });

  it('settles on a device at the edge instead of see-sawing for ever', () => {
    const c = control();
    // Smooth at 0.55 and below, 45 fps above it.
    const edge = (x: Quality) => (x.scale <= 0.55 + 1e-6 ? at60 : at45);
    const said = run(c, edge, 600);
    expect(said.filter((v) => v === 'raise').length).toBeLessThanOrEqual(3);
    // Then it stays where it is smooth.
    expect(run(c, edge, 600)).toEqual([]);
    expect(c.quality.scale).toBeCloseTo(0.55);
  });

  it('gets resolution back on a device that is only short of ray-marching steps', () => {
    const c = control();
    // Slow only with more than 150 steps, whatever the resolution.
    const stepsBound = (x: Quality) => (x.steps > 150 ? at30 : at60);
    run(c, stepsBound, 600);
    expect(c.quality.scale).toBeCloseTo(TOP.scale);
    expect(c.quality.steps).toBe(140);
  });

  it('does not count a pause (a hidden tab coming back) or the frames right after it', () => {
    const q = { ...TOP, scale: 0.55 };
    const gov = createGovernor();
    // The tab comes back: one huge frame, then the browser catching up for a few frames.
    gov.pause();
    expect(gov.frame(4, below(q, TOP, false))).toBeNull();
    for (let i = 0; i < 9; i++) expect(gov.frame(at30, below(q, TOP, false))).toBeNull();
  });

  it('counts a lone long frame as one slow frame, not a reason to lower', () => {
    const gov = createGovernor();
    expect(gov.frame(0.6, false)).toBeNull();
    for (let i = 0; i < 300; i++) expect(gov.frame(at60, false)).toBeNull();
  });

  it('still lowers on a device where every frame is very long (WebGL on the CPU)', () => {
    const c = control();
    const said = run(c, steady(0.5), 60);
    expect(said.filter((v) => v === 'lower').length).toBeGreaterThanOrEqual(3);
    expect(c.quality.scale).toBeLessThan(0.5);
  });
});

describe('fixed quality (the E2E tests)', () => {
  it('stays at the floor, whatever the frames', () => {
    const c = createFixedQuality(FLOOR);
    for (let i = 0; i < 2000; i++) c.frame(i % 2 ? 0.5 : 0.001, i % 3 === 0);
    c.pause();
    expect(c.quality).toEqual({ scale: MIN_SCALE, steps: MIN_STEPS, bonus: 0 });
  });
});
