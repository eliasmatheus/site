import { expect, test, type Page } from '@playwright/test';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { createTimeline } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';

/**
 * One live WebGL renderer at a time (src/engine/renderers.ts). Every WebGL context the page
 * opens is recorded, so the test can count the ones still alive and see whose they are.
 *
 * The test machines draw WebGL on the CPU, and Start and The fall keep a still picture there
 * instead of building their renderers (Horizon builds anyway). Locally the GPU's name is masked
 * so they all build. On CI it is not: three.js scenes built on the CPU of a shared runner
 * starve the timing tests beside them.
 */
const track = (mask: boolean): void => {
  const contexts: { gl: WebGLRenderingContext | WebGL2RenderingContext; canvas: Element }[] = [];
  (window as unknown as { __contexts: typeof contexts }).__contexts = contexts;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    ...args: Parameters<typeof getContext>
  ) {
    const ctx = getContext.apply(this, args) as RenderingContext | null;
    const isGl =
      (typeof WebGLRenderingContext !== 'undefined' && ctx instanceof WebGLRenderingContext) ||
      (typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext);
    if (isGl && !contexts.some((c) => c.gl === ctx)) contexts.push({ gl: ctx, canvas: this });
    return ctx;
  } as typeof getContext;
  const RENDERER = 0x9246; // UNMASKED_RENDERER_WEBGL
  if (!mask) return;
  for (const proto of [
    globalThis.WebGLRenderingContext?.prototype,
    globalThis.WebGL2RenderingContext?.prototype,
  ]) {
    if (!proto) continue;
    const getParameter = proto.getParameter;
    proto.getParameter = function (this: WebGLRenderingContext, p: number) {
      return p === RENDERER ? 'Test GPU' : getParameter.call(this, p);
    } as typeof getParameter;
  }
};

interface Census {
  /** Contexts not lost, by the scene whose layer holds the canvas ('' outside the journey). */
  live: { scene: string; visible: boolean }[];
  opened: number;
}

/** Scroll to y, let the engine run a couple of frames, then count the live contexts. */
const census = (page: Page, y: number): Promise<Census> =>
  page.evaluate(async (top) => {
    window.scrollTo(0, top);
    window.dispatchEvent(new Event('scroll'));
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
    const contexts = (
      window as unknown as {
        __contexts: { gl: WebGLRenderingContext; canvas: Element }[];
      }
    ).__contexts;
    return {
      opened: contexts.length,
      live: contexts
        .filter((c) => !c.gl.isContextLost())
        .map((c) => {
          const layer = c.canvas.closest<HTMLElement>('[data-scene]');
          return {
            scene: layer?.dataset['scene'] ?? '',
            visible: !!layer && c.canvas.isConnected && layer.style.visibility !== 'hidden',
          };
        }),
    };
  }, y);

const journeyEnd = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

/**
 * The scenes really build here, on the CPU: heavy. Those tests run on Chromium only (desktop
 * for the flight, mobile for the stack), small and at one device pixel per CSS pixel, so they
 * do not starve the timing tests running beside them. The policy itself is covered for every
 * stage mode in src/engine/renderers.test.ts.
 */
const HEAVY = ['chromium-desktop', 'chromium-mobile'];
const heavy = (): void => {
  test.skip(!HEAVY.includes(test.info().project.name), 'heavy: Chromium only');
};

test.describe('one live WebGL renderer', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(track, !process.env['CI']);
  });
  test.use({ deviceScaleFactor: 1 });

  test('down the whole journey and back up, never more than one, never off screen', async ({
    page,
  }) => {
    heavy();
    test.setTimeout(180_000);
    await page.setViewportSize(
      test.info().project.name.includes('mobile')
        ? { width: 390, height: 844 }
        : { width: 900, height: 560 },
    );
    await page.goto('/journey');
    const mode = ((await page.locator('[data-stage]').getAttribute('data-mode')) ??
      'fly') as StageMode;
    const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
    const end = await journeyEnd(page);
    /** Resting in each WebGL scene, where its renderer must come up. */
    const rests = new Map(
      SCENES.flatMap((s, j) =>
        s.gl ? [[Math.round((tl.starts[j] ?? 0) + s.dwell * 0.3), s.id] as const] : [],
      ),
    );
    const path = [
      ...new Set([
        ...Array.from({ length: Math.ceil(end / 400) }, (_, k) => k * 400),
        ...rests.keys(),
        end,
      ]),
    ].sort((x, y) => x - y);
    const check = async (y: number): Promise<string[]> => {
      const { live } = await census(page, y);
      expect(live.length, `live contexts at ${y}px`).toBeLessThanOrEqual(1);
      for (const c of live) {
        expect(c.visible, `${c.scene} holds a context off screen at ${y}px`).toBe(true);
      }
      return live.map((c) => c.scene);
    };
    for (const y of [...path, ...[...path].reverse()]) {
      await check(y);
      const id = rests.get(y);
      if (!id) continue;
      // The scene builds its renderer on the one context (a scroll is the visitor's sign),
      // unless it keeps its still picture (a CPU renderer), holding no context at all.
      const owner = async (): Promise<string[]> => {
        const live = await check(y + 1);
        if (live.length) return live;
        const still = await page
          .locator(`[data-scene="${id}"]`)
          .evaluate((el) => el.hasAttribute('data-still'));
        return still ? [id] : [];
      };
      await expect.poll(owner, { timeout: 45_000 }).toEqual([id]);
    }
  });

  test('a scene that gives its context back leaves a still, gone once it is rebuilt', async ({
    page,
  }) => {
    heavy();
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 900, height: 560 });
    await page.goto('/journey#horizon');
    const horizon = page.locator('[data-scene="horizon"]');
    const scrollY = (): Promise<number> => page.evaluate(() => window.scrollY);
    const at = await scrollY();
    // A scroll is the visitor's sign: the shader may start.
    await expect
      .poll(async () => (await census(page, at + 1)).live.map((c) => c.scene), { timeout: 45_000 })
      .toEqual(['horizon']);
    await expect(horizon).toHaveAttribute('data-ready', '', { timeout: 30_000 });

    // On to The fall: Horizon frees its context and keeps its last frame as a still.
    await page.evaluate(() => (window.location.hash = 'the-fall'));
    await expect
      .poll(() => page.locator('[data-stage]').getAttribute('data-active'))
      .toBe('the-fall');
    const fall = await scrollY();
    await expect
      .poll(async () => (await census(page, fall)).live.map((c) => c.scene))
      .not.toContain('horizon');
    await expect(horizon.locator('canvas[data-still]')).toHaveCount(1);

    // Back: the still covers the rebuild, then goes.
    await expect
      .poll(async () => (await census(page, at)).live.map((c) => c.scene), { timeout: 45_000 })
      .toEqual(['horizon']);
    await expect(horizon.locator('canvas[data-still]')).toHaveCount(0, { timeout: 30_000 });
  });

  test('the landing paints its sky without keeping a context', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-nebula]')).toHaveAttribute('data-ready', '', {
      timeout: 20_000,
    });
    const { live, opened } = await census(page, 0);
    expect(opened).toBeGreaterThan(0);
    expect(live).toEqual([]);
  });
});
