import { describe, expect, it } from 'vitest';
import {
  createGovernor,
  lower,
  MIN_SCALE,
  MIN_STEPS,
  raise,
  RAISE_AFTER,
  type Quality,
} from './quality';

const TOP: Quality = { scale: 0.75, steps: 200, bonus: 0.25 };
const at60 = 1 / 60;
const at30 = 1 / 30;

/** Feeds `seconds` of frames of `dt`, applying each verdict; returns them. */
function run(q: Quality, gov = createGovernor(), dt: number, seconds: number, departure = false) {
  const said: string[] = [];
  for (let t = 0; t < seconds; t += dt) {
    const below = q.scale < TOP.scale || q.steps < TOP.steps || q.bonus < TOP.bonus;
    const v = gov.frame(dt, below);
    if (v === 'lower' && lower(q, departure)) said.push(v);
    if (v === 'raise' && raise(q, TOP)) said.push(v);
  }
  return said;
}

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

  it('come back up to where they started, and no further', () => {
    const q = { ...TOP };
    while (lower(q, true));
    while (raise(q, TOP));
    expect(q).toEqual(TOP);
  });
});

describe('the governor', () => {
  it('lowers quality when frames stay under 50 fps', () => {
    const q = { ...TOP };
    expect(run(q, createGovernor(), at30, 2)).toContain('lower');
    expect(q.scale).toBeLessThan(TOP.scale);
  });

  it('leaves a steady 60 fps alone, and a lone dropped frame too', () => {
    const gov = createGovernor();
    for (let i = 0; i < 600; i++) {
      const v = gov.frame(i % 20 === 0 ? at30 : at60, false);
      expect(v).toBeNull();
    }
  });

  it('raises it again, one step at a time, once frames have room to spare', () => {
    const q = { ...TOP };
    const gov = createGovernor();
    run(q, gov, at30, 6);
    const low = { ...q };
    expect(low.scale).toBeLessThan(TOP.scale);
    // Not right away.
    expect(run(q, gov, at60, RAISE_AFTER - 0.5)).toEqual([]);
    expect(run(q, gov, at60, 1)).toEqual(['raise']);
    // Back to the top in time.
    run(q, gov, at60, 120);
    expect(q).toEqual(TOP);
  });

  it('does not see-saw: a step up taken back makes the next one wait longer', () => {
    const q = { ...TOP };
    const gov = createGovernor();
    run(q, gov, at30, 3);
    // A device that only just keeps up at the lower step: up, then slow again, again and again.
    let raises = 0;
    for (let round = 0; round < 6; round++) {
      raises += run(q, gov, at60, 4).filter((v) => v === 'raise').length;
      run(q, gov, at30, 1.5);
    }
    // Waits grow to 6, 12, 24 s: at most two more raises in 6 rounds of 4 s.
    expect(raises).toBeLessThanOrEqual(2);
  });

  it('does not count a pause (a hidden tab coming back) or the frames right after it', () => {
    const gov = createGovernor();
    // The tab comes back: one huge frame, then the browser catching up for a few frames.
    gov.pause();
    expect(gov.frame(4, false)).toBeNull();
    for (let i = 0; i < 9; i++) expect(gov.frame(at30, false)).toBeNull();
  });

  it('counts a lone long frame as one slow frame, not a reason to lower', () => {
    const gov = createGovernor();
    expect(gov.frame(0.6, false)).toBeNull();
    for (let i = 0; i < 300; i++) expect(gov.frame(at60, false)).toBeNull();
  });

  it('still lowers on a device where every frame is very long (WebGL on the CPU)', () => {
    const q = { ...TOP };
    const said = run(q, createGovernor(), 0.5, 60);
    expect(said.filter((v) => v === 'lower').length).toBeGreaterThanOrEqual(3);
    expect(q.scale).toBeLessThan(0.5);
  });
});
