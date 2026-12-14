// Takes the ring ship out of the Earth departure's stills (public/images/earth/first-frame-*.webp)
// into a layer of its own (ship-*.webp, the same size, transparent but for the ship), so the
// still can let the ship go on the way out (Earth.astro) as the renderer's ship does: otherwise,
// with the still up through the dissolve into the ringed planet, two ships show at once.
//
// Under the ship the still gets the sky back by filling its box row by row between the box's
// edges (the sky and the Earth's glow change from top to bottom here, not across). The layer
// keeps the original pixels in a softened ellipse round the ship, so laid over the filled still
// it gives back the original picture. Picks the highest quality that keeps the still and its
// layer together under what the still weighed, and exits 1 if none does. Run once on the original stills; it is not idempotent.
//
//   node scripts/earth-ship-layer.mjs
import { readFile, stat, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const DIR = new URL('../public/images/earth/', import.meta.url);
/**
 * Where the ship is in each still, in its pixels: the box's center and half size. From
 * src/scenes/earth/frame.ts (ship0, the first stop) at the still's height, the drive included.
 */
const SHAPES = [
  { name: 'wide', cx: 806, cy: 320, hw: 40, hh: 28, quality: 80 },
  { name: 'tall', cx: 314, cy: 540, hw: 46, hh: 32, quality: 80 },
];

let over = false;
for (const { name, cx, cy, hw, hh, quality } of SHAPES) {
  const src = new URL(`first-frame-${name}.webp`, DIR);
  const before = (await stat(src)).size;
  const input = await readFile(src);
  const { data, info } = await sharp(input)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const filled = Buffer.from(data);
  const layer = Buffer.alloc(width * height * 4);
  const px = (x, y, c) => data[(y * width + x) * 3 + c];
  for (let y = cy - hh; y <= cy + hh; y++) {
    // The sky on either side of the box, averaged over a few px.
    const side = (x0, dir) =>
      [0, 1, 2].map((c) => {
        let s = 0;
        for (let k = 0; k < 4; k++) s += px(x0 + dir * k, y, c);
        return s / 4;
      });
    const left = side(cx - hw - 1, -1);
    const right = side(cx + hw + 1, 1);
    for (let x = cx - hw; x <= cx + hw; x++) {
      const t = (x - (cx - hw)) / (2 * hw);
      const i = (y * width + x) * 3;
      for (let c = 0; c < 3; c++) filled[i + c] = Math.round(left[c] + (right[c] - left[c]) * t);
      // The layer: the original pixels, fully inside a soft ellipse, fading out to its edge.
      const e = Math.hypot((x - cx) / hw, (y - cy) / hh);
      const a = Math.min(1, Math.max(0, (1 - e) / 0.25));
      const j = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) layer[j + c] = data[i + c];
      layer[j + 3] = Math.round(a * 255);
    }
  }
  const ship = await sharp(layer, { raw: { width, height, channels: 4 } })
    .webp({ quality: 80, alphaQuality: 80, effort: 6 })
    .toBuffer();
  // The highest quality that keeps the still and its ship within the still's old weight.
  let still = Buffer.alloc(0);
  for (let q = quality; q >= 50; q -= 2) {
    still = await sharp(filled, { raw: { width, height, channels: 3 } })
      .webp({ quality: q, effort: 6 })
      .toBuffer();
    if (still.length + ship.length <= before) {
      console.log(`${name}: quality ${q}`);
      break;
    }
  }
  if (still.length + ship.length > before) {
    over = true;
    continue;
  }
  await writeFile(src, still);
  await writeFile(new URL(`ship-${name}.webp`, DIR), ship);
  const after = still.length + ship.length;
  console.log(`${name}: still ${still.length} + ship ${ship.length} = ${after} (was ${before})`);
  if (after > before) over = true;
}
if (over) {
  console.error('The still and its ship weigh more than the still did.');
  process.exit(1);
}
