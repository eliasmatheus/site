import { stat } from 'node:fs/promises';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAYER_DIR, LAYER_NAMES, LAYERS, LAYERS_MAX_BYTES } from './layers';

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
});

/** Just enough of a WebGL context to watch textures come and go. */
function fakeGl() {
  let next = 0;
  const live = new Set<object>();
  const deleted: object[] = [];
  const noop = () => {};
  const gl = {
    TEXTURE0: 0x84c0,
    TEXTURE_2D: 0x0de1,
    createTexture: () => {
      const tex = { id: next++ };
      live.add(tex);
      return tex;
    },
    deleteTexture: (tex: object) => {
      live.delete(tex);
      deleted.push(tex);
    },
    getExtension: () => null,
    getParameter: () => 0,
    activeTexture: noop,
    bindTexture: noop,
    pixelStorei: noop,
    texImage2D: noop,
    generateMipmap: noop,
    texParameteri: noop,
    texParameterf: noop,
  };
  return { gl: gl as unknown as WebGLRenderingContext, live, deleted };
}

/** A fresh module (its fetch cache empty), with fetch and the decoder stubbed. */
async function loadWith(fetchFile: (url: string) => Promise<Response>) {
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(fetchFile));
  const bitmaps: { close: () => void }[] = [];
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => {
      const bitmap = { close: vi.fn() };
      bitmaps.push(bitmap);
      return bitmap;
    }),
  );
  return { ...(await import('./layers')), bitmaps };
}

const ok = async () => new Response(new Blob([new Uint8Array(4)]));
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('loading the layers into a context', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is ready once every layer is uploaded, one a call, and dispose deletes each texture', async () => {
    const { loadTunnelLayers } = await loadWith(ok);
    const { gl, live, deleted } = fakeGl();
    const layers = loadTunnelLayers(gl);
    await settle();
    expect(layers.ready).toBe(false);
    for (let i = 0; i < LAYER_NAMES.length; i++) {
      expect(layers.ready).toBe(false);
      layers.upload();
      expect(live.size).toBe(i + 1);
    }
    expect(layers.ready).toBe(true);
    layers.dispose();
    expect(live.size).toBe(0);
    expect(deleted).toHaveLength(LAYER_NAMES.length);
    expect(layers.ready).toBe(false);
  });

  it('never goes ready when a file fails, so the procedural tunnel stays', async () => {
    const { loadTunnelLayers } = await loadWith(async (url) =>
      url.endsWith(LAYERS.wall.file) ? new Response(null, { status: 404 }) : ok(),
    );
    const { gl, live } = fakeGl();
    const layers = loadTunnelLayers(gl);
    await settle();
    for (let i = 0; i < 10; i++) layers.upload();
    expect(layers.ready).toBe(false);
    // The others still went up; they are freed with the rest.
    expect(live.size).toBe(LAYER_NAMES.length - 1);
    layers.dispose();
    expect(live.size).toBe(0);
  });

  it('drops a layer that arrives after the context was let go', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const { loadTunnelLayers, bitmaps } = await loadWith(async () => {
      await gate;
      return ok();
    });
    const { gl, live } = fakeGl();
    const layers = loadTunnelLayers(gl);
    layers.dispose();
    release();
    // Every layer decodes after the context went.
    await vi.waitFor(() => expect(bitmaps).toHaveLength(LAYER_NAMES.length));
    await settle();
    for (let i = 0; i < LAYER_NAMES.length; i++) layers.upload();
    // None reaches the lost context, and each decoded image is let go at once.
    expect(live.size).toBe(0);
    for (const b of bitmaps) expect(b.close).toHaveBeenCalledTimes(1);
  });
});
