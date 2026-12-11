/**
 * The tunnel's painted layers (keyframe 09): images painted from the frame and mapped onto the
 * tube's wall in the shader (shader.ts, tunnel()), u round the wall and v down its depth.
 * Until they are in, the procedural tunnel draws, as it always has.
 *
 * They are the journey's alone: the renderer asks for them when it is built, which only
 * happens once the visitor has asked for the journey and the Horizon is on screen. The landing
 * never loads them. Each one is fetched, decoded off the main thread and uploaded to the GPU
 * with mipmaps, one a frame, and only while the tunnel is not on screen and the page is at
 * rest, so nothing pops in the middle of the plunge and no upload lands inside a gesture.
 * The renderer frees them with its context (onFree).
 *
 * The files ship as WebP, converted from the painted PNGs by scripts/wormhole-layers.mjs, with
 * a byte budget per layer and in all (`LAYERS`, checked by layers.test.ts). No imports: the
 * script reads this module as it is.
 */

export interface LayerSpec {
  /** The shipped file, under LAYER_DIR. */
  file: string;
  /** The painted original it comes from (reference/handoff, outside the repository). */
  source: string;
  width: number;
  height: number;
  /** Repeats across (u) and down (v): a seamless layer; or clamps at its edges. */
  wrapU: boolean;
  wrapV: boolean;
  /** WebP quality the script encodes with. */
  quality: number;
  /** Byte budget for the shipped file. */
  maxBytes: number;
}

export const LAYER_DIR = '/textures/wormhole/';

/**
 * In the order of their texture units (shader.ts: uWall, uStreaks, uGlow). The handoff's fourth
 * layer, a galaxy band for outside the mouth, is not used: the real sky has no band in the
 * wormhole's direction, and the mouth now grows over the whole view.
 */
export const LAYERS = {
  /** The wall's colour: the galaxies smeared round the tube, amber and silver-blue. */
  wall: {
    file: 'wall-color.webp',
    source: 'wall-color.png',
    width: 2048,
    height: 1024,
    wrapU: true,
    wrapV: true,
    quality: 82,
    maxBytes: 360 * 1024,
  },
  /** Light streaks on the wall, added on top, running down the tube faster than the wall. */
  streaks: {
    file: 'wall-streaks.webp',
    source: 'wall-streaks.png',
    width: 2048,
    height: 1024,
    wrapU: true,
    wrapV: true,
    quality: 80,
    maxBytes: 160 * 1024,
  },
  /** The far end's glow, centred on it. */
  glow: {
    file: 'far-glow.webp',
    source: 'far-glow.png',
    width: 512,
    height: 512,
    wrapU: false,
    wrapV: false,
    quality: 85,
    maxBytes: 32 * 1024,
  },
} as const satisfies Record<string, LayerSpec>;

export type LayerName = keyof typeof LAYERS;
export const LAYER_NAMES = Object.keys(LAYERS) as LayerName[];

/**
 * The three together: the sum of their budgets (wall 360, streaks 160, glow 32), 552 KB,
 * against /journey's 4 MB (and only after the visitor asks). They ship at 153 KB.
 */
export const LAYERS_MAX_BYTES = 552 * 1024;

export interface TunnelLayers {
  /** Every layer is on the GPU: the shader can draw with them. */
  readonly ready: boolean;
  /**
   * Upload the next decoded layer, if any. Call only when an upload can't be seen (the tunnel
   * is off screen) or felt (the page is at rest).
   */
  upload(): void;
  /** Bind the textures to units `first` on, in LAYER_NAMES' order. */
  bind(first: number): void;
  /** Delete the textures and drop what is still on its way. */
  dispose(): void;
}

/** The fetched files, kept compressed across renderers: a rebuild decodes, never refetches. */
const files = new Map<LayerName, Promise<Blob>>();

const fetchLayer = (name: LayerName): Promise<Blob> => {
  let file = files.get(name);
  if (!file) {
    file = fetch(LAYER_DIR + LAYERS[name].file).then((r) => {
      if (!r.ok) throw new Error(`${r.status} for ${LAYERS[name].file}`);
      return r.blob();
    });
    // A failed fetch can be tried again by the next renderer.
    file.catch(() => files.delete(name));
    files.set(name, file);
  }
  return file;
};

type Decoded = ImageBitmap | HTMLImageElement;

/** Off the main thread where the browser can (createImageBitmap), else an image's decode(). */
const decode = async (blob: Blob): Promise<Decoded> => {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob, {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      });
    } catch {
      // Some engines refuse the options; the plain image below still works.
    }
  }
  const img = new Image();
  const url = URL.createObjectURL(blob);
  try {
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
};

/**
 * Start loading the layers into `gl`. Nothing reaches the GPU until upload() is called.
 */
export function loadTunnelLayers(gl: WebGLRenderingContext): TunnelLayers {
  let alive = true;
  const decoded = new Map<LayerName, Decoded>();
  const textures = new Map<LayerName, WebGLTexture>();
  // Anisotropic filtering keeps the wall sharp where it runs away from the eye, at a slant.
  const aniso =
    gl.getExtension('EXT_texture_filter_anisotropic') ??
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso = aniso
    ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)
    : 0;

  for (const name of LAYER_NAMES) {
    fetchLayer(name)
      .then(decode)
      .then((img) => {
        // A layer that lands after the context was let go is closed, never kept: dispose()
        // has already cleared what it held, so nothing can upload into a lost context.
        if (alive) decoded.set(name, img);
        else if ('close' in img) img.close();
      })
      .catch(() => {
        // No layer, no switch: the procedural tunnel stays.
      });
  }

  return {
    get ready() {
      return textures.size === LAYER_NAMES.length;
    },
    upload() {
      const next = LAYER_NAMES.find((n) => decoded.has(n) && !textures.has(n));
      if (!next) return;
      const img = decoded.get(next);
      const tex = gl.createTexture();
      if (!img || !tex) return;
      decoded.delete(next);
      const spec = LAYERS[next];
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      // Trilinear: the far end of the tube shrinks the wall many times over, and without
      // mipmaps its detail would alias into a moire.
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, spec.wrapU ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, spec.wrapV ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      if (aniso && maxAniso > 1)
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if ('close' in img) img.close();
      textures.set(next, tex);
    },
    bind(first) {
      LAYER_NAMES.forEach((name, i) => {
        gl.activeTexture(gl.TEXTURE0 + first + i);
        gl.bindTexture(gl.TEXTURE_2D, textures.get(name) ?? null);
      });
      gl.activeTexture(gl.TEXTURE0);
    },
    dispose() {
      alive = false;
      for (const tex of textures.values()) gl.deleteTexture(tex);
      textures.clear();
      for (const img of decoded.values()) if ('close' in img) img.close();
      decoded.clear();
    },
  };
}
