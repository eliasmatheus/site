import { expect, test, type Page } from '@playwright/test';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { autopilotSpans, createTimeline } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';
import { framesPass, gliding, stays } from './stage';

// Past a point of no return the story plays by itself for a few seconds, then hands the scroll
// back (issue #30). Scrolling up on the way rewinds to the point, and nothing stops the visitor
// from leaving: the Work link, the keyboard and the scroll bar work the whole time.

/**
 * The wormhole's tunnel (the Horizon's autopilot), or with `walk` the Start's walk to the tower,
 * in document px, as the engine places it.
 */
const autopilot = async (page: Page, walk = false) => {
  const mode = ((await page.locator('[data-stage]').getAttribute('data-mode')) ??
    'fly') as StageMode;
  const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
  // The Start's walk is an autopilot too: pick the Horizon's, past the Horizon's first stop.
  const horizon = (tl.first[SCENES.findIndex((sc) => sc.id === 'horizon')] ?? 0) * tl.config.step;
  const span = autopilotSpans(tl).find((a) => (walk ? a.from < horizon : a.from >= horizon));
  if (!span) throw new Error('No autopilot in the journey.');
  return { from: Math.round(span.from), to: Math.round(span.to), ms: span.ms };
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

/** A trackpad flick: a ramp, a peak and a momentum tail, one event every 16 ms. */
const flick = (page: Page, dir = 1) =>
  page.evaluate((d) => {
    for (const delta of [4, 25, 105, 240, 190, 130, 85, 54, 34, 21, 13, 8, 5, 3, 2, 1, 1]) {
      const t = performance.now() + 16;
      window.dispatchEvent(new WheelEvent('wheel', { deltaY: delta * d, cancelable: true }));
      while (performance.now() < t) {
        // Busy-wait: the next event is stamped 16 ms later.
      }
    }
  }, dir);

/** Every scroll position the page drew, frame by frame, from now on, with its time. */
const record = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __ys: [number, number][] };
    w.__ys = [];
    const read = (t: number): void => {
      w.__ys.push([Math.round(scrollY), t]);
      requestAnimationFrame(read);
    };
    requestAnimationFrame(read);
  });
const drawn = (page: Page) =>
  page.evaluate(() => (window as unknown as { __ys: [number, number][] }).__ys);

/**
 * A finger swipe (dir 1: the page moves down), as iOS sends it (tests/e2e/pacing.spec.ts has
 * the long story). With `cancelable` false iOS took it over from its first move: it scrolls
 * natively, then coasts like iOS momentum.
 */
const swipe = (page: Page, cancelable = true, dir = 1) =>
  page.evaluate(
    async ([c, d]) => {
      let native = !c;
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const x = innerWidth / 2;
      const y0 = d > 0 ? innerHeight * 0.7 : innerHeight * 0.3;
      const target = document.elementFromPoint(x, y0) ?? document.body;
      const make = (type: string, y: number): Event => {
        const touch = { identifier: 1, target, clientX: x, clientY: y };
        const ev = new Event(type, { cancelable: !native, bubbles: true });
        Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : [touch] });
        Object.defineProperty(ev, 'changedTouches', { value: [touch] });
        return ev;
      };
      target.dispatchEvent(make('touchstart', y0));
      let last = y0;
      for (let i = 1; i <= 10; i++) {
        await frame();
        const y = y0 - d * 260 * (i / 10) ** 2;
        const ev = make('touchmove', y);
        target.dispatchEvent(ev);
        if (!ev.defaultPrevented) native = true;
        if (native) scrollBy(0, last - y);
        last = y;
      }
      target.dispatchEvent(make('touchend', last));
      if (!native) return;
      let v = 12;
      for (let expected = scrollY; v > 0.02; v *= 0.985) {
        await frame();
        if (Math.abs(scrollY - expected) > 2) break;
        if (document.documentElement.style.overflow === 'hidden') break;
        scrollBy(0, d * v * 16);
        expected = scrollY;
      }
    },
    [cancelable, dir] as const,
  );

/** Resolves true once the header shows the rewind mark (within 5 s). */
const watchRewind = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const stage = document.querySelector('[data-stage]');
        const seen = () => stage?.hasAttribute('data-rewind') === true;
        const look = (): void => {
          if (seen()) resolve(true);
          else requestAnimationFrame(look);
        };
        look();
        setTimeout(() => resolve(seen()), 5000);
      }),
  );

/**
 * The run from the point to its end took the autopilot's own time, with nothing dragged ahead
 * and no stretch skipped: a gesture plays it as the button does.
 */
const expectPlayedWhole = async (page: Page, ap: { from: number; to: number; ms: number }) => {
  const ys = await drawn(page);
  // From the first frame past the point to the first one on its end (it rests there after).
  const startAt = ys.findIndex(([y]) => y > ap.from + 2);
  const endAt = ys.findIndex(([y]) => y >= ap.to);
  const run = ys.slice(startAt, endAt + 1);
  const wall = (run.at(-1)?.[1] ?? 0) - (run[0]?.[1] ?? 0);
  // The pacer's own clock: each frame counts at most 100 ms, so a slow test browser (WebGL
  // drawn on the CPU) stretches the run on the wall clock but not on this one.
  const played = run
    .slice(1)
    .reduce((t, [, at], i) => t + Math.min(100, at - (run[i]?.[1] ?? at)), 0);
  const label = `how long it played (ms), ${Math.round(wall)} ms on the wall clock`;
  // A swipe sets it off as the button does: the finger drags none of it ahead (the first and
  // last px round onto the stops, a frame or two).
  expect(played, label).toBeGreaterThan(ap.ms * 0.9);
  // And no longer than its few seconds.
  expect(played, label).toBeLessThan(ap.ms * 1.2);
  // It glided all the way: no frame skipped a stretch of it.
  const step = ap.to - ap.from;
  const moves = ys.slice(1).map(([y], i) => Math.abs(y - (ys[i]?.[0] ?? y)));
  expect(Math.max(...moves), 'largest move in one frame').toBeLessThan(step * 0.25);
};

test.describe('autopilot', () => {
  test.describe.configure({ timeout: 120_000 });
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 900, height: 560 });
  });

  test('one gesture past the point plays on by itself for about five seconds', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/journey');
    const ap = await autopilot(page);
    await goTo(page, ap.from);
    await record(page);
    if (isMobile) await swipe(page);
    else await flick(page);
    // More gestures down while it plays are absorbed: it ends where it ends.
    await gliding(page);
    await framesPass(page, 15);
    if (!isMobile) await flick(page);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(ap.to);
    await stays(page);
    expect(await scrollTop(page), 'it hands the scroll back where it ends').toBe(ap.to);
    await expectPlayedWhole(page, ap);
  });

  test('a swipe on the first frame plays his walk as long as the button does', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const walk = await autopilot(page, true);
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'start');
    await goTo(page, walk.from);
    await record(page);
    // The finger does not drag the walk ahead: it sets it off, and the walk plays all of it.
    await swipe(page);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(walk.to);
    await expectPlayedWhole(page, walk);
  });

  test('a swipe iOS took over coasts into the tunnel and the autopilot plays the rest', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const ap = await autopilot(page);
    await goTo(page, ap.from);
    await swipe(page, false);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(ap.to);
    await stays(page);
    expect(await scrollTop(page), 'it hands the scroll back where it ends').toBe(ap.to);
  });

  test('scrolling up on the way in rewinds to the point', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    await page.goto('/journey');
    const ap = await autopilot(page);
    await goTo(page, ap.from);
    await flick(page);
    // Some way into the run, so there is something to rewind: measured in the run's own
    // progress, however long the frames take.
    await gliding(page);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBeGreaterThan(ap.from + 20);
    const rewound = watchRewind(page);
    await flick(page, -1);
    expect(await rewound, 'the header shows the rewind').toBe(true);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(ap.from);
    await stays(page);
    expect(await scrollTop(page), 'it rests on the point').toBe(ap.from);
  });

  test('a swipe while it plays is absorbed, and a swipe up rewinds', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const ap = await autopilot(page);
    await goTo(page, ap.from);
    await swipe(page);
    await gliding(page);
    await framesPass(page, 10);
    // A swipe down mid-way does not queue anything past the autopilot's end.
    await swipe(page);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(ap.to);
    await stays(page);
    expect(await scrollTop(page), 'nothing queued past the end').toBe(ap.to);
    // Once more, and a swipe up on the way rewinds to the point.
    await goTo(page, ap.from);
    await swipe(page);
    // Some way into the run, so there is something to rewind: measured in the run's own
    // progress, however long the frames take.
    await gliding(page);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBeGreaterThan(ap.from + 20);
    const rewound = watchRewind(page);
    await swipe(page, true, -1);
    expect(await rewound, 'the header shows the rewind').toBe(true);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(ap.from);
    await stays(page);
    expect(await scrollTop(page), 'it rests on the point').toBe(ap.from);
  });

  test('a step up while a run is still on its way to the point goes back up', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'a keyboard is a desktop thing');
    await page.goto('/journey');
    const ap = await autopilot(page);
    const before = ap.from - (ap.to - ap.from) / 2;
    await goTo(page, before);
    await record(page);
    // Down, down again mid-glide (an autopilot queued before the point), then up.
    await page.keyboard.press('ArrowDown');
    await framesPass(page, 2);
    await page.keyboard.press('ArrowDown');
    await framesPass(page, 2);
    const rewound = watchRewind(page);
    await page.keyboard.press('ArrowUp');
    expect(await rewound, 'the header shows the rewind').toBe(true);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(before);
    await stays(page);
    expect(await scrollTop(page), 'back on the stop it came from').toBe(before);
    const ys = (await drawn(page)).map(([y]) => y);
    expect(Math.max(...ys), 'it never reached the point').toBeLessThan(ap.from);
  });

  test('the Work link leaves while it plays', async ({ page }) => {
    await page.goto('/journey');
    const ap = await autopilot(page);
    await goTo(page, ap.from);
    await page.keyboard.press('ArrowDown');
    await gliding(page);
    await page.getByRole('link', { name: 'Work →' }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('the keyboard and the scroll bar leave while it plays', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a keyboard is a desktop thing');
    await page.goto('/journey');
    const ap = await autopilot(page);
    await goTo(page, ap.from);
    await page.keyboard.press('ArrowDown');
    await gliding(page);
    // A key the pacer leaves to the browser (End) lets the autopilot go: the page goes to the
    // end, or, where the browser's End does not scroll (headless Chromium on Linux), it stays
    // where the key caught it instead of playing on to the autopilot's end.
    await page.keyboard.press('End');
    const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await stays(page);
    await framesPass(page, 30);
    const after = await scrollTop(page);
    expect(after >= end - 4 || after < ap.to - 10, `after End, at ${after}`).toBe(true);
    // So does Home.
    await goTo(page, ap.from);
    await page.keyboard.press('ArrowDown');
    await gliding(page);
    await page.keyboard.press('Home');
    await stays(page);
    await framesPass(page, 30);
    const home = await scrollTop(page);
    expect(home <= 4 || home < ap.to - 10, `after Home, at ${home}`).toBe(true);
    // So does the scroll bar (a programmatic scroll here), mid-way through another run.
    await goTo(page, ap.from);
    await page.keyboard.press('ArrowDown');
    await gliding(page);
    await goTo(page, 0);
    await stays(page);
    expect(await scrollTop(page), 'the autopilot let go').toBe(0);
  });

  test('with reduced motion it is one cut, nothing in between', async ({ browser, isMobile }) => {
    test.skip(isMobile, 'a desktop context of its own');
    const ctx = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: { width: 900, height: 560 },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    await page.goto('/journey');
    const ap = await autopilot(page);
    await goTo(page, ap.from);
    await record(page);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => scrollTop(page)).toBe(ap.to);
    await framesPass(page, 5);
    // A busy test browser may draw its first recorded frame after the cut.
    const ys = [...new Set((await drawn(page)).map(([y]) => y))];
    expect(
      ys.filter((y) => y !== ap.from && y !== ap.to),
      'frames in between',
    ).toEqual([]);
    // No flash: the white flash stays off (the tunnel's shaking and bursts are off too).
    await expect(page.locator('[data-stage-flash]')).toHaveCSS('opacity', '0');
    await ctx.close();
  });

  test('with reduced motion a swipe cuts on release, the camera still under the finger', async ({
    browser,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch, a context of its own');
    const ctx = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    await page.goto('/journey');
    // The walk, then the tunnel: each one cut, and nothing drawn while the finger moves.
    for (const ap of [await autopilot(page, true), await autopilot(page)]) {
      await goTo(page, ap.from);
      await record(page);
      await swipe(page);
      await expect.poll(() => scrollTop(page)).toBe(ap.to);
      await framesPass(page, 5);
      const ys = [...new Set((await drawn(page)).map(([y]) => y))];
      expect(
        ys.filter((y) => y !== ap.from && y !== ap.to),
        'frames in between',
      ).toEqual([]);
    }
    await ctx.close();
  });
});
