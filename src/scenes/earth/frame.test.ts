import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ARRIVE, DRIFT, EARTH_STOPS, FADE_OUT, LINE_IN, lineAt, REST } from './beats';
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
  it('three calm stops, in order, the dark in the flight out only', () => {
    expect(EARTH_STOPS).toEqual([ARRIVE, DRIFT, REST]);
    expect(FADE_OUT[0]).toBeGreaterThan(REST);
    expect(FADE_OUT[1]).toBeLessThan(1);
  });

  it('one line per stop, none at the rest', () => {
    expect(lineAt(ARRIVE)).toBe(0);
    expect(LINE_IN).toBeLessThan(ARRIVE);
    expect(lineAt(DRIFT)).toBe(1);
    expect(lineAt(REST)).toBe(-1);
  });

  it('no line while the launch dissolves away, coming in', () => {
    expect(lineAt(0)).toBe(-1);
    expect(lineAt(LINE_IN / 2)).toBe(-1);
    expect(lineAt(LINE_IN)).toBe(0);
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

  it('the ship is small, its drive glows behind it, and it heads up, away from the Earth', () => {
    for (const aspect of [PHONE, DESKTOP]) {
      const a = earthFrame(ARRIVE, aspect).ship;
      const b = earthFrame(REST, aspect).ship;
      expect(a.r).toBeLessThan(0.025);
      // The drive end of the spine on screen (y up): ship.ts draws it along +y, then rolls.
      const flame = { x: -Math.sin(a.roll), y: -Math.cos(a.roll) };
      const move = { x: b.x - a.x, y: b.y - a.y };
      expect(move.y).toBeGreaterThan(0);
      // It flies along its spine: the drive straight behind it.
      expect((move.x * flame.x + move.y * flame.y) / Math.hypot(move.x, move.y)).toBeLessThan(
        -0.999,
      );
      // Off the planet, in the dark.
      expect(hit(earthFrame(ARRIVE, aspect).view, a.x, a.y, 1.02)).toBeNull();
    }
    // Keyframe 05b: the drive on the right on a wide screen, on the left on a phone.
    expect(-Math.sin(earthFrame(ARRIVE, DESKTOP).ship.roll)).toBeGreaterThan(0.7);
    expect(-Math.sin(earthFrame(ARRIVE, PHONE).ship.roll)).toBeLessThan(-0.7);
  });

  it('phone: Alcântara in shot, land on its left and the sea on its right', async () => {
    // Alcântara sits at the mouth of the São Marcos bay: the mainland to its west, open sea to
    // its east, past the bay. On screen west must read left and east right, mostly sideways.
    const LAND = [-2.4, -44.9] as const;
    const BAY = [-2.2, -43.7] as const;
    const spec = MAPS.tall;
    const { data, info } = await sharp(
      new URL('../../../public/textures/earth/' + spec.file, import.meta.url).pathname,
    )
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const px = ([lat, lon]: readonly [number, number]) => {
      const x = Math.round(((lon - spec.lon[0]) / (spec.lon[1] - spec.lon[0])) * (info.width - 1));
      const y = Math.round(((spec.lat[0] - lat) / (spec.lat[0] - spec.lat[1])) * (info.height - 1));
      const i = (y * info.width + x) * 3;
      return { r: data[i] ?? 0, g: data[i + 1] ?? 0, b: data[i + 2] ?? 0 };
    };
    // The map agrees: ground there, water there (the shader's own test for open water).
    const land = px(LAND);
    const bay = px(BAY);
    expect(land.g).toBeGreaterThan(land.b);
    expect(bay.b - bay.r).toBeGreaterThan(20);
    for (const p of EARTH_STOPS) {
      const f = earthFrame(p, PHONE);
      const l = project(f.view, surface(...LAND));
      const b = project(f.view, surface(...BAY));
      if (!l || !b) throw new Error('behind the camera');
      for (const q of [l, b]) {
        expect(Math.abs(q.x)).toBeLessThan(PHONE / 2);
        expect(q.y).toBeLessThan(0);
        expect(hit(f.view, q.x, q.y)).not.toBeNull();
      }
      const dx = b.x - l.x;
      const dy = b.y - l.y;
      expect(dx).toBeGreaterThan(0);
      expect(dx).toBeGreaterThan(2 * Math.abs(dy));
    }
  });

  it('phone: South America almost whole, the words clear above it', () => {
    const f = earthFrame(ARRIVE, PHONE);
    // Caracas, Recife, Lima, Rio: on screen, below the top third.
    for (const [lat, lon] of [
      [10.5, -67],
      [-8, -35],
      [-12, -77],
      [-22.9, -43.2],
    ] as const) {
      const q = project(f.view, surface(lat, lon));
      if (!q) throw new Error('behind the camera');
      expect(Math.abs(q.x), `${lat},${lon}`).toBeLessThan(PHONE / 2);
      expect(q.y).toBeLessThan(0.05);
      expect(q.y).toBeGreaterThan(-0.5);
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
