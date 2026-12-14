// Renders the Earth departure's stills (public/images/earth/first-frame-{wide,tall}.webp): the
// shader's own frame at the first stop (ARRIVE), with no ship, bars, header, copy or credit.
// The ship stays a layer of its own (ship-*.webp, scripts/earth-ship-layer.mjs), drawn the same
// way, so it is not redrawn here. Rerun this whenever the first stop's picture changes (the
// camera in frame.ts, the light, the shader), so the swap from still to renderer moves nothing.
// With reduced motion, so the Earth's drift and the clock stand at zero. The byte budget is the
// size each still had when the scene shipped (12/12/2026) less its ship layer, so a still and
// its layer never weigh more than the still alone did: it takes the highest WebP quality up to
// 80 that fits, and exits 1 if none does.
//
//   npm run build && npm run preview -- --port 4391 &
//   node scripts/earth-stills.mjs [http://localhost:4391]
//
// Needs a machine with a GPU (headless Chromium with ANGLE on Metal here).
import { stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'http://localhost:4391';
const OUT = new URL('../public/images/earth/', import.meta.url);
// The stills are sized by height and centred (Earth.astro), so each is rendered on a screen of
// its own shape: wide 2.4:1 (the WIDE shot), tall 0.7:1 (the TALL shot, frame.ts).
const SHAPES = [
  { name: 'wide', viewport: { width: 1920, height: 800 }, quality: 80, maxBytes: 57_744 - 4_988 },
  { name: 'tall', viewport: { width: 900, height: 1286 }, quality: 80, maxBytes: 43_990 - 4_362 },
];

/** The renderer reports a GPU, so the scene builds on any machine that has one. */
const maskGpu = () => {
  for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const get = C.prototype.getParameter;
    C.prototype.getParameter = function (name) {
      // UNMASKED_RENDERER_WEBGL
      if (name === 0x9246) return 'Still GPU';
      return get.call(this, name);
    };
  }
};

const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
let over = false;
for (const { name, quality, maxBytes, viewport } of SHAPES) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  await page.addInitScript(maskGpu);
  // The anchor lands on the Earth's first stop.
  await page.goto(`${BASE}/journey#earth`);
  await page.locator('[data-stage][data-active="earth"]').waitFor({ timeout: 60_000 });
  await page.mouse.move(viewport.width / 2, viewport.height / 2);
  await page.waitForFunction(
    () => document.querySelector('[data-scene="earth"]')?.hasAttribute('data-ready'),
    null,
    { timeout: 60_000 },
  );
  // Only the planet: the ship is a layer of its own.
  await page.addStyleTag({
    content: `[data-header], .earth .copy, .earth .bars, .earth .credit, .earth .fx,
      .earth .still, astro-dev-toolbar { visibility: hidden !important; }
      .earth .gl { transition: none !important; opacity: 1 !important; }`,
  });
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let left = 30;
        const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
  );
  const png = await page.locator('[data-scene="earth"]').screenshot();
  // The highest quality from `quality` down that keeps the still in its budget.
  const file = new URL(`first-frame-${name}.webp`, OUT);
  let q = quality;
  let size = Infinity;
  for (; q >= 50; q -= 2) {
    await sharp(png).webp({ quality: q, effort: 6 }).toFile(file.pathname);
    ({ size } = await stat(file));
    if (size <= maxBytes) break;
  }
  console.log(`first-frame-${name}.webp q${q} ${size} bytes (budget ${maxBytes})`);
  if (size > maxBytes) over = true;
  await page.close();
}
await browser.close();
if (over) {
  console.error('Over the byte budget.');
  process.exit(1);
}
