import { describe, expect, it } from 'vitest';
import { BOTTOM_AT, FALL_STOPS, fallState, GAPS, STILL_VIEWS, stillView } from './beats';

describe('stops', () => {
  it('rest over the mouth (F), on the title (G), each memory, the first computer and its three screens', () => {
    const states = FALL_STOPS.map(fallState);
    // F, over the mouth: no title yet (the passage's G brings it).
    expect(states[0]).toMatchObject({ intro: 0, glimpse: -1 });
    expect(states[1]).toMatchObject({ intro: 1, glimpse: -1 });
    expect(states.slice(2, 7).map((s) => s.glimpse)).toEqual([0, 1, 2, 3, GAPS.length]);
    expect(states.slice(7).map((s) => [s.hole, s.retro])).toEqual([
      [1, 0],
      [1, 1],
      [1, 2],
    ]);
  });
});

describe('still views (no GPU)', () => {
  it('one per stop from the title to the first computer, each stop on its own', () => {
    expect(STILL_VIEWS).toHaveLength(GAPS.length + 2);
    expect(STILL_VIEWS.at(-1)).toBe(BOTTOM_AT);
    expect(STILL_VIEWS.map(stillView)).toEqual(STILL_VIEWS.map((_, i) => i));
  });

  it('keeps the first computer through the old screen, and the title before it', () => {
    expect(stillView(0)).toBe(0);
    expect(stillView(1)).toBe(GAPS.length + 1);
    // Each memory's view is the one its stop names: view i + 1 for memory i.
    GAPS.forEach((g, i) => {
      expect(stillView(g.at)).toBe(i + 1);
      expect(fallState(g.at).glimpse).toBe(i);
    });
  });
});
