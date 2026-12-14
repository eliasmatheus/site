import { expect, test } from '@playwright/test';
import { SCENES } from '../../src/scenes/registry';
import { fixedQuality, jump, markMoving, softwareGpu, stopsFor } from './stage';

// The stills against pictures kept in the repo (stills.spec.ts-snapshots/). Without a GPU the
// scenes built on three.js show still pictures (src/scenes/software-gl.ts), the same on every
// run, so a stop can be held against a saved picture: a still gone missing, moved or cropped
// wrong fails here. Only on Chromium, only where the picture is fixed (a shader, a 3D scene and
// the 2D effects move with time: they are masked, and the Horizon, all shader, is left out).
//
// The saved pictures are made in the Playwright Docker image, the one the CI job runs in (same
// fonts, same rasterizer), never by the CI: `scripts/stills-update.sh` makes them again after a
// change on purpose. They run on a manual run and on a pull request with the `slow` label (the
// stills job in .github/workflows/ci.yml), with `npx playwright test --grep @stills`.

const STOPS = SCENES.flatMap((s) => s.stops.map((p) => ({ id: s.id, p })));
/**
 * The stops held: every one of the scenes that keep a still, The fall's every other one (its
 * views look alike), none of the Horizon's (its picture is its shader, masked whole).
 */
const HELD = STOPS.flatMap((s, i) => {
  if (s.id === 'horizon') return [];
  const fall = STOPS.findIndex((f) => f.id === 'the-fall');
  return s.id === 'the-fall' && (i - fall) % 2 === 1 ? [] : [i];
});

test.describe('the stills, as saved @stills', () => {
  test.describe.configure({ timeout: 240_000, retries: 0 });
  test.use({ deviceScaleFactor: 1 });

  test('every stop without a GPU', async ({ page, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium', 'one browser: Chromium');
    test.skip(
      process.platform !== 'linux',
      'the pictures are made on Linux: scripts/stills-update.sh',
    );
    await softwareGpu(page);
    await fixedQuality(page);
    // Small pictures: they are kept in the repo.
    if (!isMobile) await page.setViewportSize({ width: 960, height: 540 });
    await page.goto('/journey');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-ready', '', {
      timeout: 30_000,
    });
    const stops = await stopsFor(page);
    for (const i of HELD) {
      const s = STOPS[i];
      if (!s) continue;
      await jump(page, stops[i] ?? 0, i);
      // The Fall's view of this stop has come (it is loaded on arrival).
      if (s.id === 'the-fall') {
        await expect(page.locator('[data-scene="the-fall"] img[data-on]')).toHaveCount(1, {
          timeout: 30_000,
        });
      }
      // The scene has chosen: its still for good (no GPU), or its own drawing.
      if (SCENES.find((x) => x.id === s.id)?.gl) {
        await expect
          .poll(
            () =>
              page
                .locator(`[data-scene="${s.id}"]`)
                .evaluate((el) => el.hasAttribute('data-still') || el.hasAttribute('data-ready')),
            { message: `stop ${i}: ${s.id} settles on a picture`, timeout: 30_000 },
          )
          .toBe(true);
      }
      const moving = await markMoving(page);
      await expect(page, `stop ${i} (${s.id} at ${s.p})`).toHaveScreenshot(
        `stop-${String(i).padStart(2, '0')}-${s.id}.png`,
        {
          animations: 'disabled',
          caret: 'hide',
          // Drawn with time, not with the scroll: a shader, its last frame, the 2D effects.
          mask: [page.locator(moving)],
          maxDiffPixelRatio: 0.01,
          timeout: 30_000,
        },
      );
    }
  });
});
