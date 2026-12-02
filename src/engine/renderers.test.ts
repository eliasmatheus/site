import { describe, expect, it } from 'vitest';
import { layerStyle, type StageMode } from './layers';
import { glOwner, HANDOFF_SLACK } from './renderers';
import { createTimeline } from './timeline';

const all = (n: number): boolean[] => Array.from({ length: n }, () => true);

describe('glOwner', () => {
  it('gives the context to the scene the camera rests on', () => {
    expect(glOwner({ gl: all(4), visible: [false, true, false, false], f: 1, current: -1 })).toBe(
      1,
    );
  });

  it('never gives it to a scene off screen', () => {
    const visible = [true, false, false, false];
    expect(glOwner({ gl: all(4), visible, f: 0, current: 2 })).toBe(0);
    expect(glOwner({ gl: all(4), visible: [false, false, false, false], f: 1, current: 1 })).toBe(
      -1,
    );
  });

  it('skips scenes without WebGL', () => {
    const gl = [true, false, false];
    expect(glOwner({ gl, visible: [false, true, true], f: 1.2, current: 0 })).toBe(-1);
    expect(glOwner({ gl, visible: [true, true, false], f: 0.9, current: -1 })).toBe(0);
  });

  it('hands over past the middle of a flight, with some slack both ways', () => {
    const gl = all(3);
    const visible = [false, true, true];
    const late = 1.5 + HANDOFF_SLACK + 0.01;
    const early = 1.5 + HANDOFF_SLACK - 0.01;
    expect(glOwner({ gl, visible, f: early, current: 1 })).toBe(1);
    expect(glOwner({ gl, visible, f: late, current: 1 })).toBe(2);
    // Going back, the same slack the other way.
    expect(glOwner({ gl, visible, f: 3 - early, current: 2 })).toBe(2);
    expect(glOwner({ gl, visible, f: 3 - late, current: 2 })).toBe(1);
  });

  it('keeps one owner, and only visible scenes, through a whole journey down and back up', () => {
    const scenes = Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`,
      stops: [0, 1],
      x: 0,
      y: 0,
    }));
    const gl = scenes.map((_, i) => i % 3 !== 2);
    for (const mode of ['fly', 'stack', 'fade'] as StageMode[]) {
      const tl = createTimeline(scenes, { step: 1000, zStep: 3000 });
      let owner = -1;
      let handoffs = 0;
      const path = Array.from({ length: 1101 }, (_, k) => (k / 1100) * 11);
      for (const f of [...path, ...[...path].reverse()]) {
        const visible = scenes.map((_, j) => layerStyle(tl, f, j, mode).visible);
        const next = glOwner({ gl, visible, f, current: owner });
        if (next !== owner) handoffs++;
        owner = next;
        if (owner >= 0) {
          expect(visible[owner]).toBe(true);
          expect(gl[owner]).toBe(true);
        }
      }
      // Down and back up: one handoff per neighbouring WebGL pair each way, plus the
      // releases where a scene without WebGL sits between two that have it.
      expect(handoffs).toBeLessThan(40);
    }
  });
});
