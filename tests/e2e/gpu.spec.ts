import { expect, test, type Page } from '@playwright/test';
import { SCENES } from '../../src/scenes/registry';
import { fixedQuality, jump, stopsFor } from './stage';

// The GPU path, which the CI's runners never take on their own: they draw WebGL on the CPU, and
// the scenes built on three.js keep their stills there (src/scenes/software-gl.ts). Here the
// renderer's name is masked so every scene builds. Heavy on a CPU: on CI these run only on a
// manual run (the GPU lane in .github/workflows/ci.yml), with `npx playwright test --grep @gpu`,
// and run locally on a real GPU in seconds.

/** The renderer reports a GPU (not a CPU one), so every WebGL scene builds its renderer. */
const maskGpu = (page: Page) =>
  page.addInitScript(() => {
    for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const get = C.prototype.getParameter;
      C.prototype.getParameter = function (this: WebGLRenderingContext, name: number) {
        // UNMASKED_RENDERER_WEBGL
        if (name === 0x9246) return 'Test GPU';
        return get.call(this, name) as unknown;
      } as typeof get;
    }
  });

/**
 * The fall's projection against its canvas, once its renderer draws: the aspect the camera
 * projects with (a test hook, src/scenes/the-fall/world.ts) and the canvas's own.
 */
const fallAspect = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>(
      '[data-scene="the-fall"] canvas[data-test-aspect]',
    );
    if (!c?.isConnected || !c.clientHeight) return null;
    return {
      camera: Number(c.dataset['testAspect']),
      canvas: Number((c.clientWidth / c.clientHeight).toFixed(4)),
    };
  });

test.describe('with a GPU @gpu', () => {
  test.describe.configure({ timeout: 420_000, retries: 0 });
  test.use({ deviceScaleFactor: 1 });

  test('leaving the coast while it warms up throws nothing', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the CI runner draws WebGL in Chromium');
    await maskGpu(page);
    // When the painting gets its WebGL context: its warm-up (textures, then shaders) follows.
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string) {
        // eslint-disable-next-line prefer-rest-params
        const ctx = get.apply(this, arguments as unknown as Parameters<typeof get>);
        if (ctx && id.startsWith('webgl') && this.matches('[data-scene="start"] canvas')) {
          (window as unknown as { startGl?: number }).startGl ??= performance.now();
        }
        return ctx;
      } as typeof get;
    });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 640, height: 400 });
    // The visitor goes on at a different moment of the warm-up each time (issue #114 review).
    for (const wait of [0, 50, 100, 150, 200, 250, 300, 400]) {
      await page.goto('/journey');
      await page.mouse.move(200, 200);
      await page.waitForFunction(() => (window as unknown as { startGl?: number }).startGl, null, {
        timeout: 60_000,
      });
      await page.waitForTimeout(wait);
      // Straight to the end of the journey: another scene takes the context, the coast goes.
      await page.evaluate(() => {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
        window.dispatchEvent(new Event('scroll'));
      });
      await expect(page.locator('[data-stage]')).not.toHaveAttribute('data-active', 'start', {
        timeout: 60_000,
      });
      await page.waitForTimeout(600);
      expect(errors, `gone on ${wait} ms into the warm-up`).toEqual([]);
    }
  });

  test('The fall projects at its canvas aspect going down, back up and down again', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'the CI runner draws WebGL in Chromium');
    await maskGpu(page);
    await fixedQuality(page);
    // Small, so the CPU of a runner can draw it.
    await page.setViewportSize({ width: 640, height: 400 });
    await page.goto('/journey');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-ready', '', {
      timeout: 30_000,
    });
    // The first sign of a visitor: the scenes may build.
    await page.mouse.move(200, 200);
    const stops = await stopsFor(page);
    const STOPS = SCENES.flatMap((s) => s.stops.map(() => s.id));
    const fall = STOPS.indexOf('the-fall');
    const before = fall - 1;
    for (const [leg, stop] of [
      ['down', fall],
      ['back up', before],
      ['down again', fall],
      ['back up again', before],
      ['down once more', fall + 1],
    ] as const) {
      await jump(page, stops[stop] ?? 0, stop);
      if (STOPS[stop] !== 'the-fall') continue;
      await expect(page.locator('[data-scene="the-fall"]')).toHaveAttribute('data-ready', '', {
        timeout: 120_000,
      });
      // The canvas's own aspect, not the window's: the stage has a minimum height.
      await expect
        .poll(
          async () => {
            const a = await fallAspect(page);
            return a ? Math.abs(a.camera - a.canvas) : null;
          },
          { message: `${leg}: the projection fits the canvas`, timeout: 60_000 },
        )
        .toBeLessThan(0.005);
    }
  });
});
