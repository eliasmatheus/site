import { expect, test, type Page } from '@playwright/test';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { createTimeline, scrollFor } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';
import { BOTTOM_AT, GAPS } from '../../src/scenes/the-fall/beats';

/** WebGL drawn on the CPU, as a machine without a GPU reports it (src/scenes/software-gl.ts). */
const softwareGpu = (page: Page) =>
  page.addInitScript(() => {
    for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const get = C.prototype.getParameter;
      C.prototype.getParameter = function (this: WebGLRenderingContext, name: number) {
        // UNMASKED_RENDERER_WEBGL
        if (name === 0x9246) return 'SwiftShader';
        return get.call(this, name) as unknown;
      } as typeof get;
    }
  });

const index = SCENES.findIndex((s) => s.id === 'the-fall');
const scene = (page: Page) => page.locator('[data-scene="the-fall"]');

/** Scroll to a point of The fall (0 to 1). */
const at = async (page: Page, p: number) => {
  const mode = ((await page.locator('[data-stage]').getAttribute('data-mode')) ??
    'fly') as StageMode;
  const y = Math.round(scrollFor(createTimeline(SCENES, MODE_CONFIG[mode]), index, p));
  // After the engine's first frame (and a deep link's jump), or the jump overwrites this.
  await expect(page.locator('[data-stage]')).toHaveAttribute('data-ready', '', { timeout: 30_000 });
  await expect
    .poll(() =>
      page.evaluate((top) => {
        window.scrollTo(0, top);
        window.dispatchEvent(new Event('scroll'));
        return Math.round(window.scrollY);
      }, y),
    )
    .toBe(y);
  await expect
    .poll(() => page.locator('[data-stage]').getAttribute('data-active'), { timeout: 10_000 })
    .toBe('the-fall');
};

test.describe('the fall', () => {
  test('comes right after the black hole', () => {
    expect(SCENES.map((s) => s.id)).toEqual([
      'start',
      'earth',
      'horizon',
      'the-fall',
      'to-be-continued',
    ]);
  });

  test('opens on its title, over a still shaft before any 3D loads', async ({ page }) => {
    await page.goto('/journey');
    await at(page, 0.07);
    await expect(scene(page).locator('.still')).toBeVisible();
    await expect(
      scene(page).getByRole('heading', { name: 'Here, the past is a place you can visit.' }),
    ).toBeVisible();
  });

  test('names each memory as it is passed, newest first', async ({ page }) => {
    await page.goto('/journey');
    const labels = [
      '2020 · print(‘Olá, Mundo!’)',
      '2019 to 2020 · The desert',
      '2012 to 2020 · Structures',
      '2011 · The choice',
      'Late 90s · The first computer',
    ];
    for (const [i, p] of [...GAPS.map((g) => g.at), BOTTOM_AT].entries()) {
      await at(page, p);
      await expect(scene(page).locator('[data-glimpse]')).toHaveAttribute('data-on', '');
      await expect(scene(page).locator('[data-glimpse-text]')).toHaveText(labels[i] ?? '');
    }
  });

  test('through the last gap, an old computer with a save file to continue', async ({ page }) => {
    await page.goto('/journey');
    await at(page, 0.985);
    const retro = scene(page).locator('[data-retro]');
    await expect(retro).toHaveAttribute('data-open', '');
    await expect(retro.getByText('SAVE FILE · LATE 90S')).toBeVisible();
    await expect(retro.getByText('CONTINUE', { exact: true })).toBeVisible();
  });

  test('the lattice draws once the visitor moves', async ({ page, isMobile }) => {
    test.skip(isMobile, 'pointer');
    await page.goto('/journey');
    await at(page, 0.3);
    await page.mouse.move(600, 400);
    await page.mouse.move(700, 450);
    // On a software GPU (as on the CI machines) the still shaft stays: no 3D to stall the page.
    const software = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      const name = info ? String(gl?.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      return /swiftshader|llvmpipe|softpipe|software/i.test(name);
    });
    await expect(scene(page)).toHaveAttribute(software ? 'data-still' : 'data-ready', '', {
      timeout: 20_000,
    });
  });

  test('without a GPU, a still view of the shaft per stop, fetched only in the scene', async ({
    page,
  }) => {
    await softwareGpu(page);
    const fetched: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/images/the-fall/')) fetched.push(r.url());
    });
    await page.goto('/journey');
    await page.mouse.move(10, 10).catch(() => undefined);
    // Not before the visitor is in the scene.
    await page.goto('/journey#horizon');
    await page.waitForTimeout(500);
    expect(fetched).toEqual([]);
    for (const [i, p] of [0.07, ...GAPS.map((g) => g.at), BOTTOM_AT].entries()) {
      await at(page, p);
      await expect(scene(page)).toHaveAttribute('data-still', '');
      const view = scene(page).locator('[data-views] img[data-on]');
      await expect(view).toHaveCount(1);
      await expect(view).toHaveAttribute('src', new RegExp(`/stop-${i}-(wide|tall)\\.webp$`));
      await expect
        .poll(() => view.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
    }
    // One view per stop, each once: the scene never builds 3D on the CPU.
    expect(new Set(fetched).size).toBe(fetched.length);
    await expect(scene(page)).not.toHaveAttribute('data-ready', '');
  });

  test('with no WebGL at all, the still views stand in and no technical note covers them', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string) {
        if (id.startsWith('webgl') || id === 'experimental-webgl') return null;
        // eslint-disable-next-line prefer-rest-params
        return get.apply(this, arguments as unknown as Parameters<typeof get>);
      } as typeof get;
    });
    await page.goto('/journey');
    await page.mouse.move(10, 10).catch(() => undefined);
    await at(page, GAPS[1]?.at ?? 0);
    await expect(scene(page)).toHaveAttribute('data-still', '', { timeout: 20_000 });
    await expect(scene(page).locator('[data-views] img[data-on]')).toHaveAttribute(
      'src',
      /\/stop-2-(wide|tall)\.webp$/,
    );
    await expect(scene(page).locator('[data-no-webgl]')).toBeHidden();
  });

  test.describe('the cut into the fall', () => {
    /** Scroll to a point of the flight from the Horizon into The fall (0 to 1). */
    const flight = async (page: Page, along: number) => {
      const mode = ((await page.locator('[data-stage]').getAttribute('data-mode')) ??
        'fly') as StageMode;
      const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
      const y = Math.round((tl.starts[index] ?? 0) - (1 - along) * tl.config.step);
      await page.evaluate((top) => {
        window.scrollTo(0, top);
        window.dispatchEvent(new Event('scroll'));
      }, y);
    };
    const opacity = (page: Page, sel: string) =>
      page.locator(sel).evaluate((e) => Number(getComputedStyle(e).opacity));

    test('stopped halfway, both ways: all white with a thread of gold across it', async ({
      page,
    }) => {
      await page.goto('/journey');
      for (const along of [0.5, 0.95, 0.5]) {
        await flight(page, along);
        if (along !== 0.5) continue;
        await expect.poll(() => opacity(page, '[data-stage-flash]')).toBe(1);
        await expect.poll(() => opacity(page, '[data-stage-flash] .thread')).toBe(1);
      }
      // A quarter of the way the white is still coming up and the thread is not drawn yet.
      await flight(page, 0.2);
      await expect.poll(() => opacity(page, '[data-stage-flash] .thread')).toBe(0);
    });

    test('with reduced motion: no flash and no thread', async ({ browser }) => {
      const ctx = await browser.newContext({ reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.goto('/journey');
      await flight(page, 0.5);
      await page.waitForTimeout(300);
      await expect(page.locator('[data-stage-flash]')).toBeHidden();
      await ctx.close();
    });
  });

  test.describe('still views on a slow or broken network', () => {
    const on = (page: Page) => scene(page).locator('[data-views] img[data-on]');
    /** The view on screen: which stop and cut, and whether it has its pixels. */
    const showing = (page: Page) =>
      on(page).evaluateAll((imgs: HTMLImageElement[]) =>
        imgs.map((i) => ({
          src: i.src.replace(/^.*\/stop-/, 'stop-'),
          ok: i.complete && i.naturalWidth > 0,
        })),
      );

    test('the last view stays until the next one is decoded, and a late one never cuts back in', async ({
      page,
    }) => {
      await softwareGpu(page);
      let release = (): void => undefined;
      const held = new Promise<void>((r) => (release = r));
      await page.route(/\/stop-1-(tall|wide)\.webp$/, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto('/journey');
      await at(page, 0.07);
      await expect
        .poll(() => showing(page))
        .toEqual([{ src: expect.stringMatching(/^stop-0-/), ok: true }]);
      // On to 2020 while its view is held back: the title's view stays, whole.
      await at(page, GAPS[0]?.at ?? 0);
      await page.waitForTimeout(600);
      expect(await showing(page)).toEqual([{ src: expect.stringMatching(/^stop-0-/), ok: true }]);
      // Back up before it arrives: once it does, it is not shown.
      await at(page, 0.07);
      release();
      await page.waitForTimeout(800);
      expect(await showing(page)).toEqual([{ src: expect.stringMatching(/^stop-0-/), ok: true }]);
      // Down again: now it is ready and shows.
      await at(page, GAPS[0]?.at ?? 0);
      await expect
        .poll(() => showing(page))
        .toEqual([{ src: expect.stringMatching(/^stop-1-/), ok: true }]);
    });

    test('a view that fails to load is asked for again, the last one showing meanwhile', async ({
      page,
    }) => {
      await softwareGpu(page);
      let tries = 0;
      await page.route(/\/stop-1-(tall|wide)\.webp$/, async (route) => {
        tries += 1;
        if (tries === 1) await route.abort();
        else await route.continue();
      });
      await page.goto('/journey');
      await at(page, 0.07);
      await expect
        .poll(() => showing(page))
        .toEqual([{ src: expect.stringMatching(/^stop-0-/), ok: true }]);
      await at(page, GAPS[0]?.at ?? 0);
      await page.waitForTimeout(500);
      expect(await showing(page)).toEqual([{ src: expect.stringMatching(/^stop-0-/), ok: true }]);
      // No scroll needed: it tries again by itself.
      await expect
        .poll(() => showing(page), { timeout: 10_000 })
        .toEqual([{ src: expect.stringMatching(/^stop-1-/), ok: true }]);
      expect(tries).toBe(2);
    });

    test('the cut follows the screen across 4:5, and only the cut in use loads', async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'a window resized on the desktop stands for a phone turned');
      await softwareGpu(page);
      const fetched: string[] = [];
      page.on('request', (r) => {
        const m = /\/(stop-\d-(?:tall|wide))\.webp$/.exec(r.url());
        if (m?.[1]) fetched.push(m[1]);
      });
      await page.goto('/journey');
      await at(page, BOTTOM_AT);
      await expect.poll(() => showing(page)).toEqual([{ src: 'stop-5-wide.webp', ok: true }]);
      // Narrowed past 4:5, as a phone upright.
      await page.setViewportSize({ width: 600, height: 900 });
      await expect.poll(() => showing(page)).toEqual([{ src: 'stop-5-tall.webp', ok: true }]);
      // Wide again: the wide one, from the cache.
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect.poll(() => showing(page)).toEqual([{ src: 'stop-5-wide.webp', ok: true }]);
      expect(fetched.filter((f) => f.startsWith('stop-5-')).sort()).toEqual([
        'stop-5-tall',
        'stop-5-wide',
      ]);
      expect(fetched.filter((f) => f.endsWith('-tall'))).toEqual(['stop-5-tall']);
    });
  });
});
