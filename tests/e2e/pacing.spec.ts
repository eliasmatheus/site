import { expect, test, type Page } from '@playwright/test';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { createTimeline, stopPositions } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';

// The journey is told one beat at a time: one gesture moves one stop, wherever it is, and
// every beat shows once, in order, going down and coming back up.

const stopsFor = async (page: Page): Promise<number[]> => {
  const mode = ((await page.locator('[data-stage]').getAttribute('data-mode')) ??
    'fly') as StageMode;
  return stopPositions(createTimeline(SCENES, MODE_CONFIG[mode]));
};

const scrollTop = (page: Page) => page.evaluate(() => Math.round(scrollY));

const goTo = async (page: Page, y: number) => {
  await expect
    .poll(() =>
      page.evaluate((top) => {
        window.scrollTo(0, top);
        window.dispatchEvent(new Event('scroll'));
        return Math.round(window.scrollY);
      }, y),
    )
    .toBe(y);
};

/**
 * A trackpad flick: a burst of wheel deltas and a fading tail, about 2000 px in all. Sent in
 * one go from the page: synthetic events are stamped when they are created, so a busy test
 * browser could otherwise stretch the flick into two gestures (real ones carry input time).
 */
const flick = (page: Page, dir = 1) =>
  page.evaluate((d) => {
    for (const delta of [80, 200, 320, 300, 260, 220, 180, 140, 100, 80, 60, 40, 20, 10]) {
      window.dispatchEvent(
        new WheelEvent('wheel', { deltaY: delta * d, cancelable: true, bubbles: true }),
      );
    }
  }, dir);

/**
 * A finger swipe of `dy` px (positive: the page moves down). Touch events are built by hand
 * (WebKit has no Touch constructor); whatever the page does not cancel scrolls natively, then
 * coasts like iOS momentum.
 */
const swipe = (page: Page, dir = 1) =>
  page.evaluate(async (d) => {
    const dy = d * 260;
    const x = innerWidth / 2;
    const y0 = d > 0 ? innerHeight * 0.7 : innerHeight * 0.3;
    const target = document.elementFromPoint(x, y0) ?? document.body;
    const make = (type: string, y: number): Event => {
      const touch = { identifier: 1, target, clientX: x, clientY: y };
      const ev = new Event(type, { cancelable: true, bubbles: true });
      const list = type === 'touchend' ? [] : [touch];
      Object.defineProperty(ev, 'touches', { value: list });
      Object.defineProperty(ev, 'changedTouches', { value: [touch] });
      return ev;
    };
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    target.dispatchEvent(make('touchstart', y0));
    let native = true;
    let last = y0;
    for (let i = 1; i <= 8; i++) {
      await frame();
      const y = y0 - (dy * i) / 8;
      const ev = make('touchmove', y);
      target.dispatchEvent(ev);
      if (ev.defaultPrevented) native = false;
      else if (native) scrollBy(0, last - y);
      last = y;
    }
    target.dispatchEvent(make('touchend', last));
    if (!native) return;
    let v = dy / 130;
    for (let expected = scrollY; Math.abs(v) > 0.02; v *= 0.968) {
      await frame();
      if (Math.abs(scrollY - expected) > 2) break;
      scrollBy(0, v * 16);
      expected = scrollY;
    }
  }, dir);

/** What the visitor sees, every frame: each channel of the story, while its scene shows. */
function record(): void {
  const w = window as unknown as { __trace: Record<string, string | number>[] };
  w.__trace = [];
  const read = (): void => {
    const shows = (id: string): HTMLElement | null => {
      const el = document.querySelector<HTMLElement>(`[data-scene="${id}"]`);
      return el && getComputedStyle(el).visibility === 'visible' ? el : null;
    };
    const hz = shows('horizon');
    const tf = shows('the-fall');
    const glimpse = tf?.querySelector('[data-glimpse]')?.hasAttribute('data-on')
      ? (tf.querySelector('[data-glimpse-text]')?.textContent ?? '')
      : '';
    w.__trace.push({
      y: Math.round(scrollY),
      scene: document.querySelector<HTMLElement>('[data-stage]')?.dataset['active'] ?? '',
      copy: hz
        ? [...hz.querySelectorAll('[data-beat]')].findIndex((b) => b.hasAttribute('data-on'))
        : -1,
      alerts: hz ? hz.querySelectorAll('[data-alert][data-on]').length : -1,
      glimpse,
      retro: tf?.querySelector<HTMLElement>('[data-retro]')?.dataset['screen'] ?? '',
    });
    requestAnimationFrame(read);
  };
  requestAnimationFrame(read);
}

type Sample = {
  y: number;
  scene: string;
  copy: number;
  alerts: number;
  glimpse: string;
  retro: string;
};

/** One channel's values in the order they showed, each run of the same value once. */
const runs = (trace: Sample[], key: keyof Sample, skip: (v: unknown) => boolean): unknown[] =>
  trace
    .map((s) => s[key])
    .filter((v) => !skip(v))
    .filter((v, i, all) => i === 0 || v !== all[i - 1]);

const CHANNELS: [keyof Sample, (v: unknown) => boolean][] = [
  ['scene', (v) => v === ''],
  ['copy', (v) => v === -1],
  ['alerts', (v) => v === -1],
  ['glimpse', (v) => v === ''],
  ['retro', (v) => v === ''],
];

/**
 * Walks the whole journey down to its last stop and back up to the first, one gesture at a
 * time: slowly (each glide ends before the next gesture) or fast (gestures pile up mid-glide).
 * Checks that the scroll never skipped a stop, that each beat showed once and in order, and
 * that coming back up shows the same beats in reverse.
 */
async function walk(
  page: Page,
  gesture: (dir: number) => Promise<unknown>,
  fast: boolean,
  cuts = false,
) {
  await page.addInitScript(record);
  await page.goto('/journey');
  await page.mouse.move(700, 450).catch(() => {});
  const stops = await stopsFor(page);
  const step = (stops[1] ?? 0) - (stops[0] ?? 0);
  const at = (y: number) => stops.findIndex((s) => Math.abs(s - y) <= 2);
  /** Wait for the glide to end: the scroll rests on a stop. */
  /** Two frames drawn: the trace has seen where the scroll is now. */
  const drawn = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  /** Wait for the glide to end: the scroll rests on a stop other than `from`. */
  const settle = async (from = -1) => {
    let last = -1;
    await expect
      .poll(
        async () => {
          const y = await scrollTop(page);
          const still = y === last && at(y) >= 0 && at(y) !== from;
          last = y;
          return still;
        },
        { intervals: [250], timeout: 20_000 },
      )
      .toBe(true)
      .catch(() => {});
    await drawn();
  };
  const legs: Sample[][] = [];
  for (const dir of [1, -1]) {
    const end = dir > 0 ? stops.length - 1 : 0;
    await page.evaluate(() => {
      (window as unknown as { __trace: unknown[] }).__trace.length = 0;
    });
    let gestures = 0;
    // Past the last stop the scroll is native again: a key pressed there scrolls on.
    const arrived = (y: number) => (dir > 0 ? y >= (stops[end] ?? 0) - 2 : at(y) === end);
    while (!arrived(await scrollTop(page))) {
      // Fast, gestures pile up mid-glide and the extra ones are absorbed.
      expect(gestures++, 'gestures to cross the journey').toBeLessThan(stops.length * 10);
      const before = at(await scrollTop(page));
      await gesture(dir);
      if (fast) {
        await page.waitForTimeout(250);
        continue;
      }
      await settle(before);
      // Slowly, every gesture moves exactly one stop: the same beat of story each time.
      expect(at(await scrollTop(page)), `one gesture from stop ${before}`).toBe(before + dir);
    }
    await settle();
    legs.push(await page.evaluate(() => (window as unknown as { __trace: Sample[] }).__trace));
  }
  const [down = [], up = []] = legs;
  // The scroll never jumped over a stop: frame to frame it glides less than one step (with
  // reduced motion each beat is a cut, exactly one step).
  const inside = (y: number) => y >= (stops[0] ?? 0) - 2 && y <= (stops.at(-1) ?? 0) + 2;
  for (const leg of [down, up]) {
    const moves = leg
      .slice(1)
      .map((s, i) => ({ from: leg[i]?.y ?? s.y, to: s.y }))
      .filter((m) => inside(m.from) && inside(m.to));
    const big = moves.reduce(
      (a, m) => (Math.abs(m.to - m.from) > Math.abs(a.to - a.from) ? m : a),
      {
        from: 0,
        to: 0,
      },
    );
    expect(
      Math.abs(big.to - big.from),
      `largest move in one frame, ${big.from} to ${big.to}`,
    ).toBeLessThanOrEqual(cuts ? step + 2 : step * 0.75);
  }
  const expected: Record<string, unknown[]> = {
    scene: SCENES.map((s) => s.id),
    copy: [0, 1, 2, 3],
    // With reduced motion only the stops show: one alert, then all four at the last line.
    alerts: cuts ? [0, 1, 4] : [0, 1, 2, 3, 4],
    retro: ['0', '1', '2'],
  };
  for (const [key, skip] of CHANNELS) {
    const seen = runs(down, key, skip);
    // Each beat once, in order (a repeat would mean it went away and came back).
    expect(new Set(seen).size, `${key} shows each beat once: ${seen.join(' > ')}`).toBe(
      seen.length,
    );
    if (expected[key]) expect(seen, `${key} going down`).toEqual(expected[key]);
    expect(runs(up, key, skip), `${key} coming back up`).toEqual([...seen].reverse());
  }
  // The fall names every memory on the way down.
  expect(runs(down, 'glimpse', (v) => v === '')).toHaveLength(5);
}

test.describe('pacing', () => {
  test('a long scroll from the first take stops at the next one', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    await page.goto('/journey#horizon');
    const stops = await stopsFor(page);
    const index = SCENES.findIndex((s) => s.id === 'horizon');
    const horizon = createTimeline(SCENES).first[index] ?? 0;
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[horizon]);
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, 1500);
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[horizon + 1]);
  });

  test('one flick moves one beat, in both directions', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[3] ?? 0);
    await flick(page);
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[4]);
    await page.waitForTimeout(300);
    await flick(page);
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[5]);
    await page.waitForTimeout(300);
    await flick(page, -1);
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[4]);
  });

  test('the arrow keys step through the beats too', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a keyboard is a desktop thing');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[2] ?? 0);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[3]);
  });

  test('a swipe moves one beat', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[5] ?? 0);
    await swipe(page);
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[6]);
    await swipe(page, -1);
    await expect.poll(() => scrollTop(page), { timeout: 20_000 }).toBe(stops[5]);
  });
});

/**
 * These walks draw every scene for a minute or more. They run at one device pixel per CSS pixel
 * and, on desktop, in a small window, so they do not starve the timing tests beside them
 * (tests/e2e/renderers.spec.ts does the same). Touch runs on both phones and the wheel on both
 * desktops; the keyboard and reduced motion, which do not depend on the browser's scrolling,
 * run once.
 */
test.describe('the whole journey, beat by beat', () => {
  test.describe.configure({ timeout: 240_000 });
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 900, height: 560 });
  });
  const once = (): void => {
    test.skip(test.info().project.name !== 'chromium-desktop', 'once is enough');
  };

  for (const fast of [false, true]) {
    const pace = fast ? 'fast' : 'slow';
    test(`down and back up, ${pace}`, async ({ page, isMobile }) => {
      await walk(page, (d) => (isMobile ? swipe(page, d) : flick(page, d)), fast);
    });
  }

  test('down and back up with the keyboard', async ({ page }) => {
    once();
    await walk(page, (d) => page.keyboard.press(d > 0 ? 'PageDown' : 'PageUp'), true);
  });

  test('down and back up with reduced motion: a cut per beat', async ({ browser }) => {
    once();
    const ctx = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: { width: 900, height: 560 },
    });
    const page = await ctx.newPage();
    await walk(page, (d) => page.keyboard.press(d > 0 ? 'ArrowDown' : 'ArrowUp'), false, true);
    await ctx.close();
  });
});
