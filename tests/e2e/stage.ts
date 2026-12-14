import { expect, type Page } from '@playwright/test';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { createTimeline, stopPositions } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';

/**
 * Waits that follow the engine, not the clock. On a runner drawing WebGL on its CPU a frame can
 * take a second, and the pacer counts at most 100 ms of it (src/engine/pacing.ts): a wait in
 * milliseconds lands somewhere else in the story on every machine, a wait in frames or on the
 * stage's state (src/engine/engine.ts, markState) does not.
 */

/** Resolves once `n` frames have been drawn. */
export const framesPass = (page: Page, n: number) =>
  page.evaluate(
    (k) =>
      new Promise<void>((resolve) => {
        let left = k;
        const tick = (): void => {
          if (--left <= 0) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    n,
  );

const stage = (page: Page) => page.locator('[data-stage]');

/** A glide (or an autopilot) is under way. */
export const gliding = (page: Page) =>
  expect(stage(page), 'a glide is under way').toHaveAttribute('data-glide', '');

/**
 * No glide is under way, and nothing starts one in the next frames: the scroll stays where it
 * is (the pacer queued nothing more).
 */
export const stays = async (page: Page) => {
  await expect(stage(page), 'the glide is over').not.toHaveAttribute('data-glide', {
    timeout: 90_000,
  });
  await framesPass(page, 10);
  await expect(stage(page), 'nothing more queued').not.toHaveAttribute('data-glide', {
    timeout: 1,
  });
};

/**
 * The Horizon draws at its lowest quality all along (src/testing/hooks.ts): on a runner drawing
 * WebGL on its CPU every frame then costs about the same, so a walk's time does not change as
 * quality goes down and back up. Before the page loads.
 */
export const fixedQuality = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __testHooks?: Record<string, unknown> };
    w.__testHooks = { ...w.__testHooks, fixedQuality: true };
  });

/**
 * The Horizon's shader clocks stand still (src/testing/hooks.ts): with reduced motion the disk
 * keeps a slowed clock on purpose, so two captures of a stop only match with it held. Not for a
 * test of the tunnel itself, which must stand still on its own. Before the page loads.
 */
export const frozenClock = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __testHooks?: Record<string, unknown> };
    w.__testHooks = { ...w.__testHooks, frozenClock: true };
  });

/**
 * Share of the pixels that differ between two PNG captures of the same size (a channel more
 * than 24 apart), compared in the page. Sizes that differ: 1.
 */
export const pixelsOff = (page: Page, a: Buffer, b: Buffer): Promise<number> =>
  page.evaluate(
    async ([x, y]) => {
      const load = async (b64: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx?.drawImage(img, 0, 0);
        return ctx?.getImageData(0, 0, c.width, c.height);
      };
      const [p, q] = await Promise.all([load(x), load(y)]);
      if (!p || !q || p.width !== q.width || p.height !== q.height) return 1;
      let off = 0;
      for (let i = 0; i < p.data.length; i += 4) {
        for (let k = 0; k < 3; k++) {
          if (Math.abs((p.data[i + k] ?? 0) - (q.data[i + k] ?? 0)) > 24) {
            off++;
            break;
          }
        }
      }
      return off / (p.width * p.height);
    },
    [a.toString('base64'), b.toString('base64')] as const,
  );

/** WebGL drawn on the CPU, as a machine without a GPU reports it (src/scenes/software-gl.ts). */
export const softwareGpu = (page: Page) =>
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

/**
 * The journey's stops in document px, as the engine places them: below the landing on `/`, the
 * journey starts at a fractional point of the page, rounded like the engine rounds it.
 */
export const stopsFor = async (page: Page): Promise<number[]> => {
  const mode = ((await page.locator('[data-stage]').getAttribute('data-mode')) ??
    'fly') as StageMode;
  const origin = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-journey]');
    if (!root) return 0;
    const entry = root.hasAttribute('data-entry') ? window.innerHeight : 0;
    return root.getBoundingClientRect().top + window.scrollY + entry;
  });
  return stopPositions(createTimeline(SCENES, MODE_CONFIG[mode])).map((y) =>
    Math.round(origin + y),
  );
};
