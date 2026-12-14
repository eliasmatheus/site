import { expect, test, type Page } from '@playwright/test';
import { SCENES } from '../../src/scenes/registry';
import { framesPass, softwareGpu, stopsFor } from './stage';

// The Earth departure (src/scenes/earth/Earth.astro) says one line at a time: the line that
// leaves is gone before the next one comes in. The page is moved through the whole scene in
// small steps, down and back up, fast (a few frames a step, so a line is still fading as the
// next is called) and slow (a step every quarter second, in the middle of the fades), while a
// counter in the page reads every frame how many lines show.

/** Starts counting, every frame, the scene's lines that show (opacity over 1%). */
const watchLines = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __lines?: { most: number; seen: number[] } };
    const beats = [...document.querySelectorAll<HTMLElement>('[data-scene="earth"] [data-beat]')];
    const lines = { most: 0, seen: beats.map(() => 0) };
    w.__lines = lines;
    const tick = (): void => {
      let on = 0;
      beats.forEach((b, i) => {
        const css = getComputedStyle(b);
        const alpha = css.visibility === 'visible' ? Number(css.opacity) : 0;
        if (alpha > 0.01) on++;
        lines.seen[i] = Math.max(lines.seen[i] ?? 0, alpha);
      });
      lines.most = Math.max(lines.most, on);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

const lines = (page: Page) =>
  page.evaluate(() => (window as unknown as { __lines: { most: number; seen: number[] } }).__lines);

/** Moves the page to y at once, as the scroll bar would. */
const scrollTo = (page: Page, y: number) =>
  page.evaluate((top) => {
    window.scrollTo(0, top);
    window.dispatchEvent(new Event('scroll'));
  }, y);

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`Earth departure, ${reducedMotion === 'reduce' ? 'reduced motion' : 'motion'}`, () => {
    test.use({ reducedMotion });
    test.describe.configure({ timeout: 120_000 });

    test('two lines are never on screen at once, at any scroll position, down and back up', async ({
      page,
    }) => {
      // The words are HTML: the path without a GPU, as the CI's runners take it, is enough.
      await softwareGpu(page);
      await page.goto('/journey');
      await expect(page.locator('[data-stage]')).toHaveAttribute('data-ready', '', {
        timeout: 30_000,
      });
      // The first sign of a visitor: the scenes may build.
      await page.mouse.move(100, 100).catch(() => {});
      const stops = await stopsFor(page);
      const ids = SCENES.flatMap((s) => s.stops.map(() => s.id));
      const first = ids.indexOf('earth');
      const last = ids.lastIndexOf('earth');
      // From the stop before the scene to the stop after it.
      const from = stops[first - 1] ?? 0;
      const to = stops[last + 1] ?? stops[last] ?? 0;
      expect(to).toBeGreaterThan(from);
      await watchLines(page);

      const sweep = async (steps: number, wait: (page: Page) => Promise<unknown>) => {
        const at = (k: number) => Math.round(from + ((to - from) * k) / steps);
        for (let k = 0; k <= steps; k++) {
          await scrollTo(page, at(k));
          await wait(page);
        }
        for (let k = steps; k >= 0; k--) {
          await scrollTo(page, at(k));
          await wait(page);
        }
      };
      await sweep(48, (p) => framesPass(p, 2));
      await sweep(24, (p) => p.waitForTimeout(250));

      const { most, seen } = await lines(page);
      // Not a sweep that missed the words: each line showed in full at some point.
      expect(seen.length, 'the lines').toBeGreaterThanOrEqual(2);
      for (const [i, alpha] of seen.entries()) {
        expect(alpha, `line ${i} showed`).toBeGreaterThan(0.99);
      }
      expect(most, 'lines on screen at once').toBe(1);
    });
  });
}
