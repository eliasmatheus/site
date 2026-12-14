import { HORIZON_STOPS, CALM_END } from './beats';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { shipAtProgress } from './saturn';

/**
 * The first-paint stills (public/images/horizon, scripts/horizon-stills.mjs) must show the ship
 * where the shader draws it at p = 0, in the same pose: otherwise it turns in place when the
 * shader takes over. The drive's hot core is the mark: amber, at the stern.
 */
const STILLS = [
  { name: 'wide', w: 1440, h: 900 },
  { name: 'tall', w: 390, h: 844 },
] as const;

/** The drive's core at p = 0, in CSS px: 1.33 ring radii down the spine, turned by the roll. */
const driveAt = (w: number, h: number): { x: number; y: number } => {
  const s = shipAtProgress(0, w, h);
  const x = w / 2 + s.x * h;
  const y = h / 2 - s.y * h;
  const d = 1.33 * s.r * h;
  return { x: x - d * Math.sin(s.roll), y: y + d * Math.cos(s.roll) };
};

/** The warmest pixel's warmth (red over blue) in a square of CSS px round a point. */
const warmth = async (file: string, w: number, at: { x: number; y: number }, half: number) => {
  const { data, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const k = info.width / w;
  let best = 0;
  for (let y = Math.round((at.y - half) * k); y <= Math.round((at.y + half) * k); y++) {
    for (let x = Math.round((at.x - half) * k); x <= Math.round((at.x + half) * k); x++) {
      const i = (y * info.width + x) * 3;
      const r = data[i] ?? 0;
      const b = data[i + 2] ?? 0;
      if (r > 150) best = Math.max(best, r - b);
    }
  }
  return best;
};

describe('the first-paint stills', () => {
  it.each(STILLS)("show the ship's drive where the shader puts it ($name)", async (s) => {
    const file = fileURLToPath(
      new URL(`../../../public/images/horizon/first-frame-${s.name}.webp`, import.meta.url),
    );
    const at = driveAt(s.w, s.h);
    // The core is there, within a few px.
    expect(await warmth(file, s.w, at, 3)).toBeGreaterThan(60);
    // And not where a ship turned half way round would have it.
    const ship = shipAtProgress(0, s.w, s.h);
    const back = {
      x: 2 * (s.w / 2 + ship.x * s.h) - at.x,
      y: 2 * (s.h / 2 - ship.y * s.h) - at.y,
    };
    expect(await warmth(file, s.w, back, 3)).toBeLessThan(60);
  });
});

describe('the fallback edit', () => {
  it.each(STILLS)('has one still per departure stop and no others ($name)', ({ name }) => {
    // The files are named by the stop's index: a stop added or removed shifts them all, and the
    // stills have to be made again (scripts/horizon-stills.mjs).
    const dir = fileURLToPath(new URL('../../../public/images/horizon/', import.meta.url));
    const files = readdirSync(dir).filter((f) => new RegExp(`^stop-\\d+-${name}\\.webp$`).test(f));
    const count = HORIZON_STOPS.indexOf(CALM_END) - 1;
    expect(files.sort()).toEqual(
      Array.from({ length: count }, (_, i) => `stop-${i + 1}-${name}.webp`).sort(),
    );
  });

  it.each(STILLS)('has a different picture at every departure stop ($name)', async ({ name }) => {
    const pictures = [];
    for (let i = 0; i < HORIZON_STOPS.indexOf(CALM_END); i++) {
      const file = i ? 'stop-' + i : 'first-frame';
      const path = fileURLToPath(
        new URL(`../../../public/images/horizon/${file}-${name}.webp`, import.meta.url),
      );
      const pixels = await sharp(path)
        .resize(320, 180, { fit: 'fill' })
        .greyscale()
        .raw()
        .toBuffer();
      expect(
        pixels.some((value) => value > 40),
        file,
      ).toBe(true);
      for (const other of pictures) {
        const changed = pixels.reduce(
          (sum, v, k) => sum + Number(Math.abs(v - (other[k] ?? 0)) > 5),
          0,
        );
        // At least 1 % of the picture changes: the closest pair, the empty sky before and after
        // the wormhole's first point, differs in about 1.3 % (wide) and 3 % (tall).
        expect(changed / pixels.length, file).toBeGreaterThan(0.01);
      }
      pictures.push(pixels);
    }
  });
});
