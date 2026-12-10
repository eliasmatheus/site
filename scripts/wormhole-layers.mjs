// Converts the tunnel's painted layers (PNG, from the handoff) into the WebP files the site
// ships, in public/textures/wormhole/, and checks each against its byte budget and the total
// (src/scenes/horizon/layers.ts, LAYERS and LAYERS_MAX_BYTES). Exits 1 over budget or on a
// layer of the wrong size, so a bad export never ships.
//
//   node scripts/wormhole-layers.mjs <folder with the PNGs>
//   node scripts/wormhole-layers.mjs --test   (writes the test patterns instead)
//
// Needs Node 22.18 or later, which loads the TypeScript module without a build step.
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const { LAYERS, LAYERS_MAX_BYTES } = await import('../src/scenes/horizon/layers.ts');
const OUT = new URL('../public/textures/wormhole/', import.meta.url);
const arg = process.argv[2];
if (!arg) {
  console.error('Usage: node scripts/wormhole-layers.mjs <folder with the PNGs> | --test');
  process.exit(2);
}

/**
 * Test patterns, seamless where the layer wraps (whole periods across and down), so the
 * mapping, the seams and the mipmaps can be checked before the painted layers are in: the
 * wall in amber and silver-blue bands with a grid, sparse streaks, a band, a radial glow.
 */
function testPattern(name, { width: w, height: h }) {
  const px = Buffer.alloc(w * h * 3);
  const TAU = Math.PI * 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      let r;
      let g;
      let b;
      if (name === 'wall') {
        const warm = 0.5 + 0.5 * Math.sin(TAU * (u * 2 + v));
        const band = Math.pow(0.5 + 0.5 * Math.sin(TAU * (v * 4 + 0.3 * Math.sin(TAU * u * 3))), 3);
        const grid = (x % 128 < 2 || y % 128 < 2) * 0.25;
        r = (0.06 + 0.5 * band * warm + grid) * 255;
        g = (0.08 + 0.35 * band + grid) * 255;
        b = (0.14 + 0.5 * band * (1 - warm) + grid) * 255;
      } else if (name === 'streaks') {
        const col = Math.floor(u * 256);
        const lit = Math.sin(col * 12.9898) * 43758.5453;
        const on = lit - Math.floor(lit) > 0.85;
        const along = 0.5 + 0.5 * Math.sin(TAU * (v * 2 + col * 0.37));
        const k = on ? Math.pow(along, 4) * (1 - Math.abs(((u * 256) % 1) - 0.5) * 2) : 0;
        r = k * 170;
        g = k * 200;
        b = k * 255;
      } else if (name === 'band') {
        const core = Math.exp(-Math.pow((v - 0.5) / 0.08, 2));
        const dust = 0.6 + 0.4 * Math.sin(TAU * u * 6) * Math.sin(TAU * u * 11);
        r = core * dust * 230;
        g = core * dust * 170;
        b = core * dust * 120 + Math.exp(-Math.abs(v - 0.5) * 8) * 40;
      } else {
        const d = Math.hypot(u - 0.5, v - 0.5);
        const k = Math.exp(-d * 9) + 0.6 * Math.exp(-Math.pow(d / 0.03, 2));
        r = k * 150;
        g = k * 210;
        b = k * 255;
      }
      const i = (y * w + x) * 3;
      px[i] = Math.min(255, r);
      px[i + 1] = Math.min(255, g);
      px[i + 2] = Math.min(255, b);
    }
  }
  return sharp(px, { raw: { width: w, height: h, channels: 3 } });
}

await mkdir(OUT, { recursive: true });
let total = 0;
let over = false;
for (const [name, spec] of Object.entries(LAYERS)) {
  const image = arg === '--test' ? testPattern(name, spec) : sharp(join(arg, spec.source));
  const meta = await image.metadata();
  if (arg !== '--test' && (meta.width !== spec.width || meta.height !== spec.height)) {
    console.error(
      `${spec.source}: ${meta.width}x${meta.height}, expected ${spec.width}x${spec.height}`,
    );
    over = true;
    continue;
  }
  const webp = await image
    .removeAlpha()
    .webp({ quality: spec.quality, effort: 6, smartSubsample: true })
    .toBuffer();
  const out = new URL(spec.file, OUT);
  await writeFile(out, webp);
  const bytes = (await stat(out)).size;
  total += bytes;
  const fits = bytes <= spec.maxBytes;
  over ||= !fits;
  console.log(
    `${spec.file}: ${(bytes / 1024).toFixed(1)} KB of ${(spec.maxBytes / 1024).toFixed(0)} KB${fits ? '' : '  OVER'}`,
  );
}
const fits = total <= LAYERS_MAX_BYTES;
console.log(
  `total: ${(total / 1024).toFixed(1)} KB of ${(LAYERS_MAX_BYTES / 1024).toFixed(0)} KB${fits ? '' : '  OVER'}`,
);
process.exit(over || !fits ? 1 : 0);
