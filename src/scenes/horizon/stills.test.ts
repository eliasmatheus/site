import { HORIZON_STOPS, CALM_END } from './beats';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const STILLS = [
  { name: 'wide', w: 1440, h: 900 },
  { name: 'tall', w: 390, h: 844 },
] as const;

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
