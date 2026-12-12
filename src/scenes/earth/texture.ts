/**
 * The Earth's day map: NASA's Blue Marble (public domain; the Wikimedia Commons copies of
 * "Whole_world_-_land_and_oceans_12000.jpg", 24000x12000, for the ground and "Land_ocean_ice_cloud_hires.jpg",
 * 8192x4096, for the clouds), cropped to the part of the world a shot can see and squeezed
 * into a power-of-two texture so it can have mipmaps in WebGL1 (the limb shrinks the map many
 * times over).
 *
 * It is the journey's alone: the renderer asks for it when it is built, which only happens
 * once the visitor is on the journey and the scene is on screen. The landing never loads it.
 * It is fetched, decoded off the main thread and uploaded with mipmaps only while the picture
 * holds still, never inside a gesture. Until it is on the GPU the still image stays over the
 * canvas, so the planet never shows without its map. The renderer frees it with its context.
 *
 * scripts/earth-texture.mjs makes the files from the source image and checks the budget. No
 * imports: the script reads this module as it is.
 */

export interface MapSpec {
  file: string;
  /** Pixels, powers of two (mipmaps in WebGL1). */
  width: number;
  height: number;
  /** The crop, degrees: longitude west to east, latitude north to south. */
  lon: readonly [number, number];
  lat: readonly [number, number];
  /** WebP quality the script encodes with, for the colour and for the clouds (alpha). */
  quality: number;
  alphaQuality: number;
  maxBytes: number;
}

export const MAP_DIR = '/textures/earth/';

/**
 * Two maps, each cropped to what its shots can see with a margin for the Earth's drift
 * (frame.test.ts checks every stop and shape of screen falls inside): an upright phone's,
 * over South America; and the wider screens', from the Pacific to Africa. The colour is the
 * cloud-free ground (the 24000x12000 map), the clear sky is in the
 * alpha channel (1 less the clouds: the cloudy map over the clear one), so the shader can
 * thin the clouds out.
 * The tall map is smaller: its shot covers less of the world, and it saves the download and
 * the GPU memory on a phone.
 */
export const MAPS = {
  tall: {
    file: 'day-tall.webp',
    width: 1024,
    height: 1024,
    lon: [-132, -4],
    lat: [55, -35],
    quality: 76,
    alphaQuality: 50,
    maxBytes: 320 * 1024,
  },
  wide: {
    file: 'day-wide.webp',
    width: 2048,
    height: 1024,
    lon: [-136, 32],
    lat: [64, -34],
    quality: 74,
    alphaQuality: 50,
    maxBytes: 640 * 1024,
  },
} as const satisfies Record<string, MapSpec>;

/** Both maps: a visitor only ever loads the one for their screen. */
export const MAPS_MAX_BYTES = 960 * 1024;

export type MapName = keyof typeof MAPS;

/** The map a screen of this shape (width over height) needs: narrower than 4:5, the tall one. */
export const mapFor = (aspect: number): MapName => (aspect < 0.8 ? 'tall' : 'wide');

export interface EarthMap {
  readonly name: MapName;
  /** On the GPU: the shader can draw the planet. */
  readonly ready: boolean;
  /** The file did not come: the still stays. */
  readonly failed: boolean;
  /** Upload if decoded. Call only while the picture holds still. */
  upload(): void;
  bind(unit: number): void;
  dispose(): void;
}

/** Fetched files, kept compressed across renderers: a rebuild decodes, never refetches. */
const files = new Map<MapName, Promise<Blob>>();

const fetchMap = (name: MapName): Promise<Blob> => {
  let file = files.get(name);
  if (!file) {
    file = fetch(MAP_DIR + MAPS[name].file).then((r) => {
      if (!r.ok) throw new Error(`${r.status} for ${MAPS[name].file}`);
      return r.blob();
    });
    file.catch(() => files.delete(name));
    files.set(name, file);
  }
  return file;
};

type Decoded = ImageBitmap | HTMLImageElement;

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

export function loadEarthMap(gl: WebGLRenderingContext, name: MapName): EarthMap {
  let alive = true;
  let decoded: Decoded | null = null;
  let texture: WebGLTexture | null = null;
  let failed = false;
  const aniso =
    gl.getExtension('EXT_texture_filter_anisotropic') ??
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso = aniso
    ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)
    : 0;
  fetchMap(name)
    .then(decode)
    .then((img) => {
      // Landing after the context was let go: closed, never uploaded.
      if (alive) decoded = img;
      else if ('close' in img) img.close();
    })
    .catch(() => {
      failed = true;
    });
  return {
    name,
    get ready() {
      return texture !== null;
    },
    get failed() {
      return failed;
    },
    upload() {
      if (!decoded || texture) return;
      const img = decoded;
      const tex = gl.createTexture();
      if (!tex) return;
      decoded = null;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso && maxAniso > 1)
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if ('close' in img) img.close();
      texture = tex;
    },
    bind(unit) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.activeTexture(gl.TEXTURE0);
    },
    dispose() {
      alive = false;
      if (texture) gl.deleteTexture(texture);
      texture = null;
      if (decoded && 'close' in decoded) decoded.close();
      decoded = null;
    },
  };
}
