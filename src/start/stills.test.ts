import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { STILL_TALL, STILL_WIDE, stillNozzle } from './launch';

/**
 * Still D (scripts/start-stills.mjs) against the geometry the page places the ember with: in
 * the still itself, the jet runs straight down from the nozzle that `stillNozzle` gives in the
 * still's own frame. Export the stills again and this checks they still agree.
 */
describe('still D', () => {
  for (const [name, [w, h]] of [
    ['wide', STILL_WIDE],
    ['tall', STILL_TALL],
  ] as const) {
    it(`${name}: the jet hangs from the nozzle the ember starts on`, async () => {
      const { data, info } = await sharp(`public/images/start/still-lift-${name}.webp`)
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([w, h]);
      const [nx, ny] = stillNozzle(w, h);
      // The brightest column just under the nozzle, 35 px either side, above the steam.
      let best = -1;
      let at = 0;
      for (let x = Math.round(nx) - 35; x <= Math.round(nx) + 35; x++) {
        let sum = 0;
        for (let y = Math.round(ny) + 4; y < Math.round(ny) + 34; y++) {
          const p = (y * info.width + x) * info.channels;
          sum += (data[p] ?? 0) + (data[p + 1] ?? 0) + (data[p + 2] ?? 0);
        }
        if (sum > best) {
          best = sum;
          at = x;
        }
      }
      expect(Math.abs(at - nx)).toBeLessThanOrEqual(3);
    });
  }
});
