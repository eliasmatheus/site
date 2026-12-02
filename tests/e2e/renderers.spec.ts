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
  const contexts: {
    gl: WebGLRenderingContext | WebGL2RenderingContext;
    canvas: HTMLCanvasElement;
    /** The browser said the context is gone (webglcontextlost), not only the JS flag. */
    gone: boolean;
    /** Contexts still live when this one opened: two at once if more than zero. */
    alongside: number;
  }[] = [];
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
    if (isGl && !contexts.some((c) => c.gl === ctx)) {
      const alongside = contexts.filter((c) => !c.gl.isContextLost()).length;
      const entry = { gl: ctx, canvas: this, gone: false, alongside };
      this.addEventListener('webglcontextlost', () => (entry.gone = true));
      contexts.push(entry);
    }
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
  /**
   * Lost contexts whose loss is not complete: the browser has not fired webglcontextlost,
   * or the dead canvas is still in the page.
   */
  lingering: string[];
  /** Contexts that opened while another was still live. */
  overlaps: number;
}

/** Scroll to y, let the engine run a couple of frames, then count the live contexts. */
const census = (page: Page, y: number): Promise<Census> =>
  page.evaluate(async (top) => {
    window.scrollTo(0, top);
    window.dispatchEvent(new Event('scroll'));
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
    const contexts = (
      window as unknown as {
        __contexts: {
          gl: WebGLRenderingContext;
          canvas: Element;
          gone: boolean;
          alongside: number;
        }[];
      }
    ).__contexts;
    return {
      opened: contexts.length,
      overlaps: contexts.filter((c) => c.alongside > 0).length,
      lingering: contexts
        .filter((c) => c.gl.isContextLost() && (!c.gone || c.canvas.isConnected))
        .map((c) => `${c.canvas.className} gone:${c.gone} connected:${c.canvas.isConnected}`),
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

  test('down the whole journey and back up, never more than one, never off screen @slow', async ({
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
    // Every context given back is really gone: the browser fired its loss, the canvas left.
    await expect.poll(async () => (await census(page, 0)).lingering).toEqual([]);
    // And between the checks too, no context ever opened beside a live one.
    expect((await census(page, 0)).overlaps).toBe(0);
  });

  test('a scene that gives its context back leaves a still over its canvas, gone once rebuilt', async ({
    page,
  }) => {
    test.skip(
      ![...HEAVY, 'webkit-mobile'].includes(test.info().project.name),
      'heavy: Chromium, and WebKit on a phone',
    );
    test.setTimeout(120_000);
    const phone = test.info().project.name.includes('mobile');
    if (!phone) await page.setViewportSize({ width: 900, height: 560 });
    await page.goto('/journey#horizon');
    const horizon = page.locator('[data-scene="horizon"]');
    const scrollY = (): Promise<number> => page.evaluate(() => window.scrollY);
    const at = await scrollY();
    // A scroll is the visitor's sign: the shader may start.
    await expect
      .poll(async () => (await census(page, at + 1)).live.map((c) => c.scene), { timeout: 45_000 })
      .toEqual(['horizon']);
    await expect(horizon).toHaveAttribute('data-ready', '', { timeout: 30_000 });

    /** The still against the live canvas: same box, placed absolutely, right on top of it. */
    const cover = () =>
      horizon.evaluate((el) => {
        const still = el.querySelector<HTMLCanvasElement>('canvas[data-still]');
        const live = el.querySelector<HTMLCanvasElement>('canvas[data-gl]');
        if (!still || !live) return null;
        const a = still.getBoundingClientRect();
        const b = live.getBoundingClientRect();
        const css = getComputedStyle(still);
        return {
          box: [a.x - b.x, a.y - b.y, a.width - b.width, a.height - b.height].map((d) =>
            Math.round(Math.abs(d)),
          ),
          size: [Math.round(a.width), Math.round(a.height)],
          position: css.position,
          display: css.display,
          opacity: css.opacity,
          onTop: live.nextElementSibling === still,
          painted: still.width > 0 && still.height > 0,
        };
      });
    const viewport = page.viewportSize();
    const covering = {
      box: [0, 0, 0, 0],
      size: [viewport?.width, viewport?.height],
      position: 'absolute',
      display: 'block',
      opacity: '1',
      onTop: true,
      painted: true,
    };

    // On to The fall: Horizon frees its context and keeps its last frame as a still.
    await page.evaluate(() => (window.location.hash = 'the-fall'));
    await expect
      .poll(() => page.locator('[data-stage]').getAttribute('data-active'))
      .toBe('the-fall');
    const fall = await scrollY();
    await expect
      .poll(async () => (await census(page, fall)).live.map((c) => c.scene))
      .not.toContain('horizon');
    expect(await cover()).toEqual(covering);
    // Really given back: the browser fired the loss and the dead canvas left the page.
    await expect.poll(async () => (await census(page, fall)).lingering).toEqual([]);

    // Back: the context is Horizon's again, and until its first frame the still covers it.
    const back = await census(page, at);
    expect(back.live.length).toBeLessThanOrEqual(1);
    expect(await cover()).toEqual(covering);
    await expect
      .poll(async () => (await census(page, at)).live.map((c) => c.scene), { timeout: 45_000 })
      .toEqual(['horizon']);
    await expect(horizon.locator('canvas[data-still]')).toHaveCount(0, { timeout: 30_000 });
  });

  test('the landing waits for the journey to give its context back before it repaints', async ({
    page,
  }) => {
    await page.goto('/');
    const nebula = page.locator('[data-nebula]');
    await expect(nebula).toHaveAttribute('data-ready', '', { timeout: 20_000 });
    // Into the journey: a scene owns the context now.
    const journey = await page.evaluate(
      () =>
        (document.querySelector<HTMLElement>('[data-journey]')?.getBoundingClientRect().top ?? 0) +
        window.scrollY +
        window.innerHeight * 1.5,
    );
    await census(page, journey);
    const width = (): Promise<number> => nebula.evaluate((c: HTMLCanvasElement) => c.width);
    const before = await width();
    // A phone turned: a new width asks for a new painting, but not while the journey may hold
    // the context.
    const size = page.viewportSize() ?? { width: 390, height: 844 };
    await page.setViewportSize({ width: size.height, height: size.width });
    await page.waitForTimeout(600);
    await census(page, journey);
    expect(await width()).toBe(before);
    // Back up on the landing, the journey lets go and the sky is painted for the new width.
    await expect.poll(async () => (await census(page, 0), await width())).not.toBe(before);
    const end = await census(page, 0);
    expect(end.live).toEqual([]);
    expect(end.overlaps).toBe(0);
  });

  test('the landing paints its sky without keeping a context', async ({ page }) => {
    await page.goto('/');
    const nebula = page.locator('[data-nebula]');
    await expect(nebula).toHaveAttribute('data-ready', '', { timeout: 20_000 });
    // Where it can, the landing paints in a worker (src/landing/paint.ts), whose context this
    // census cannot see; the fallback paints here. Either way nothing stays live, and the
    // painting really arrived.
    const { live, overlaps } = await census(page, 0);
    expect(live).toEqual([]);
    expect(overlaps).toBe(0);
    const lit = await nebula.evaluate((c: HTMLCanvasElement) => {
      const copy = document.createElement('canvas');
      copy.width = c.width;
      copy.height = c.height;
      const ctx = copy.getContext('2d');
      ctx?.drawImage(c, 0, 0);
      const data = ctx?.getImageData(0, 0, c.width, c.height).data ?? [];
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += (data[i] ?? 0) + (data[i + 1] ?? 0);
      return sum;
    });
    expect(lit).toBeGreaterThan(0);
  });
});
