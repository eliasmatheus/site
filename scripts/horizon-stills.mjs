// Renders the Horizon's first-paint stills (public/images/horizon/first-frame-{wide,tall}.webp):
// the shader's own frame at the first stop (p = 0), the ship and the Sun's glow included, with
// no bars, header or copy. They stand in until the shader draws the same frame, and without
// WebGL; src/scenes/horizon/Horizon.astro sizes them the way the camera frames the planet (wide:
// cover on a 16:10 frame; tall: by height). Rerun it whenever the opening frame changes (the
// camera in saturn.ts, the ship's pose, the shader's light), so the swap never moves anything.
// Exits 1 over the byte budget (the sizes the stills had when the opening was lit, 13/12/2026),
// so a heavier export never ships.
//
//   npm run build && npm run preview -- --port 4391 &
//   node scripts/horizon-stills.mjs [http://localhost:4391]
//
// Needs a machine with a GPU (headless Chromium with ANGLE on Metal here).
import { HORIZON_STOPS, CALM_END } from '../src/scenes/horizon/beats.ts';
import { stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'http://localhost:4391';
const OUT = new URL('../public/images/horizon/', import.meta.url);
const SHAPES = [
  // 1920 x 1200: the 1440 x 900 design screen at 4/3, enough for 1920 x 1080.
  {
    name: 'wide',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1920 / 1440,
    quality: 74,
    maxBytes: 11_814,
  },
  // 750 x 1623: the 390 x 844 design screen at about 2x.
  {
    name: 'tall',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 750 / 390,
    isMobile: true,
    hasTouch: true,
    quality: 74,
    maxBytes: 8_362,
  },
];

const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
let over = false;
for (const { name, quality, maxBytes, ...shape } of SHAPES) {
  const page = await browser.newPage(shape);
  // The anchor lands on the Horizon's first stop, p = 0.
  await page.goto(`${BASE}/journey#horizon`);
  await page.locator('[data-stage][data-active="horizon"]').waitFor({ timeout: 60_000 });
  // A first sign of a visitor builds the shader; the pointer rests in the middle, so the
  // camera's small parallax is zero.
  const { width, height } = shape.viewport;
  await page.mouse.move(width / 2, height / 2);
  await page.waitForFunction(
    () => document.querySelector('[data-scene="horizon"]')?.hasAttribute('data-ready'),
    null,
    { timeout: 60_000 },
  );
  // Only the picture: no header, no copy, no bars, no hint; the canvas without its fade in.
  await page.addStyleTag({
    content: `[data-header], .horizon .copy, .horizon .bars, .horizon .hint,
      .horizon [data-no-webgl], astro-dev-toolbar { visibility: hidden !important; }
      .horizon .gl { transition: none !important; }`,
  });
  // Two seconds of frames: the quality settles and the flare is drawn.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let left = 120;
        const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
  );
  const png = await page.locator('[data-scene="horizon"]').screenshot();
  const file = new URL(`first-frame-${name}.webp`, OUT);
  await sharp(png).webp({ quality, effort: 6, smartSubsample: true }).toFile(file.pathname);
  const { size } = await stat(file);
  console.log(`first-frame-${name}.webp ${size} bytes`);
  if (size > maxBytes) over = true;
  const start = await page.evaluate(() => scrollY);
  const mode = await page.locator('[data-stage]').getAttribute('data-mode');
  const step = mode === 'fly' ? 1000 : 600;
  for (let i = 1; i < HORIZON_STOPS.indexOf(CALM_END); i++) {
    await page.evaluate((y) => scrollTo(0, y), start + i * step);
    await page.waitForFunction((y) => Math.abs(scrollY - y) < 1, start + i * step);
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 35;
          function tick() {
            if (--frames) requestAnimationFrame(tick);
            else resolve();
          }
          requestAnimationFrame(tick);
        }),
    );
    const frame = await page.locator('[data-scene="horizon"]').screenshot();
    const out = new URL(`stop-${i}-${name}.webp`, OUT);
    const result = await sharp(frame)
      .resize({ width: name === 'wide' ? 1280 : 585 })
      .webp({ quality: 76, effort: 6 })
      .toFile(out.pathname);
    console.log(out.pathname, result.size);
  }
  await page.close();
}
await browser.close();
if (over) {
  console.error('Over the byte budget.');
  process.exit(1);
}
