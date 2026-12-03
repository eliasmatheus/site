/**
 * Issue #98: the landing downloads nothing of the journey until the visitor shows intent (a
 * scroll, a touch, a key towards it, the pointer or the focus on the door). Deep links into
 * the journey still work.
 */
import { expect, test, type Page, type Request } from '@playwright/test';

/** Anything that belongs to the journey: scene code, three.js, its images and fonts. */
const JOURNEY =
  /three\.module|\/controller\.[^/]*\.js|\/main\.[^/]*\.js|\/models\/|\/images\/horizon|cinzel/;

const watch = (page: Page): string[] => {
  const seen: string[] = [];
  page.on('request', (r: Request) => {
    if (JOURNEY.test(r.url())) seen.push(new URL(r.url()).pathname);
  });
  return seen;
};

test.describe('landing before intent', () => {
  test('loads no journey code, images or fonts, even on a tall screen', async ({ page }, info) => {
    // A tall desktop screen is the worst case: the door is close to the first screen.
    if (!info.project.name.includes('mobile')) {
      await page.setViewportSize({ width: 1920, height: 1080 });
    }
    const seen = watch(page);
    await page.goto('/', { waitUntil: 'load' });
    // The landing's own sky starts 3 s after load without any interaction: wait past it.
    await page.waitForTimeout(4500);
    expect(seen).toEqual([]);
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-dormant', '');
  });

  test('the focus on the door starts loading Start, on a tall screen', async ({ page }, info) => {
    test.skip(info.project.name.includes('mobile'), 'a tall desktop screen only');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/', { waitUntil: 'load' });
    const three = page.waitForRequest(/three\.module/);
    // Focus without scrolling, so the focus alone is the sign.
    await page
      .locator('#door a')
      .evaluate((a) => (a as HTMLAnchorElement).focus({ preventScroll: true }));
    await three;
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('scrolling towards the door loads Start before the journey starts', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    const three = page.waitForRequest(/three\.module/);
    await page.locator('#door').evaluate((el) => {
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
    });
    await three;
    await expect(page.locator('[data-stage]')).not.toHaveAttribute('data-dormant');
    await expect(page.locator('[data-header]')).toBeHidden();
  });

  test('a deep link into the journey opens it, no gesture needed', async ({ page }) => {
    await page.goto('/#horizon');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'horizon');
    await expect(page.locator('[data-stage]')).not.toHaveAttribute('data-dormant');
    await expect(page.locator('[data-scene="horizon"]')).toBeVisible();
  });

  test('/journey loads Start right away', async ({ page }) => {
    const three = page.waitForRequest(/three\.module/);
    await page.goto('/journey');
    await three;
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'start');
  });
});
