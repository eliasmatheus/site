import { describe, expect, it } from 'vitest';
import { flashAt, layerStyle } from './layers';
import { createTimeline } from './timeline';

const tl = createTimeline(
  [
    { id: 'a', stops: [0, 1], x: 0, y: 0 },
    { id: 'b', stops: [0, 1], x: 400, y: -100 },
    { id: 'c', stops: [0, 1], x: 0, y: 0 },
  ],
  { step: 1000, zStep: 3000 },
);

describe('fly mode', () => {
  it('the resting scene has no transform and takes clicks', () => {
    const s = layerStyle(tl, 1, 1, 'fly');
    expect(s).toMatchObject({
      visible: true,
      opacity: 1,
      transform: 'none',
      interactive: true,
      radius: 0,
    });
  });

  it('the next scene waits in depth, visible but not clickable', () => {
    const s = layerStyle(tl, 0, 1, 'fly');
    expect(s.visible).toBe(true);
    expect(s.transform).toBe('translate3d(400px, -100px, -3000px)');
    expect(s.interactive).toBe(false);
    expect(s.radius).toBe(28);
  });

  it('during a flight the nearer scene keeps taking clicks while it can be seen', () => {
    // Leaving scene 0: its buttons fly off but stay clickable until it fades out.
    expect(layerStyle(tl, 0.1, 0, 'fly').interactive).toBe(true);
    expect(layerStyle(tl, 0.1, 1, 'fly').interactive).toBe(false);
    // Past the middle the next scene is the one in front.
    expect(layerStyle(tl, 0.6, 0, 'fly').interactive).toBe(false);
    expect(layerStyle(tl, 0.6, 1, 'fly').interactive).toBe(true);
    // At the exact middle, the one leaving (on top) still takes them.
    expect(layerStyle(tl, 0.5, 0, 'stack').interactive).toBe(true);
    expect(layerStyle(tl, 0.5, 1, 'stack').interactive).toBe(false);
    // Never a clickable layer that cannot be seen, and at most one at a time.
    for (let f = 0; f <= 2; f += 0.01) {
      const on = [0, 1, 2].filter((j) => layerStyle(tl, f, j, 'fly').interactive);
      expect(on.length).toBeLessThanOrEqual(1);
      for (const j of on) expect(layerStyle(tl, f, j, 'fly').opacity).toBeGreaterThan(0);
    }
  });

  it('far scenes are hidden', () => {
    expect(layerStyle(tl, 0, 2, 'fly').visible).toBe(false);
  });

  it('a passed scene fades out as it crosses the camera', () => {
    expect(layerStyle(tl, 1.1, 1, 'fly').opacity).toBeCloseTo(1 - 300 / 700, 3);
    expect(layerStyle(tl, 1.3, 1, 'fly').visible).toBe(false);
  });

  it('there is never an empty frame during a flight', () => {
    for (let f = 0; f <= 2; f += 0.01) {
      const visible = [0, 1, 2].some((j) => {
        const s = layerStyle(tl, f, j, 'fly');
        return s.visible && s.opacity > 0.2;
      });
      expect(visible).toBe(true);
    }
  });
});

describe('stack mode (mobile)', () => {
  it('only the two scenes around the camera exist', () => {
    expect(layerStyle(tl, 0.5, 0, 'stack').visible).toBe(true);
    expect(layerStyle(tl, 0.5, 1, 'stack').visible).toBe(true);
    expect(layerStyle(tl, 0.5, 2, 'stack').visible).toBe(false);
  });

  it('crossfades with scale and blur', () => {
    const out = layerStyle(tl, 0.5, 0, 'stack');
    const inc = layerStyle(tl, 0.5, 1, 'stack');
    expect(out.opacity).toBe(0.5);
    expect(inc.opacity).toBe(0.5);
    expect(out.transform).toBe('scale(1.06)');
    expect(inc.transform).toBe('scale(0.96)');
    expect(out.filter).toBe('blur(3px)');
  });

  it('rests clean', () => {
    expect(layerStyle(tl, 2, 2, 'stack')).toMatchObject({
      transform: 'none',
      filter: 'none',
      opacity: 1,
    });
  });
});

describe('fade mode (reduced motion)', () => {
  it('never moves or blurs', () => {
    for (let f = 0; f <= 2; f += 0.05) {
      for (const j of [0, 1, 2]) {
        const s = layerStyle(tl, f, j, 'fade');
        expect(s.transform).toBe('none');
        expect(s.filter).toBe('none');
      }
    }
  });

  it('hands clicks over halfway through the crossfade', () => {
    expect(layerStyle(tl, 0.4, 0, 'fade').interactive).toBe(true);
    expect(layerStyle(tl, 0.6, 0, 'fade').interactive).toBe(false);
    expect(layerStyle(tl, 0.6, 1, 'fade').interactive).toBe(true);
  });
});

describe('a dissolve (a scene with dissolve)', () => {
  const dl = createTimeline(
    [
      { id: 'a', stops: [0, 1], x: 0, y: 0 },
      { id: 'b', stops: [0, 1], x: 0, y: 0, dissolve: true },
      { id: 'c', stops: [0, 1], x: 0, y: 0 },
    ],
    { step: 1000, zStep: 3000 },
  );

  for (const mode of ['fly', 'stack', 'fade'] as const) {
    it(`${mode}: both scenes stay full screen, never a card, in and out`, () => {
      for (const f of [0.1, 0.3, 0.5, 0.7, 0.9, 1.2, 1.5, 1.8]) {
        const a = Math.floor(f);
        for (const j of [a, a + 1]) {
          const s = layerStyle(dl, f, j, mode);
          expect(s.transform, `${mode} f ${f} j ${j}`).toBe('none');
          expect(s.radius).toBe(0);
          expect(s.filter).toBe('none');
        }
        // The one behind is there all along.
        expect(layerStyle(dl, f, a + 1, mode).opacity).toBe(1);
      }
      // In: the scene before fades to the dissolving scene's dark by the middle.
      expect(layerStyle(dl, 0.25, 0, mode).opacity).toBe(0.5);
      expect(layerStyle(dl, 0.5, 0, mode).visible).toBe(false);
      // Out: the dissolving scene stays whole while it goes dark, then gives way.
      expect(layerStyle(dl, 1.3, 1, mode).opacity).toBe(1);
      expect(layerStyle(dl, 1.75, 1, mode).opacity).toBe(0.5);
      // Exactly one takes clicks.
      expect(layerStyle(dl, 0.2, 0, mode).interactive).toBe(true);
      expect(layerStyle(dl, 0.2, 1, mode).interactive).toBe(false);
      expect(layerStyle(dl, 0.7, 0, mode).interactive).toBe(false);
      expect(layerStyle(dl, 0.7, 1, mode).interactive).toBe(true);
    });
  }

  it('right at the edge of the rest, the flight is already the dissolve', () => {
    // 0.002 is REST_EPSILON: the camera is either resting or in the flight, never neither.
    for (const mode of ['fly', 'stack'] as const) {
      expect(layerStyle(dl, 0.002, 0, mode).transform).toBe('none');
      expect(layerStyle(dl, 0.002, 1, mode)).toMatchObject({ opacity: 1, transform: 'none' });
    }
  });

  it('flights between other scenes still fly', () => {
    const plain = createTimeline(
      [
        { id: 'a', stops: [0], x: 0, y: 0 },
        { id: 'b', stops: [0], x: 0, y: 0 },
        { id: 'c', stops: [0], x: 0, y: 0, dissolve: true },
      ],
      { step: 1000, zStep: 3000 },
    );
    expect(layerStyle(plain, 0.5, 1, 'fly').transform).not.toBe('none');
  });
});

describe('a cut through white (a scene with flash)', () => {
  const wl = createTimeline(
    [
      { id: 'a', stops: [0, 1], x: 0, y: 0 },
      { id: 'b', stops: [0, 1], x: 0, y: 0, flash: true },
      { id: 'c', stops: [0, 1], x: 0, y: 0 },
    ],
    { step: 1000, zStep: 3000 },
  );
  const along = [0.05, 0.2, 0.4, 0.5, 0.6, 0.8, 0.95];

  for (const mode of ['fly', 'stack'] as const) {
    it(`${mode}: both scenes full screen and still, never a card, at every point`, () => {
      for (const f of along) {
        for (const j of [0, 1]) {
          const s = layerStyle(wl, f, j, mode);
          expect(s.transform, `${mode} f ${f} j ${j}`).toBe('none');
          expect(s.filter).toBe('none');
          expect(s.radius).toBe(0);
        }
        // The scene behind is whole all along: nothing but the two scenes and the flash.
        expect(layerStyle(wl, f, 1, mode).opacity).toBe(1);
      }
      // The scene before stays whole until the middle, where the flash is all white.
      expect(layerStyle(wl, 0.4, 0, mode).opacity).toBe(1);
      expect(layerStyle(wl, 0.5, 0, mode).visible).toBe(false);
      expect(flashAt(wl, 0.5, mode)).toBe(1);
    });

    it(`${mode}: the flash rises, holds white at the swap and clears, the same both ways`, () => {
      expect(flashAt(wl, 0, mode)).toBe(0);
      expect(flashAt(wl, 1, mode)).toBe(0);
      expect(flashAt(wl, 0.05, mode)).toBe(0);
      expect(flashAt(wl, 0.95, mode)).toBe(0);
      const up = along.filter((a) => a <= 0.5).map((a) => flashAt(wl, a, mode));
      expect(up).toEqual([...up].sort((x, y) => x - y));
      const down = along.filter((a) => a >= 0.5).map((a) => flashAt(wl, a, mode));
      expect(down).toEqual([...down].sort((x, y) => y - x));
      // White wherever the scenes swap: a stop in the middle shows no edge of either.
      expect(flashAt(wl, 0.49, mode)).toBeGreaterThan(0.95);
      expect(flashAt(wl, 0.51, mode)).toBeGreaterThan(0.95);
    });
  }

  it('fade (reduced motion): no flash, a plain crossfade', () => {
    for (let f = 0; f <= 2; f += 0.05) expect(flashAt(wl, f, 'fade')).toBe(0);
    expect(layerStyle(wl, 0.25, 0, 'fade').opacity).toBe(0.75);
    expect(layerStyle(wl, 0.25, 1, 'fade').opacity).toBe(0.25);
  });

  it('only the flight into the flash scene: out of it, the usual flight', () => {
    expect(flashAt(wl, 1.5, 'fly')).toBe(0);
    expect(layerStyle(wl, 1.5, 2, 'fly').transform).not.toBe('none');
  });
});
