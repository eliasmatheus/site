// Renders the Start's waiting traveller: the first frame of the 3D traveller
// (public/models/start/traveller.glb), alone on a clear canvas, in the painting's own frame
// (1672 by 941, like bg.webp; saved at three quarters of that, the CSS scales it with the
// painting), into public/models/start/painting/traveller.webp. The scene's waiting plate
// (Start.astro) lays it over the painting, so he is there before the 3D one is loaded, in the
// pose and place the 3D one starts from. Where the painting's foreground covers him, he is cut
// out. Run it again when the model, its pose, its light or its place in the painting change.
//
//   npm run dev -- --port 4392 &
//   node scripts/start-silhouette.mjs [http://localhost:4392]
//
// Needs the dev server (the ?silhouette query only works there) and a machine with a GPU
// (headless Chromium with ANGLE on Metal here). Exits 1 over the byte budget.
import { stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'http://localhost:4392';
const OUT = new URL('../public/models/start/painting/traveller.webp', import.meta.url);
/** It loads with the painting, before the scene draws: keep it small. */
const MAX_BYTES = 48_000;
/** Saved width: three quarters of the painting's. It stands in for half a second or so. */
const WIDTH = 1254;

const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
// The first live frame: the clip at its start, no parallax, the pointer at rest.
await page.goto(`${BASE}/journey?silhouette&still&t=0&par=0`);
const png = await page.waitForFunction(
  () => document.querySelector('[data-scene="start"]')?.getAttribute('data-silhouette'),
  null,
  { timeout: 60_000 },
);
const url = String(await png.jsonValue());
await browser.close();

const raw = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
await sharp(raw)
  .resize(WIDTH)
  .webp({ quality: 52, alphaQuality: 60, effort: 6 })
  .toFile(OUT.pathname);
const { size } = await stat(OUT);
console.log(`traveller.webp: ${size} bytes`);
if (size > MAX_BYTES) {
  console.error(`over the budget of ${MAX_BYTES} bytes`);
  process.exit(1);
}
