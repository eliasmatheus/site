// Renders the passage's stills for machines that draw WebGL on the CPU or not at all
// (src/scenes/software-gl.ts): one picture per stop, A to G with B1 and B2 (docs/cenas/horizon.md and
// docs/cenas/the-fall.md, "Prova de movimento"), wide (desktop) and tall (phone), into
// public/images/passage/. They are frames of the real scenes, drawn on a GPU, with the copy and
// the header hidden: the scenes put their own copy over them. Exits 1 over the byte budget.
//
//   npm run build && npm run preview -- --port 4391 &
//   node scripts/passage-stills.mjs [http://localhost:4391]
//
// Needs a machine with a GPU (headless Chromium with ANGLE on Metal here).
import { mkdir, stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'http://localhost:4391';
const OUT = new URL('../public/images/passage/', import.meta.url);
const LETTERS = ['a', 'b', 'b1', 'b2', 'c', 'd', 'e', 'f', 'g'];
/** Per file. */
const MAX_BYTES = 160_000;
const SHAPES = [
  { name: 'wide', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, quality: 62 },
  {
    name: 'tall',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    quality: 62,
  },
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
let over = false;
for (const { name, quality, ...shape } of SHAPES) {
  const page = await browser.newPage(shape);
  // The Horizon's raw shader and The fall's lattice at full detail, not at a test floor.
  await page.goto(`${BASE}/journey#the-fall`);
  await page.addStyleTag({
    content: `[data-header], [data-beat], [data-eject], [data-intro], [data-hint], [data-glimpse] { visibility: hidden !important; }`,
  });
  await page.keyboard.press('Shift');
  await page.waitForTimeout(2500);
  // F is The fall's first stop; one stop is one step of scroll in every staging mode.
  const f = await page.evaluate(() => window.scrollY);
  const mode = await page.evaluate(() =>
    document.querySelector('[data-mode]')?.getAttribute('data-mode'),
  );
  const step = mode === 'fly' ? 1000 : mode === 'stack' ? 600 : 400;
  for (const [i, letter] of LETTERS.entries()) {
    await page.evaluate((y) => window.scrollTo(0, y), f + (i - 7) * step);
    // The renderer swap in the dark before D takes a moment; then the light settles.
    await page.waitForTimeout(i === 5 ? 4500 : 3000);
    const png = await page.screenshot();
    const file = new URL(`${letter}-${name}.webp`, OUT);
    // The lattice is all fine detail: lower the quality until it fits the budget.
    let q = quality;
    let size = Infinity;
    while (size > MAX_BYTES && q >= 30) {
      await sharp(png).webp({ quality: q, effort: 6 }).toFile(file.pathname);
      ({ size } = await stat(file));
      if (size > MAX_BYTES) q -= 6;
    }
    console.log(`${letter}-${name}.webp ${size} bytes (quality ${q})`);
    if (size > MAX_BYTES) over = true;
  }
  await page.close();
}
await browser.close();
if (over) {
  console.error(`Over the budget of ${MAX_BYTES} bytes per file.`);
  process.exit(1);
}
