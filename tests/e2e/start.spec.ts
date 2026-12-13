import { expect, test } from '@playwright/test';

const active = (page: import('@playwright/test').Page) =>
  page.locator('[data-stage]').getAttribute('data-active');

test.describe('the first frame', () => {
  test('opens the journey: who he is and both ways in', async ({ page }) => {
    await page.goto('/journey');
    await expect.poll(() => active(page)).toBe('start');
    const scene = page.locator('[data-scene="start"]');
    await expect(scene.getByRole('heading', { name: 'Elias Matheus' })).toBeVisible();
    await expect(scene.getByRole('heading', { name: 'To the stars' })).toBeVisible();
    await expect(scene.getByRole('link', { name: 'Start the journey' })).toHaveAttribute(
      'href',
      '#earth',
    );
    await expect(scene.getByRole('link', { name: 'See the work →' })).toHaveAttribute('href', '/');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
  });

  test('its old address opens the journey', async ({ page }) => {
    await page.goto('/start');
    await expect(page).toHaveURL(/\/journey$/);
  });
});

test.describe('the first frame with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('Start cuts to the end of his walk, and the next gesture to the Earth from orbit', async ({
    page,
  }) => {
    await page.goto('/journey');
    const words = page.getByRole('heading', { name: 'To the stars' });
    await page.getByRole('link', { name: 'Start the journey' }).click();
    // One gesture: the walk is a point of no return, a cut with reduced motion.
    await expect(words).toBeHidden();
    expect(await active(page)).toBe('start');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => active(page)).toBe('earth');
    await expect(page).toHaveURL(/#earth$/);
  });
});

test.describe('the first frame, his model late', () => {
  test('the words and the light wait for him, then go as he turns', async ({ page }) => {
    test.setTimeout(90_000);
    let arrive = (): void => {};
    const late = new Promise<void>((ok) => (arrive = ok));
    await page.route('**/traveller.glb', async (route) => {
      await late;
      await route.continue();
    });
    await page.goto('/journey');
    const scene = page.locator('[data-scene="start"]');
    // The painting is built a moment after the scene settles (controller.ts, SETTLE).
    await page.waitForTimeout(2500);
    test.skip(
      await scene.evaluate((el) => el.hasAttribute('data-still')),
      'no GPU: the plate stands still and the words follow the scroll',
    );
    await page.getByRole('link', { name: 'Start the journey' }).click();
    const p = () => scene.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--p')));
    // The CI machines draw this painting on the CPU (WebKit on Linux does not say so): slow.
    await expect.poll(p, { timeout: 30_000 }).toBe(1);
    // He is still in the plate's pose: the words are there, the coast in the light.
    const words = scene.locator('.chapter');
    expect(await words.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    expect(await scene.evaluate((el) => getComputedStyle(el, '::after').opacity)).toBe('0');
    await expect(page.getByRole('link', { name: 'Start the journey' })).toBeVisible();
    // He comes, turns and walks to where the scroll is; the words and the light go with him.
    arrive();
    await expect(words).toBeHidden({ timeout: 30_000 });
    await expect
      .poll(() => scene.evaluate((el) => Number(getComputedStyle(el, '::after').opacity)), {
        timeout: 30_000,
      })
      .toBeCloseTo(0.7, 2);
    expect(await scene.evaluate((el) => el.style.getPropertyValue('--walk'))).toBe('');
  });
});
