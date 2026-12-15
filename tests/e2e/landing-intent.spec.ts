/**
 * Issue #98: the landing downloads nothing of the journey until the visitor shows intent (a
 * scroll, a touch, a key towards it, the pointer or the focus on the door). Deep links into
 * the journey still work.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page, type Request } from '@playwright/test';

/**
 * Every file the landing may ask for before intent, per project, hashes left out
 * (tests/e2e/landing-requests.json). The pattern below only knows the journey's files of
 * today; this list catches anything new (a scene's stills, a font) the day it arrives. After a
 * change made on purpose, rewrite it: `E2E_LANDING_REQUESTS=write npx playwright test
 * landing-intent --workers=1 -g "only the files"` (it adds to the list; empty it first to drop
 * old entries), and review the diff.
 */
const ALLOWED = new URL('./landing-requests.json', import.meta.url);

/** A request as the list keeps it: the path, or the whole URL off this origin, no hash. */
const normalize = (url: string, base: string): string => {
  const u = new URL(url);
  const at = u.origin === new URL(base).origin ? u.pathname : `${u.origin}${u.pathname}`;
  return at.replace(/\.[\w-]{8}\.(\w+)$/, '.[hash].$1');
};

/**
 * Anything that belongs to the journey: scene code, three.js, its images (the tunnel's painted
 * layers too) and fonts.
 */
const JOURNEY =
  /three\.module|\/controller\.[^/]*\.js|\/main\.[^/]*\.js|\/models\/|\/images\/horizon|\/images\/earth|\/images\/start|\/textures\/|cinzel/;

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

  test('asks for only the files on its list', async ({ page, baseURL }, info) => {
    if (!info.project.name.includes('mobile')) {
      await page.setViewportSize({ width: 1920, height: 1080 });
    }
    const seen = new Set<string>();
    page.on('request', (r: Request) => {
      if (!r.url().startsWith('data:')) seen.add(normalize(r.url(), baseURL ?? ''));
    });
    await page.goto('/', { waitUntil: 'load' });
    await page.waitForTimeout(4500);
    const all = JSON.parse(readFileSync(ALLOWED, 'utf8')) as Record<string, string[]>;
    const found = [...seen].sort();
    if (process.env['E2E_LANDING_REQUESTS'] === 'write') {
      // Added to what is there: a file that comes only now and then stays on the list.
      all[info.project.name] = [...new Set([...(all[info.project.name] ?? []), ...found])].sort();
      writeFileSync(ALLOWED, `${JSON.stringify(all, null, 2)}\n`);
      return;
    }
    const allowed = new Set(all[info.project.name] ?? []);
    expect(
      found.filter((f) => !allowed.has(f)),
      'requests not on tests/e2e/landing-requests.json',
    ).toEqual([]);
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

  test("Start's plate and its traveller are asked for with its code, before the stage wakes", async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'load' });
    // When the stage leaves data-dormant (a fling straight in wakes it a moment before the
    // fade): the plate must already be on its way, or the fade starts on an empty frame.
    await page.evaluate(() => {
      const stage = document.querySelector('[data-stage]') as HTMLElement;
      const w = window as unknown as { woke?: number };
      new MutationObserver(() => {
        if (!stage.hasAttribute('data-dormant')) w.woke ??= performance.now();
      }).observe(stage, { attributes: true });
    });
    await page.locator('#door').evaluate((el: HTMLElement) => {
      window.scrollTo(0, el.offsetTop);
    });
    await expect(page.locator('[data-stage]')).not.toHaveAttribute('data-dormant');
    const t = await page.evaluate(() => ({
      woke: (window as unknown as { woke?: number }).woke ?? 0,
      plate:
        performance.getEntriesByType('resource').find((r) => r.name.includes('/painting/bg.webp'))
          ?.startTime ?? Infinity,
      traveller:
        performance
          .getEntriesByType('resource')
          .find((r) => r.name.includes('/painting/traveller.webp'))?.startTime ?? Infinity,
    }));
    expect(t.plate).toBeLessThan(t.woke);
    expect(t.traveller).toBeLessThan(t.woke);
  });

  test('a deep link into the journey opens it, no gesture needed', async ({ page }) => {
    await page.goto('/#horizon');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'horizon');
    await expect(page.locator('[data-stage]')).not.toHaveAttribute('data-dormant');
    await expect(page.locator('[data-scene="horizon"]')).toBeVisible();
  });

  test('a swipe from the door goes into the journey: the plate first, never a blank frame', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-dormant', '');
    // The visitor scrolls down to the door (the sign of intent) and swipes on into the journey.
    const three = page.waitForRequest(/three\.module/);
    await page.locator('#door').evaluate((el: HTMLElement) => {
      window.scrollTo(0, el.offsetTop + el.offsetHeight - window.innerHeight);
    });
    await three;
    // A finger swipe up, as iOS sends it (WebKit has no Touch constructor), with its momentum.
    // Above the journey the scroll is native; the engine stops it on the journey's first stop
    // (tests/e2e/pacing.spec.ts has the full model).
    await page.evaluate(async () => {
      const x = innerWidth / 2;
      const y0 = innerHeight * 0.7;
      const target = document.elementFromPoint(x, y0) ?? document.body;
      const make = (type: string, y: number): Event => {
        const touch = { identifier: 1, target, clientX: x, clientY: y };
        const ev = new Event(type, { cancelable: !native, bubbles: true });
        Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : [touch] });
        Object.defineProperty(ev, 'changedTouches', { value: [touch] });
        return ev;
      };
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      let native = false;
      target.dispatchEvent(make('touchstart', y0));
      let last = y0;
      for (let i = 1; i <= 10; i++) {
        await frame();
        const y = y0 - 260 * (i / 10) ** 2;
        const ev = make('touchmove', y);
        target.dispatchEvent(ev);
        if (!ev.defaultPrevented) native = true;
        if (native) scrollBy(0, last - y);
        last = y;
      }
      target.dispatchEvent(make('touchend', last));
      if (!native) return;
      let v = 260 / 100;
      for (let expected = scrollY; Math.abs(v) > 0.02; v *= 0.968) {
        await frame();
        if (Math.abs(scrollY - expected) > 2) break;
        if (document.documentElement.style.overflow === 'hidden') break;
        scrollBy(0, v * 16);
        expected = scrollY;
      }
    });
    const stage = page.locator('[data-stage]');
    await expect(stage).toHaveAttribute('data-active', 'start', { timeout: 15_000 });
    await expect(stage).not.toHaveAttribute('data-entering', { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'To the stars' })).toBeVisible();
    // Until the painting draws, the scene shows its painted plate, not an empty frame, and the
    // traveller on it.
    const start = page.locator('[data-scene="start"]');
    const ready = await start.evaluate((el) => el.hasAttribute('data-ready'));
    if (!ready) {
      const plate = await start.evaluate(
        (el) => getComputedStyle(el.querySelector('.plate') as Element).backgroundImage,
      );
      expect(plate).toContain('painting/bg.webp');
      expect(plate).toContain('painting/traveller.webp');
      expect(
        await start.evaluate(
          (el) => getComputedStyle(el.querySelector('canvas[data-painted]') as Element).opacity,
        ),
      ).toBe('0');
    }
  });

  test('/journey loads Start right away', async ({ page }) => {
    const three = page.waitForRequest(/three\.module/);
    await page.goto('/journey');
    await three;
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'start');
  });
});
