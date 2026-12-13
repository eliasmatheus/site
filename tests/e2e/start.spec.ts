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
