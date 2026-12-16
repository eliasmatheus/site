// Saves the Start's stills, one per stop past the first: the base and the lift-off (src/start/stops.ts),
// from the picture the site draws: the painting, the 3D traveller and the launch's layers
// (src/start/main.ts, src/start/front.ts), without the header. Without WebGL, or with one drawn by
// the CPU, and with reduced motion past the first frame, the scene shows these instead
// (Start.astro). Two shapes: 1600 by 900 and 900 by 1600, into public/images/start.
//
//   npm run dev -- --port 4392 &
//   node scripts/start-stills.mjs [http://localhost:4392]
//
// Needs the dev server (the ?still query only works there) and a machine with a GPU (headless
// Chromium with ANGLE on Metal here). Exits 1 if a still cannot fit its byte budget.
import { stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'http://localhost:4392';
const OUT = new URL('../public/images/start/', import.meta.url);
/** Per still, in bytes: Astra's plan of 14/12/2026 (four per visit, the shape at hand only). */
const SHAPES = [
  { name: 'wide', width: 1600, height: 900, max: 140_000, liftShift: 19 },
  { name: 'tall', width: 900, height: 1600, max: 110_000, liftShift: 10 },
];
const STOPS = ['base', 'lift'];

const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
let failed = false;
for (const shape of SHAPES) {
  const page = await browser.newPage({
    viewport: { width: shape.width, height: shape.height },
    deviceScaleFactor: 1,
  });
  // One frame per change, at a fixed time: the same clouds and the same stride every run.
  await page.goto(`${BASE}/journey?still&t=4&par=0`);
  const scene = page.locator('[data-scene="start"]');
  await page.mouse.move(10, 10);
  await scene.locator('canvas[data-painted]').waitFor();
  await page.waitForFunction(
    () => document.querySelector('[data-scene="start"]')?.hasAttribute('data-ready'),
    null,
    { timeout: 120_000 },
  );
  await page.addStyleTag({
    content:
      '[data-header], .rewind, [data-scene="start"] .start-next, astro-dev-toolbar { visibility: hidden !important; }',
  });
  const step = await page.evaluate(() => {
    const mode = document.querySelector('[data-stage]')?.getAttribute('data-mode');
    return mode === 'stack' ? 600 : mode === 'fade' ? 400 : 1000;
  });
  for (const [i, stop] of STOPS.entries()) {
    await page.evaluate(
      (y) => {
        window.scrollTo(0, y);
        window.dispatchEvent(new Event('scroll'));
      },
      (i + 1) * step,
    );
    // The launch's layers load after the first gesture: give them, and a frame, time.
    await page.waitForTimeout(i === 0 ? 6000 : 4000);
    let png = await scene.screenshot();
    // The lift-off's camera slides sideways (coast3d.ts, 1% of the width at LIFT), which
    // stillNozzle in launch.ts leaves out: the still is moved left by about that much, as
    // measured by stills.test.ts (Astra's compensation of 15/12/2026, the right edge mirrored),
    // so the ember leaves from its jet.
    if (stop === 'lift') {
      const { width, height } = await sharp(png).metadata();
      png = await sharp(png)
        .extract({ left: shape.liftShift, top: 0, width: width - shape.liftShift, height })
        .extend({ right: shape.liftShift, extendWith: 'mirror' })
        .png()
        .toBuffer();
    }
    const file = new URL(`still-${stop}-${shape.name}.webp`, OUT).pathname;
    let size = Infinity;
    for (const quality of [70, 62, 55, 48, 42]) {
      await sharp(png)
        .resize(shape.width, shape.height)
        .webp({ quality, effort: 6, smartSubsample: true })
        .toFile(file);
      ({ size } = await stat(file));
      if (size <= shape.max) break;
    }
    console.log(`still-${stop}-${shape.name}.webp: ${size} bytes`);
    if (size > shape.max) {
      console.error(`  over the budget of ${shape.max} bytes`);
      failed = true;
    }
  }
  await page.close();
}
await browser.close();
if (failed) process.exit(1);
