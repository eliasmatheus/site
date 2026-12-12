import { describe, expect, it } from 'vitest';
import { ARRIVE, DRIFT, EARTH_STOPS, FADE_IN, FADE_OUT, lineAt, REST } from './beats';
import { earthFrame, geo, hit, project, surface } from './frame';
import { mapFor, MAPS } from './texture';

const DESKTOP = 1440 / 900;
const PHONE = 390 / 844;
/** Every shape of screen the site meets, from an upright phone to an ultrawide. */
const ASPECTS = [PHONE, 0.56, 0.75, 1, 1.33, DESKTOP, 16 / 9, 2.37, 2.6];
const PROGRESS = [0, 0.05, ARRIVE, 0.3, DRIFT, 0.7, REST, 0.93, 1];

/** Disk centre and its radius straight up, in screen heights. */
function disk(p: number, aspect: number) {
  const f = earthFrame(p, aspect);
  const c = project(f.view, [0, 0, 0]);
  if (!c) throw new Error('Earth behind the camera');
  let lo = 0;
  let hi = 5;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (hit(f.view, c.x, c.y + m)) lo = m;
    else hi = m;
  }
  return { ...c, r: lo };
}

describe('beats', () => {
  it('three calm stops, in order, the dark in the flights only', () => {
    expect(EARTH_STOPS).toEqual([ARRIVE, DRIFT, REST]);
    expect(FADE_IN).toBeLessThan(ARRIVE);
    expect(FADE_OUT[0]).toBeGreaterThan(REST);
    expect(FADE_OUT[1]).toBeLessThan(1);
  });

  it('one line per stop, none at the rest', () => {
    expect(lineAt(ARRIVE)).toBe(0);
    expect(lineAt(DRIFT)).toBe(1);
    expect(lineAt(REST)).toBe(-1);
  });
});

describe('the shot (keyframe 05b)', () => {
  it('desktop: the curve in the lower right, the left third clear for the words', () => {
    for (const p of EARTH_STOPS) {
      const f = earthFrame(p, DESKTOP);
      const left = -DESKTOP / 2 + DESKTOP / 3;
      // Inside the cinema bars (2.39:1).
      const bars = DESKTOP / 2.39 / 2;
      for (let y = -bars; y <= bars; y += 0.05) {
        for (let x = -DESKTOP / 2; x <= left; x += 0.05) expect(hit(f.view, x, y, 1.01)).toBeNull();
      }
      // The bottom right corner is planet.
      expect(hit(f.view, DESKTOP / 2 - 0.02, -0.4)).not.toBeNull();
      const d = disk(p, DESKTOP);
      expect(d.x).toBeGreaterThan(0.3);
      expect(d.y).toBeLessThan(-0.4);
    }
  });

  it('phone: the top third clear, the curve in the lower half', () => {
    for (const p of EARTH_STOPS) {
      const f = earthFrame(p, PHONE);
      for (let y = 1 / 6; y <= 0.5; y += 0.02) {
        for (let x = -PHONE / 2; x <= PHONE / 2; x += 0.02)
          expect(hit(f.view, x, y, 1.01)).toBeNull();
      }
      expect(hit(f.view, 0, -0.35)).not.toBeNull();
    }
  });

  it('the Earth falls back, about 1 to 0.86, and never stands still', () => {
    for (const aspect of [PHONE, DESKTOP]) {
      const radii = PROGRESS.map((p) => disk(p, aspect).r);
      for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeLessThan(radii[i - 1] ?? 0);
      const k = disk(REST, aspect).r / disk(ARRIVE, aspect).r;
      expect(k).toBeGreaterThan(0.84);
      expect(k).toBeLessThan(0.89);
    }
  });

  it('the ship is small, and heads up and left, away from the Earth', () => {
    for (const aspect of [PHONE, DESKTOP]) {
      const a = earthFrame(ARRIVE, aspect).ship;
      const b = earthFrame(REST, aspect).ship;
      expect(a.r).toBeLessThan(0.025);
      expect(b.x).toBeLessThan(a.x);
      expect(b.y).toBeGreaterThan(a.y);
      // Off the planet, in the dark.
      const f = earthFrame(ARRIVE, aspect);
      expect(hit(f.view, a.x, a.y, 1.02)).toBeNull();
    }
  });

  it('phone: Alcântara in shot, its coast with land on the left and the sea on the right', () => {
    for (const p of EARTH_STOPS) {
      const f = earthFrame(p, PHONE);
      const site = project(f.view, surface(-2.4, -44.4));
      // Inland is south west of the coast there, the sea north east.
      const land = project(f.view, surface(-3.4, -45.4));
      const sea = project(f.view, surface(-1.4, -43.4));
      if (!site || !land || !sea) throw new Error('behind the camera');
      expect(Math.abs(site.x)).toBeLessThan(PHONE / 2);
      expect(site.y).toBeGreaterThan(-0.5);
      expect(land.x).toBeLessThan(sea.x);
    }
  });

  it('every point in shot is on its map, with room for the drift', () => {
    for (const aspect of ASPECTS) {
      const spec = MAPS[mapFor(aspect)];
      for (const p of PROGRESS) {
        const f = earthFrame(p, aspect);
        for (let i = 0; i <= 40; i++) {
          for (let j = 0; j <= 40; j++) {
            const h = hit(f.view, (i / 40 - 0.5) * aspect, j / 40 - 0.5);
            if (!h) continue;
            const g = geo(h);
            // The drift turns the Earth up to 2° each way (controller.ts).
            expect(g.lon - 2).toBeGreaterThan(spec.lon[0]);
            expect(g.lon + 2).toBeLessThan(spec.lon[1]);
            expect(g.lat).toBeLessThan(spec.lat[0]);
            expect(g.lat).toBeGreaterThan(spec.lat[1]);
          }
        }
      }
    }
  });
});

describe('the maps', () => {
  it('powers of two, within budget', () => {
    for (const spec of Object.values(MAPS)) {
      expect(Math.log2(spec.width) % 1).toBe(0);
      expect(Math.log2(spec.height) % 1).toBe(0);
    }
  });
});
