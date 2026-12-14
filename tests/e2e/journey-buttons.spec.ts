import { expect, test, type Page } from '@playwright/test';
import { framesPass, stays } from './stage';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { createTimeline, stopPositions } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';
import { START_STOPS } from '../../src/start/stops';

// The journey's buttons move on exactly as one scroll gesture would, and work wherever they can
// be seen. The Horizon's first stop is lit from the first paint, still or shader, never black.

/** The journey's stops in document px, rounded like the engine rounds them. */
const stopsFor = async (page: Page): Promise<number[]> => {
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

const scrollTop = (page: Page) => page.evaluate(() => Math.round(scrollY));

/** Records every scroll position the page shows, frame by frame, until `takeScroll`. */
const recordScroll = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { seen: number[] };
    w.seen = [];
    const look = (): void => {
      const y = Math.round(scrollY);
      if (w.seen[w.seen.length - 1] !== y) w.seen.push(y);
      if (w.seen.length < 5000) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
const takeScroll = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: number[] }).seen);

/** Click or, on a touch screen, tap. */
const press = async (page: Page, name: string | RegExp, touch: boolean) => {
  const link = page.getByRole('link', { name });
  if (touch) await link.tap();
  else await link.click();
};

/** Does a click on the middle of what shows of the element reach it? */
const takesClicks = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const a = document.querySelector<HTMLElement>(sel);
    if (!a) return false;
    const r = a.getBoundingClientRect();
    const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
    const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
    const hit = document.elementFromPoint(x, y);
    return hit !== null && (hit === a || a.contains(hit));
  }, selector);

/** How much of the element shows: its own opacity times every ancestor's, 0 when hidden. */
const shows = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const a = document.querySelector<HTMLElement>(sel);
    if (!a) return 0;
    const r = a.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return 0;
    // Visibility is inherited and a child can turn it back on (the stage is hidden in CSS while
    // its layers show): the element's own computed value is the one that counts.
    if (getComputedStyle(a).visibility !== 'visible') return 0;
    let op = 1;
    for (let e: HTMLElement | null = a; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none') return 0;
      op *= Number(cs.opacity);
    }
    return op;
  }, selector);

/**
 * No WebGL: the first frame stays on its painted plate. The walk tests measure the pacing (one
 * gesture, one stop), not the painting, whose pose is unit tested (src/start/walk.ts). On the CI
 * runner WebKit draws WebGL on the CPU without saying so, and a frame of the painting can take
 * seconds, which slows every glide down by design (a slow frame counts at most 100 ms).
 */
const withoutWebGl = (page: Page) =>
  page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string) {
      if (id.startsWith('webgl') || id === 'experimental-webgl') return null;
      // eslint-disable-next-line prefer-rest-params
      return get.apply(this, arguments as unknown as Parameters<typeof get>);
    } as typeof get;
  });

const jumpTo = (page: Page, y: number) =>
  page.evaluate((top) => {
    window.scrollTo({ top, behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
  }, y);

test.describe('Begin the journey', () => {
  test('glides into the first frame like one scroll gesture, on the same page', async ({
    page,
  }, info) => {
    test.setTimeout(240_000);
    const touch = info.project.use.hasTouch === true;
    await page.goto('/');
    await page.locator('#door').scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('#door a').isVisible()).toBe(true);
    const from = await scrollTop(page);
    const [first] = await stopsFor(page);
    await recordScroll(page);
    await press(page, 'Begin the journey', touch);
    // The same page, no reload: the glide lands on the first stop, frame by frame.
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(first);
    await expect(page).toHaveURL(/\/$/);
    const path = await takeScroll(page);
    expect(path.filter((y) => y > from && y < (first ?? 0)).length).toBeGreaterThan(3);
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'start');
  });
});

test.describe('Begin the journey, pressed twice', () => {
  test('a double click is one gesture: it lands on the first frame', async ({ page }, info) => {
    test.skip(info.project.use.hasTouch === true, 'a double click is a mouse thing');
    test.setTimeout(240_000);
    await withoutWebGl(page);
    await page.goto('/');
    await page.locator('#door').scrollIntoViewIfNeeded();
    const [first] = await stopsFor(page);
    await page.getByRole('link', { name: 'Begin the journey' }).dblclick();
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(first);
    // Nothing more was queued: it stays there.
    await stays(page);
    expect(await scrollTop(page)).toBe(first);
  });

  test('Enter held down is one gesture too', async ({ page }) => {
    test.setTimeout(240_000);
    await withoutWebGl(page);
    await page.goto('/');
    await page.locator('#door').scrollIntoViewIfNeeded();
    const [first] = await stopsFor(page);
    await page.getByRole('link', { name: 'Begin the journey' }).focus();
    // A key held down repeats: the first keydown, then repeats (Playwright marks them).
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(first);
    await stays(page);
    expect(await scrollTop(page)).toBe(first);
  });
});

test.describe('Horizon, the first stop', () => {
  test('is lit from the first paint, before and after the shader takes over', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/journey#horizon');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'horizon');
    const horizon = page.locator('.horizon');
    const planet = page.locator('.horizon .still.planet');
    const canvas = page.locator('.horizon .gl');
    /** The crescent on screen: the still, or the shader's frame once it draws. */
    const lit = async (): Promise<number> =>
      Math.max(
        Number(await planet.evaluate((e) => getComputedStyle(e).opacity)),
        (await horizon.getAttribute('data-ready')) === null
          ? 0
          : Number(await canvas.evaluate((e) => getComputedStyle(e).opacity)),
      );
    // While the scene loads, before any gesture: the still's crescent, never a black frame.
    const before: number[] = [];
    for (let i = 0; i < 8; i++) {
      before.push(await lit());
      await page.waitForTimeout(250);
    }
    expect(Math.min(...before), before.join(' ')).toBeGreaterThan(0.9);
    // A first sign of a visitor builds the shader; the frame stays lit through the swap.
    await page.mouse.move(100, 100);
    await expect(horizon).toHaveAttribute('data-ready', '', { timeout: 60_000 });
    const after: number[] = [];
    for (let i = 0; i < 8; i++) {
      after.push(await lit());
      await page.waitForTimeout(250);
    }
    expect(Math.min(...after), after.join(' ')).toBeGreaterThan(0.45);
    expect(after.at(-1)).toBeGreaterThan(0.9);
  });
});

test.describe('Start the journey', () => {
  test('plays his walk to the lip, the same as one scroll gesture', async ({ page }, info) => {
    test.setTimeout(240_000);
    await withoutWebGl(page);
    const touch = info.project.use.hasTouch === true;
    await page.goto('/journey');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'start');
    const [first, walked, ...launch] = await stopsFor(page);
    await recordScroll(page);
    await press(page, 'Start the journey', touch);
    // The walk is a point of no return: one gesture plays it by itself to the second stop.
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(walked);
    const path = await takeScroll(page);
    expect(path.filter((y) => y > (first ?? 0) && y < (walked ?? 0)).length).toBeGreaterThan(5);
    await expect(page.getByRole('heading', { name: 'To the stars' })).toBeHidden();
    await expect(page).toHaveURL(/\/journey$/);
    // The path, boarding and the lift-off: one gesture each, as a scroll would, still the Start.
    for (const stop of launch.slice(0, 3)) {
      await page.keyboard.press('ArrowDown');
      await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(stop);
      expect(await page.locator('[data-stage]').getAttribute('data-active')).toBe('start');
    }
    // The next one follows the rocket into orbit: the Earth departure.
    await page.keyboard.press('ArrowDown');
    await expect
      .poll(() => page.locator('[data-stage]').getAttribute('data-active'), { timeout: 60_000 })
      .toBe('earth');
  });

  test('a wheel gesture on the first frame lands where the button does', async ({ page }, info) => {
    test.skip(info.project.use.hasTouch === true, 'wheel: desktop');
    test.setTimeout(240_000);
    await withoutWebGl(page);
    await page.goto('/journey');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'start');
    const [, walked] = await stopsFor(page);
    await page.mouse.move(200, 200);
    await page.mouse.wheel(0, 120);
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(walked);
  });

  test('takes clicks over the door, while the journey fades in', async ({ page }, info) => {
    test.setTimeout(240_000);
    await withoutWebGl(page);
    const touch = info.project.use.hasTouch === true;
    await page.goto('/');
    await page.locator('#door').scrollIntoViewIfNeeded();
    const [first, walked] = await stopsFor(page);
    // Half a screen above the journey: the stage is half in, over the door.
    const h = await page.evaluate(() => innerHeight);
    await jumpTo(page, (first ?? 0) - Math.round(h * 0.2));
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-entering', '');
    await expect.poll(() => shows(page, 'a.start'), { timeout: 30_000 }).toBeGreaterThan(0.3);
    expect(await takesClicks(page, 'a.start')).toBe(true);
    // From above the journey a gesture goes to its first stop; the next plays the walk.
    await press(page, 'Start the journey', touch);
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(first);
    await press(page, 'Start the journey', touch);
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(walked);
  });
});

test.describe('Start the journey, where it is painted', () => {
  test('takes no click before it shows over the door, nor after, and every one while it shows', async ({
    page,
  }, info) => {
    test.setTimeout(240_000);
    await withoutWebGl(page);
    const touch = info.project.use.hasTouch === true;
    await page.goto('/');
    // A sign of a visitor: the stage joins the layout, its layers can show under it.
    await page.mouse.move(200, 200);
    const [first] = await stopsFor(page);
    const h = await page.evaluate(() => innerHeight);
    const stage = page.locator('[data-stage]');
    /** Where the middle of the button is on screen, if it is. */
    const middle = () =>
      page.evaluate(() => {
        const r = document.querySelector('a.start')?.getBoundingClientRect();
        if (!r || r.bottom <= 0 || r.top >= innerHeight) return null;
        return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
      });
    const check = async (y: number, label: string): Promise<boolean> => {
      await jumpTo(page, y);
      await framesPass(page, 3);
      const at = await middle();
      if (!at) return false;
      const painted = await shows(page, 'a.start');
      expect(await takesClicks(page, 'a.start'), `${label}, painted ${painted}`).toBe(painted > 0);
      return painted === 0;
    };
    // On the way in, from where the button is still under the door (the stage at opacity 0) to
    // the journey: the first frame the stage is painted, it answers. The first position is
    // the one of the review (issue #114), reached before the stage ever showed.
    const unpainted: number[] = [];
    for (const k of [1.35, 1.2, 1, 0.8, 0.65, 0.6, 0.55, 0.4, 0.2, 0.05]) {
      const y = (first ?? 0) - Math.round(h * k);
      if (await check(y, `in, ${k} screens above`)) unpainted.push(y);
    }
    expect(unpainted.length, 'positions with the button on screen, unpainted').toBeGreaterThan(1);
    // A real press on the first of them does nothing: the page stays where it is.
    await jumpTo(page, unpainted[0] ?? 0);
    await framesPass(page, 3);
    const at = await middle();
    expect(at).not.toBeNull();
    const before = await scrollTop(page);
    if (touch) await page.touchscreen.tap(at?.x ?? 0, at?.y ?? 0);
    else await page.mouse.click(at?.x ?? 0, at?.y ?? 0);
    await framesPass(page, 10);
    await expect(stage).not.toHaveAttribute('data-glide', '');
    expect(await scrollTop(page)).toBe(before);
    // And back: in the journey, then up to the door again.
    await jumpTo(page, first ?? 0);
    await expect.poll(() => shows(page, 'a.start'), { timeout: 30_000 }).toBeGreaterThan(0.9);
    for (const k of [0.05, 0.3, 0.55, 0.65, 0.8, 1, 1.35]) {
      await check((first ?? 0) - Math.round(h * k), `back, ${k} screens above`);
    }
  });
});

test.describe('back up to the door', () => {
  test('one way on: the first frame words and its way in go before the door comes back', async ({
    page,
  }, info) => {
    test.setTimeout(240_000);
    await withoutWebGl(page);
    const touch = info.project.use.hasTouch === true;
    await page.goto('/');
    await page.locator('#door').scrollIntoViewIfNeeded();
    const [first] = await stopsFor(page);
    const stage = page.locator('[data-stage]');
    // In the journey first, on its first frame.
    await jumpTo(page, first ?? 0);
    await expect(stage).not.toHaveAttribute('data-entering', '');
    await expect.poll(() => shows(page, 'a.start'), { timeout: 30_000 }).toBeGreaterThan(0.9);
    // Then back up, stopping halfway while the door comes back.
    const h = await page.evaluate(() => innerHeight);
    await jumpTo(page, (first ?? 0) - Math.round(h * 0.3));
    await expect(stage).toHaveAttribute('data-leaving', '');
    await expect.poll(() => shows(page, '[data-scene="start"] .chapter')).toBe(0);
    await expect.poll(() => shows(page, '[data-scene="start"] .who')).toBe(0);
    expect(await shows(page, 'a.start')).toBe(0);
    // Nothing on the stage takes focus or a tap; the door's way in does.
    await page.locator('a.start').evaluate((a: HTMLElement) => a.focus());
    expect(await page.evaluate(() => document.activeElement?.matches('a.start') ?? false)).toBe(
      false,
    );
    expect(await shows(page, '#door a')).toBeGreaterThan(0);
    expect(await takesClicks(page, '#door a')).toBe(true);
    await press(page, 'Begin the journey', touch);
    await expect.poll(() => scrollTop(page), { timeout: 60_000 }).toBe(first);
    // Back in, the first frame's words are there again.
    await expect(stage).not.toHaveAttribute('data-leaving', '');
    await expect.poll(() => shows(page, 'a.start'), { timeout: 30_000 }).toBeGreaterThan(0.9);
  });
});

test.describe('a flight between two scenes', () => {
  test('the scene in front takes the pointer while it shows, the middle included', async ({
    page,
  }) => {
    test.setTimeout(400_000);
    await withoutWebGl(page);
    await page.goto('/journey');
    await expect(page.locator('[data-stage]')).toHaveAttribute('data-active', 'start');
    // From the Start's lift-off to the Earth departure's first stop: the camera flies.
    const stops = await stopsFor(page);
    const earth = stops[START_STOPS.length];
    const from = stops[START_STOPS.length - 1] ?? 0;
    const span = (earth ?? 0) - from;
    let checked = 0;
    for (let k = 1; k < 10; k++) {
      const y = from + Math.round((span * k) / 10);
      const front = k <= 5 ? 'start' : 'earth';
      await jumpTo(page, y);
      // The engine applies the jump on its next frame, which a slow runner (WebKit drawing on
      // the CPU) can take a while to reach: wait for it rather than for a fixed time.
      const read = () =>
        page.evaluate((id) => {
          const layer = document.querySelector<HTMLElement>(`[data-scene="${id}"]`);
          if (!layer) return null;
          const cs = getComputedStyle(layer);
          // A layer the engine hid keeps the last opacity it was given: visibility tells.
          if (cs.visibility !== 'visible' || Number(cs.opacity) < 0.05) return null;
          const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
          return el?.closest('[data-scene]')?.getAttribute('data-scene') ?? 'none';
        }, front);
      let hit = await read();
      for (let tries = 0; hit !== null && hit !== front && tries < 40; tries++) {
        await page.waitForTimeout(50);
        hit = await read();
      }
      if (hit === null) continue;
      checked++;
      expect(hit, `at ${k}/10 of the flight`).toBe(front);
    }
    // Both sides of the flight, the exact middle (5/10, the one leaving) among them.
    expect(checked).toBeGreaterThan(2);
  });
});
