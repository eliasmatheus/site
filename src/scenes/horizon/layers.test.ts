import { stat } from 'node:fs/promises';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LAYER_DIR, LAYER_NAMES, LAYERS, LAYERS_MAX_BYTES, layersWanted } from './layers';

const shipped = (file: string): string =>
  new URL(`../../../public${LAYER_DIR}${file}`, import.meta.url).pathname;

describe("the tunnel's painted layers", () => {
  it.each(LAYER_NAMES)('%s ships as WebP, at its size, within its byte budget', async (name) => {
    const spec = LAYERS[name];
    const file = shipped(spec.file);
    const meta = await sharp(file).metadata();
    expect(meta.format).toBe('webp');
    expect([meta.width, meta.height]).toEqual([spec.width, spec.height]);
    expect((await stat(file)).size).toBeLessThanOrEqual(spec.maxBytes);
  });

  it('stays within the total budget', async () => {
    const sizes = await Promise.all(LAYER_NAMES.map((n) => stat(shipped(LAYERS[n].file))));
    const total = sizes.reduce((sum, s) => sum + s.size, 0);
    expect(total).toBeLessThanOrEqual(LAYERS_MAX_BYTES);
    // The budgets add up to no more than the total: each layer's share is real.
    const shares = LAYER_NAMES.reduce((sum, n) => sum + LAYERS[n].maxBytes, 0);
    expect(shares).toBeLessThanOrEqual(LAYERS_MAX_BYTES);
  });

  it('has power-of-two sizes, so the wrapped layers can repeat and take mipmaps in WebGL1', () => {
    const pot = (n: number) => (n & (n - 1)) === 0;
    for (const n of LAYER_NAMES) expect(pot(LAYERS[n].width) && pot(LAYERS[n].height)).toBe(true);
  });

  it('loads the test layers only on request until the painted ones are in', () => {
    expect(layersWanted('')).toBe(false);
    expect(layersWanted('?layers')).toBe(true);
    expect(layersWanted('?from=landing&layers=1')).toBe(true);
  });
});
