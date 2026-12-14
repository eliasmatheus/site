import { expect, test, type Page } from '@playwright/test';
import { SCENES } from '../../src/scenes/registry';
import { EMBER_GO, stillNozzle } from '../../src/start/launch';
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

test.describe('into orbit, one engine light at a time', () => {
  test('without a GPU the still jet is out before the ember leaves the nozzle', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await softwareGpu(page);
    await page.goto('/journey');
    await expect.poll(() => active(page)).toBe('start');
    const stops = await stopsFor(page);
    const d = START_STOPS.length - 1;
    await page.keyboard.press('ArrowDown');
    await stays(page);
    const from = stops[d] ?? 0;
    const to = stops[d + 1] ?? 0;
    await goTo(page, from);
    const seen: string[] = [];
    for (let k = 1; k <= 20; k++) {
      await goTo(page, Math.round(from + ((to - from) * k) / 20));
      const { off, still } = await scene(page).evaluate((el) => ({
        off: Number(getComputedStyle(el).getPropertyValue('--d')),
        still: Number(getComputedStyle(el.querySelector('.stills') as Element).opacity),
      }));
      // Past the point where the ember leaves the nozzle, the still (with its jet) is gone.
      if (off >= 0 && off < 0.5 && off >= EMBER_GO[0] && still > 0.01) {
        seen.push(`${off.toFixed(3)}: still at ${still}`);
      }
    }
    expect(seen).toEqual([]);
  });
});

test.describe('into orbit without a GPU, one picture at a time (Astra, round 2)', () => {
  test.beforeEach(async ({ page }) => {
    await softwareGpu(page);
  });

  /** To the lift-off, its still loaded; returns the flight's ends in px. */
  const toLiftOff = async (page: Page) => {
    await page.goto('/journey');
    await expect.poll(() => active(page)).toBe('start');
    const stops = await stopsFor(page);
    const d = START_STOPS.length - 1;
    await page.keyboard.press('ArrowDown');
    await stays(page);
    await goTo(page, stops[d] ?? 0);
    await page.waitForTimeout(1500);
    return { from: stops[d] ?? 0, to: stops[d + 1] ?? 0 };
  };
  const offset = (page: Page) =>
    scene(page).evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--d')));

  test('the opening shot never shows under the fading still, down or back up', async ({ page }) => {
    test.setTimeout(180_000);
    const { from, to } = await toLiftOff(page);
    const bad: string[] = [];
    for (const back of [false, true]) {
      for (let k = 0; k <= 16; k++) {
        const y = Math.round(from + ((to - from) * (back ? 16 - k : k)) / 32);
        await goTo(page, y);
        const off = await offset(page);
        const under = await scene(page).evaluate((el) =>
          ['.plate', 'canvas[data-painted]'].map((q) => {
            const e = el.querySelector(q);
            return e ? Number(getComputedStyle(e).opacity) : 0;
          }),
        );
        if (Math.max(...under) > 0)
          bad.push(`${back ? 'up' : 'down'} at ${off}: ${under.join(' ')}`);
        const warm = await warmth(page);
        if (warm > 0.02) bad.push(`${back ? 'up' : 'down'} at ${off}: warmth ${warm.toFixed(3)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test('the ember comes up on the nozzle of still D, as the page crops it', async ({ page }) => {
    test.setTimeout(180_000);
    const { from, to } = await toLiftOff(page);
    // Just into the flight: the still's jet is still up, the ember on its nozzle.
    for (let k = 1; k <= 40; k++) {
      await goTo(page, Math.round(from + ((to - from) * k) / 40));
      const off = await offset(page);
      if (off > 0.01) break;
    }
    const ember = await page.evaluate(() => {
      const e = document.querySelector<HTMLElement>('[data-stage-ember]');
      const css = e ? getComputedStyle(e) : null;
      return {
        x: parseFloat(css?.getPropertyValue('--ex') ?? ''),
        y: parseFloat(css?.getPropertyValue('--ey') ?? ''),
      };
    });
    expect(Number.isFinite(ember.x) && Number.isFinite(ember.y)).toBe(true);
    // Still D's nozzle as the page crops it (the jet sits there in the still itself:
    // src/start/stills.test.ts), not the live picture's, which is 28 px away at 1440 by 900.
    const [nx, ny] = await page
      .evaluate(() => [innerWidth, innerHeight])
      .then(([w, h]) => stillNozzle(w ?? 0, h ?? 0));
    expect(Math.abs(ember.x - nx), `ember ${ember.x}, nozzle ${nx}`).toBeLessThan(1);
    expect(Math.abs(ember.y - ny), `ember ${ember.y}, nozzle ${ny}`).toBeLessThan(1);
  });
});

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

/** The renderer reports a GPU (not a CPU one), so the Start builds its painting. */
const maskGpu = (page: Page) =>
  page.addInitScript(() => {
    for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const get = C.prototype.getParameter;
      C.prototype.getParameter = function (this: WebGLRenderingContext, name: number) {
        if (name === 0x9246) return 'Test GPU';
        return get.call(this, name) as unknown;
      } as typeof get;
    }
  });

/** Mean red minus mean blue (0 to 1) of the screen: above 0.04, the plateau's dusk is back. */
const warmth = async (page: Page): Promise<number> => {
  const png = await page.screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = Math.round((64 * img.height) / img.width);
    const ctx = c.getContext('2d');
    if (!ctx) return 0;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += ((d[i] ?? 0) - (d[i + 2] ?? 0)) / 255;
    return s / (d.length / 4);
  }, png.toString('base64'));
};

/** The painting drew the step asked for, or it found the machine too slow and the stills took over. */
const settledPicture = (page: Page) =>
  expect
    .poll(
      () =>
        scene(page).evaluate(
          (el) => el.hasAttribute('data-caught') || el.hasAttribute('data-still'),
        ),
      { timeout: 120_000 },
    )
    .toBe(true);

test.describe('into orbit with a GPU @gpu', () => {
  test.describe.configure({ timeout: 420_000, retries: 0 });
  test.use({ deviceScaleFactor: 1 });

  test('the painted launch and its ember, never through black', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the CI runner draws WebGL in Chromium');
    await maskGpu(page);
    await page.setViewportSize({ width: 640, height: 400 });
    await noDark(page, 10);
  });

  test('back from the ringed planet: the lift-off, never an empty sky or the dusk', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'the CI runner draws WebGL in Chromium');
    await maskGpu(page);
    await page.setViewportSize({ width: 640, height: 400 });
    await page.goto('/journey');
    await expect.poll(() => active(page)).toBe('start');
    await page.mouse.move(100, 100);
    const stops = await stopsFor(page);
    const d = START_STOPS.length - 1;
    const earth = SCENES.find((sc) => sc.id === 'earth')?.stops.length ?? 3;
    await page.keyboard.press('ArrowDown');
    await stays(page);
    // Down to the lift-off, drawn by the painting.
    await goTo(page, stops[d] ?? 0);
    await settledPicture(page);
    // On to the ringed planet: the Start gives its context away (its renderer is torn down).
    await goTo(page, stops[d + 1 + earth] ?? 0);
    await expect(scene(page)).not.toHaveAttribute('data-caught', { timeout: 120_000 });
    // Back up from the Earth's first stop to the lift-off, and while the painting is rebuilt.
    const bad: string[] = [];
    const look = async (where: string) => {
      const [l, warm] = [await luma(page), await warmth(page)];
      if (l < 0.07) bad.push(`${where}: luma ${l.toFixed(3)}`);
      if (warm > 0.04) bad.push(`${where}: the dusk, warmth ${warm.toFixed(3)}`);
      // While the stills stand in, nothing under them shows: no second pad from a frozen frame.
      const under = await scene(page).evaluate((el) => {
        if (el.hasAttribute('data-caught')) return 0;
        const canvas = el.querySelector('canvas[data-painted]');
        const plate = el.querySelector('.plate');
        return Math.max(
          canvas ? Number(getComputedStyle(canvas).opacity) : 0,
          plate ? Number(getComputedStyle(plate).opacity) : 0,
        );
      });
      if (under > 0) bad.push(`${where}: under the stills at ${under}`);
    };
    const from = stops[d + 1] ?? 0;
    const to = stops[d] ?? 0;
    await goTo(page, from);
    await page.waitForTimeout(1500);
    for (let k = 0; k <= 10; k++) {
      await goTo(page, Math.round(from + ((to - from) * k) / 10));
      await look(`up ${k}/10`);
    }
    for (let k = 0; k < 12; k++) {
      await look(`at the lift-off, ${k * 250} ms`);
      await page.waitForTimeout(250);
    }
    await settledPicture(page);
    await look('rebuilt');
    expect(bad).toEqual([]);
  });
});
