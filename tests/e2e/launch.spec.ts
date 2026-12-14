import { expect, test, type Page } from '@playwright/test';
import { START_STOPS } from '../../src/start/stops';
import { framesPass, jump, softwareGpu, stays, stopsFor } from './stage';

/**
 * The Start from the lip to the lift-off and into orbit (issue #48): four stops, one gesture
 * each, the same pictures going down and coming back up, and never a black frame between the
 * launch and the Earth departure. On the CI's runners WebGL is drawn on the CPU, so the Start
 * shows its stills (Start.astro); the painted montage itself is unit tested
 * (src/start/launch.test.ts) and runs with a GPU in the nightly lane (gpu.spec.ts).
 */

const scene = (page: Page) => page.locator('[data-scene="start"]');
const progress = (page: Page) =>
  scene(page).evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--p')));
const active = (page: Page) => page.locator('[data-stage]').getAttribute('data-active');
/** How much each still shows (computed opacity), A to D. */
const stills = (page: Page) =>
  scene(page).evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>('.still')].map((s) =>
      getComputedStyle(s).display === 'none' ||
      getComputedStyle(s.parentElement as Element).display === 'none'
        ? 0
        : Number(getComputedStyle(s).opacity),
    ),
  );

/** Mean luma (0 to 1) of what the screen shows, sampled small. */
const luma = async (page: Page): Promise<number> => {
  const png = await page.screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = Math.round((64 * img.height) / img.width);
    const ctx = c.getContext('2d');
    if (!ctx) return 1;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) {
      s += (0.2126 * (d[i] ?? 0) + 0.7152 * (d[i + 1] ?? 0) + 0.0722 * (d[i + 2] ?? 0)) / 255;
    }
    return s / (d.length / 4);
  }, png.toString('base64'));
};

test.describe('from the lip to the lift-off, without a GPU', () => {
  test.beforeEach(async ({ page }) => {
    await softwareGpu(page);
  });

  test('one still per stop, down and back up, the words only on the first frame', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/journey');
    await expect.poll(() => active(page)).toBe('start');
    const stops = await stopsFor(page);
    const heading = page.getByRole('heading', { name: 'To the stars' });
    const leg = [1, 2, 3, 4];
    for (const i of [...leg, ...leg.slice(0, -1).reverse(), 0]) {
      await jump(page, stops[i] ?? 0, i);
      const p = START_STOPS[i] ?? 0;
      await expect.poll(() => progress(page), `at stop ${i}`).toBe(p);
      if (i === 0) {
        await expect(heading).toBeVisible();
        continue;
      }
      await expect(heading).toBeHidden();
      // The stop's own still is whole, the ones after it not there yet.
      const shown = await stills(page);
      expect(shown[i - 1], `the still for stop ${i}`).toBe(1);
      expect(
        shown.slice(i).every((o) => o === 0),
        `nothing past stop ${i}`,
      ).toBe(true);
    }
  });

  test('its pictures wait for the first gesture, then only the shape at hand', async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    const asked: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url()).pathname;
      if (u.startsWith('/images/start/') || u.startsWith('/models/start/launch/')) asked.push(u);
    });
    await page.goto('/journey');
    await expect.poll(() => active(page)).toBe('start');
    await page.waitForTimeout(2000);
    expect(asked, 'nothing before the first gesture').toEqual([]);
    await page.keyboard.press('ArrowDown');
    await stays(page);
    const tall = (info.project.use.viewport?.width ?? 1440) < 500;
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    const shape = tall ? 'tall' : 'wide';
    expect(
      asked.every((u) => !u.includes('-') || u.includes(shape)),
      asked.join(' '),
    ).toBe(true);
    // Without a GPU the stills stand in: no painted layer is asked for.
    expect(
      asked.filter((u) => u.startsWith('/models/')),
      asked.join(' '),
    ).toEqual([]);
  });
});

/**
 * Moves the page to y at once and waits for the engine to draw it. A page drawing the painting
 * on the CPU (the GPU lane) answers slowly: the waits are long.
 */
const goTo = async (page: Page, y: number) => {
  await expect
    .poll(
      () =>
        page.evaluate((top) => {
          window.scrollTo(0, top);
          window.dispatchEvent(new Event('scroll'));
          return Math.round(window.scrollY);
        }, y),
      { timeout: 60_000 },
    )
    .toBe(y);
  await framesPass(page, 3);
};

/** Every point between the lift-off and the Earth's first stop is lit: no black frame. */
const noDark = async (page: Page, n = 20) => {
  await page.goto('/journey');
  await expect.poll(() => active(page)).toBe('start');
  await page.mouse.move(100, 100);
  const stops = await stopsFor(page);
  const d = START_STOPS.length - 1;
  // The first gesture, then the lift-off and the Earth's first stop once each, so what they
  // show is loaded: this is about the pictures, not the network.
  await page.keyboard.press('ArrowDown');
  await stays(page);
  const from = stops[d] ?? 0;
  const to = stops[d + 1] ?? 0;
  for (const [y, i] of [
    [from, d],
    [to, d + 1],
    [from, d],
  ] as const) {
    await goTo(page, y);
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-stop', String(i), {
      timeout: 60_000,
    });
    await page.waitForTimeout(1500);
  }
  const dark: string[] = [];
  for (const back of [false, true]) {
    for (let k = 0; k <= n; k++) {
      const y = Math.round(from + ((to - from) * (back ? n - k : k)) / n);
      await goTo(page, y);
      const l = await luma(page);
      if (l < 0.04) dark.push(`${back ? 'up' : 'down'} ${k}/${n}: ${l.toFixed(3)}`);
    }
  }
  expect(dark, 'black frames between the lift-off and the Earth').toEqual([]);
};

test.describe('into orbit, never through black', () => {
  test('without a GPU', async ({ page }) => {
    test.setTimeout(240_000);
    await softwareGpu(page);
    await noDark(page);
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });
    test('the same', async ({ page }) => {
      test.setTimeout(240_000);
      await softwareGpu(page);
      await noDark(page);
    });
  });
});

test.describe('into orbit with a GPU @gpu', () => {
  test.describe.configure({ timeout: 420_000, retries: 0 });
  test.use({ deviceScaleFactor: 1 });

  test('the painted launch and its ember, never through black', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the CI runner draws WebGL in Chromium');
    // The renderer reports a GPU (not a CPU one), so the Start builds its painting.
    await page.addInitScript(() => {
      for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
        const get = C.prototype.getParameter;
        C.prototype.getParameter = function (this: WebGLRenderingContext, name: number) {
          if (name === 0x9246) return 'Test GPU';
          return get.call(this, name) as unknown;
        } as typeof get;
      }
    });
    await page.setViewportSize({ width: 640, height: 400 });
    await noDark(page, 10);
  });
});
