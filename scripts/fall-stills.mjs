// Renders The fall's stills for machines that draw WebGL on the CPU (src/scenes/software-gl.ts):
// one view of the shaft per stop, from its title to the first computer, each with that stop's
// memory in sight, wide (desktop) and tall (phone), into public/images/the-fall/. They are
// frames of the real scene, drawn on a GPU, with the copy hidden: the scene puts its own copy
// over them. Exits 1 over the byte budget, so a heavy export never ships.
//
//   npm run build && npm run preview -- --port 4391 &
//   node scripts/fall-stills.mjs [http://localhost:4391]
//
// Needs a machine with a GPU (headless Chromium with ANGLE on Metal here).
import { mkdir, stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'http://localhost:4391';
const OUT = new URL('../public/images/the-fall/', import.meta.url);
/** The title, the four memories and the first computer: the stops before the old screen. */
const VIEWS = 6;
/** Per file. */
const MAX_BYTES = 160_000;
const SHAPES = [
  { name: 'wide', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, quality: 60 },
  {
    name: 'tall',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    quality: 64,
  },
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
let over = false;
for (const { name, quality, ...shape } of SHAPES) {
  const page = await browser.newPage(shape);
  await page.goto(`${BASE}/journey#the-fall`);
  // Only the picture: no header, no copy, no old computer's screen.
  await page.addStyleTag({
    content: `[data-header], [data-scene="the-fall"] > :not(canvas) { visibility: hidden !important; }`,
  });
  const scene = page.locator('[data-scene="the-fall"]');
  // A sign of a visitor loads three.js (src/scenes/the-fall/controller.ts).
  await page.keyboard.press('Shift');
  await scene.locator('canvas').first().waitFor();
  await page.waitForFunction(
    () => document.querySelector('[data-scene="the-fall"]')?.hasAttribute('data-ready'),
    null,
    { timeout: 30_000 },
  );
  for (let i = 0; i < VIEWS; i++) {
    if (i > 0) await page.keyboard.press('ArrowDown');
    // The glide lands and the fall's speed settles to nothing.
    await page.waitForTimeout(3500);
    const png = await page.screenshot();
    const file = new URL(`stop-${i}-${name}.webp`, OUT);
    await sharp(png).webp({ quality, effort: 6 }).toFile(file.pathname);
    const { size } = await stat(file);
    console.log(`stop-${i}-${name}.webp ${size} bytes`);
    if (size > MAX_BYTES) over = true;
  }
  await page.close();
}
await browser.close();
if (over) {
  console.error(`Over the budget of ${MAX_BYTES} bytes per file.`);
  process.exit(1);
}
