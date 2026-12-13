import { expect, type Page } from '@playwright/test';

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
