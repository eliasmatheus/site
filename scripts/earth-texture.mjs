// Makes the Earth departure's day maps (src/scenes/earth/texture.ts, MAPS) from NASA's Blue
// Marble, in public/textures/earth/, and checks each against its byte budget and the total.
// Exits 1 over budget, so a bad export never ships.
//
//   node scripts/earth-texture.mjs <ground.jpg> <clouds.jpg>
//
// <ground.jpg>: "Whole_world_-_land_and_oceans_12000.jpg" (24000x12000, cloud free).
// <clouds.jpg>: "Land_ocean_ice_cloud_hires.jpg" (8192x4096, the same world with clouds).
// Both from Wikimedia Commons, public domain (NASA Visible Earth). The colour of each map is
// the clear ground; its alpha is the clear sky (1 less the clouds, the cloudy map's brightness
// over the clear one's). Stored that way round, an open sky is opaque: WebP keeps the colour
// of opaque pixels, where the ground shows, and `exact` keeps it under the thickest clouds too.
//
// Needs Node 22.18 or later, which loads the TypeScript module without a build step.
import { mkdir, stat, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const { MAPS, MAPS_MAX_BYTES } = await import('../src/scenes/earth/texture.ts');
const OUT = new URL('../public/textures/earth/', import.meta.url);
const [groundPath, cloudsPath] = process.argv.slice(2);
if (!groundPath || !cloudsPath) {
  console.error('Usage: node scripts/earth-texture.mjs <ground.jpg> <clouds.jpg>');
  process.exit(2);
}

/** The crop of an equirectangular world map, resized to w x h, as raw RGB. */
async function crop(path, { lon, lat, width, height }) {
  const img = sharp(path, { limitInputPixels: false });
  const { width: W, height: H } = await img.metadata();
  const x0 = Math.round(((lon[0] + 180) / 360) * W);
  const x1 = Math.round(((lon[1] + 180) / 360) * W);
  const y0 = Math.round(((90 - lat[0]) / 180) * H);
  const y1 = Math.round(((90 - lat[1]) / 180) * H);
  return img
    .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer();
}

const lum = (b, i) => (0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2]) / 255;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

await mkdir(OUT, { recursive: true });
let total = 0;
let over = false;
for (const [name, spec] of Object.entries(MAPS)) {
  const [ground, clouds] = await Promise.all([crop(groundPath, spec), crop(cloudsPath, spec)]);
  const n = spec.width * spec.height;
  const rgba = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const g = lum(ground, i * 3);
    const c = lum(clouds, i * 3);
    // How much brighter the cloudy map is than the clear one, out of the room left for it.
    const a = smooth(0.06, 0.95, (c - g) / Math.max(0.05, 1 - g));
    rgba[i * 4] = ground[i * 3];
    rgba[i * 4 + 1] = ground[i * 3 + 1];
    rgba[i * 4 + 2] = ground[i * 3 + 2];
    rgba[i * 4 + 3] = Math.round((1 - a) * 255);
  }
  const file = new URL(spec.file, OUT);
  const webp = await sharp(rgba, { raw: { width: spec.width, height: spec.height, channels: 4 } })
    .webp({
      quality: spec.quality,
      alphaQuality: spec.alphaQuality,
      effort: 6,
      smartSubsample: true,
      exact: true,
    })
    .toBuffer();
  await writeFile(file, webp);
  const { size } = await stat(file);
  total += size;
  const ok = size <= spec.maxBytes;
  over ||= !ok;
  console.log(
    `${ok ? 'ok  ' : 'OVER'} ${name}: ${spec.file} ${spec.width}x${spec.height}, ${(size / 1024).toFixed(1)} KB of ${spec.maxBytes / 1024} KB`,
  );
}
const ok = total <= MAPS_MAX_BYTES;
over ||= !ok;
console.log(
  `${ok ? 'ok  ' : 'OVER'} total ${(total / 1024).toFixed(1)} KB of ${MAPS_MAX_BYTES / 1024} KB`,
);
process.exit(over ? 1 : 0);
