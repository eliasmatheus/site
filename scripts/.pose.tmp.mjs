// Screenshots at given T on the plan's clock (Horizon A..E and The fall F..G).
import { chromium } from '@playwright/test';
import sharp from 'sharp';
const [which = 'd', out = '/tmp/pm/cal', list = '8.5,9.0,9.5,10.0,10.5,11,11.5'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const sh = which === 'd' ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const p = await b.newPage(sh);
await p.goto('http://localhost:4430/journey#the-fall'); await p.keyboard.press('Shift'); await p.waitForTimeout(2500);
const f = await p.evaluate(() => scrollY);
const mode = await p.evaluate(() => document.querySelector('[data-mode]')?.getAttribute('data-mode'));
const step = mode === 'fly' ? 1000 : mode === 'stack' ? 600 : 400;
const stops = [[0, -7], [1, -6], [2.4, -5], [4, -4], [6, -3], [8.5, -2], [10.5, -1], [11.5, 0], [15.5, 1]];
const sm = (x) => x * x * (3 - 2 * x);
for (const t of list.split(',').map(Number)) {
  let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [ta, ka] = stops[i], [tb, kb] = stops[i + 1];
  const u = sm(Math.min(1, Math.max(0, (t - ta) / (tb - ta))));
  await p.evaluate((y) => scrollTo(0, y), Math.round(f + (ka + (kb - ka) * u) * step));
  await p.waitForTimeout(t >= 7 && t <= 8.6 ? 4000 : 2000);
  await sharp(await p.screenshot()).resize(which === 'd' ? 480 : 200).toFile(`${out}/${which}-t${t}.png`);
}
await b.close();
