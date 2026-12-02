import { describe, expect, it } from 'vitest';
import { FALL_STOPS, fallState, GAPS } from './beats';

describe('stops', () => {
  it('rest on the title, each memory, the first computer and its three screens', () => {
    const states = FALL_STOPS.map(fallState);
    expect(states[0]).toMatchObject({ whiteout: 0, intro: 1, glimpse: -1 });
    expect(states.slice(1, 6).map((s) => s.glimpse)).toEqual([0, 1, 2, 3, GAPS.length]);
    expect(states.slice(6).map((s) => [s.hole, s.retro])).toEqual([
      [1, 0],
      [1, 1],
      [1, 2],
    ]);
  });
});
