// Renders the ring ship's layer over the Earth departure's stills (public/images/earth/ship-*.webp):
// the same size as the still, transparent but for the ship, so the still can let the ship go on
// the way out (Earth.astro) as the renderer's ship does: otherwise, with the still up through the
// dissolve into the ringed planet, two ships show at once.
//
// The ship comes from the renderer itself at the first stop (ARRIVE), with reduced motion as the
// stills are (scripts/earth-stills.mjs): the picture once with the ship and once without, and the
// layer keeps the first in a soft ellipse round where the two differ. Laid over the still it gives
// back the renderer's picture. Rerun it whenever the ship's place or pose at the first stop
// changes (src/scenes/earth/frame.ts), so the swap from still to renderer moves nothing. Exits 1
// over the byte budget (the layers' sizes when the ship was first taken out, 12/12/2026).
//
//   npm run build && npm run preview -- --port 4391 &
//   node scripts/earth-ship-layer.mjs [http://localhost:4391]
//
// Needs a machine with a GPU (headless Chromium with ANGLE on Metal here).
import { stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'http://localhost:4391';
const OUT = new URL('../public/images/earth/', import.meta.url);
// The stills' own screens (scripts/earth-stills.mjs).
const SHAPES = [
  { name: 'wide', viewport: { width: 1920, height: 800 }, maxBytes: 4_988 },
  { name: 'tall', viewport: { width: 900, height: 1286 }, maxBytes: 4_362 },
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
for (const { name, viewport, maxBytes } of SHAPES) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  await page.addInitScript(maskGpu);
  await page.goto(`${BASE}/journey#earth`);
  await page.locator('[data-stage][data-active="earth"]').waitFor({ timeout: 60_000 });
  await page.mouse.move(viewport.width / 2, viewport.height / 2);
  await page.waitForFunction(
    () => document.querySelector('[data-scene="earth"]')?.hasAttribute('data-ready'),
    null,
    { timeout: 60_000 },
  );
  await page.addStyleTag({
    content: `[data-header], .earth .copy, .earth .bars, .earth .credit, .earth .still,
      astro-dev-toolbar { visibility: hidden !important; }
      .earth .gl, .earth .fx { transition: none !important; opacity: 1 !important; }`,
  });
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          let left = 30;
          const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
          requestAnimationFrame(tick);
        }),
    );
  const raw = async () =>
    sharp(await page.locator('[data-scene="earth"]').screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  await settle();
  const { data: withShip, info } = await raw();
  await page.addStyleTag({ content: `.earth .fx { visibility: hidden !important; }` });
  await settle();
  const { data: without } = await raw();
  const { width, height } = info;
  // Where the ship is: the box round every pixel it changes.
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      let d = 0;
      for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(withShip[i + c] - without[i + c]));
      if (d > 6) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  }
  if (x1 < 0) throw new Error(`${name}: no ship in the picture`);
  // A soft ellipse that holds the whole box (its corners at 1 / sqrt(2) of the way out).
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hw = ((x1 - x0) / 2 + 4) * 1.5;
  const hh = ((y1 - y0) / 2 + 4) * 1.5;
  const layer = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const e = Math.hypot((x - cx) / hw, (y - cy) / hh);
      const a = Math.min(1, Math.max(0, (1 - e) / 0.25));
      if (a <= 0) continue;
      const i = (y * width + x) * 3;
      const j = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) layer[j + c] = withShip[i + c];
      layer[j + 3] = Math.round(a * 255);
    }
  }
  const file = new URL(`ship-${name}.webp`, OUT);
  let q = 80;
  let size = Infinity;
  for (; q >= 50; q -= 2) {
    await sharp(layer, { raw: { width, height, channels: 4 } })
      .webp({ quality: q, alphaQuality: q, effort: 6 })
      .toFile(file.pathname);
    ({ size } = await stat(file));
    if (size <= maxBytes) break;
  }
  console.log(
    `ship-${name}.webp q${q} ${size} bytes (budget ${maxBytes}), box ${x0},${y0} to ${x1},${y1}`,
  );
  if (size > maxBytes) over = true;
  await page.close();
}
await browser.close();
if (over) {
  console.error('Over the byte budget.');
  process.exit(1);
}
