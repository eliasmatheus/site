import { expect, test, type Browser, type Page } from '@playwright/test';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { autopilotSpans, createTimeline, stopPositions } from '../../src/engine/timeline';
import { autopilotGestureOk } from '../../src/engine/gesture-rules';
import { SCENES } from '../../src/scenes/registry';
import { on, skipOffProject } from './projects';
import { fixedQuality, framesPass } from './stage';

// The journey is told one beat at a time: one gesture moves one stop, wherever it is, and
// every beat shows once, in order, going down and coming back up. Past a point of no return
// (an autopilot) one gesture down plays on by itself to the autopilot's end.

/** Each autopilot as stop indices: one gesture down from `from` lands on `to`. */
const AUTOPILOTS = (() => {
  const tl = createTimeline(SCENES);
  const ys = stopPositions(tl);
  return autopilotSpans(tl).map((a) => ({ from: ys.indexOf(a.from), to: ys.indexOf(a.to) }));
})();
/** Where one gesture from stop `i` lands, going `dir`. */
const nextStop = (i: number, dir: number): number =>
  (dir > 0 ? AUTOPILOTS.find((a) => a.from === i)?.to : undefined) ?? i + dir;

/**
 * The journey's stops in document px, as the engine places them: below the landing on `/`, the
 * journey starts at a fractional point of the page, rounded like the engine rounds it.
 */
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
 * Wheel deltas sent one by one, `gap` ms apart, by the page's own clock: synthetic events are
 * stamped when they are created, so they are spaced by a busy-wait, not by timers a busy test
 * browser could stretch (real events carry the input device's time).
 */
const wheelRun = (page: Page, deltas: number[], gap: number) =>
  page.evaluate(
    ([ds, ms]) => {
      for (const delta of ds) {
        const t = performance.now() + ms;
        window.dispatchEvent(new WheelEvent('wheel', { deltaY: delta, cancelable: true }));
        while (performance.now() < t) {
          // Busy-wait: the next event is stamped `ms` later.
        }
      }
    },
    [deltas, gap] as const,
  );

/**
 * A trackpad flick as a Mac sends it: the fingers speed up (a ramp of small deltas), a peak,
 * then a long momentum tail, one event every 16 ms, about 1700 px and a second in all.
 */
const FLICK = [
  2,
  4,
  10,
  25,
  48,
  105,
  180,
  240,
  220,
  190,
  160,
  130,
  105,
  85,
  68,
  54,
  43,
  34,
  27,
  21,
  17,
  13,
  10,
  8,
  6,
  5,
  4,
  3,
  3,
  2,
  2,
  ...Array<number>(25).fill(1),
];
const flick = (page: Page, dir = 1) =>
  wheelRun(
    page,
    FLICK.map((d) => d * dir),
    16,
  );

/** A flick as one burst of events with the same stamp, optionally after a ramp (fast walks). */
const burst = (page: Page, dir = 1, ramp: number[] = []) =>
  page.evaluate(
    ([d, r]) => {
      for (const delta of [...r, 80, 200, 320, 300, 260, 220, 180, 140, 100, 80, 60, 40, 20, 10]) {
        window.dispatchEvent(
          new WheelEvent('wheel', { deltaY: delta * d, cancelable: true, bubbles: true }),
        );
      }
    },
    [dir, ramp] as const,
  );

/** A mouse wheel turned a few notches in one go. */
const notches = (page: Page, dir = 1, n = 5) =>
  wheelRun(page, Array<number>(n).fill(100 * dir), 40);

/**
 * A finger swipe (dir 1: the page moves down), as iOS sends it. Touch events are built by hand
 * (WebKit has no Touch constructor). The finger starts slowly, a few px per move, then speeds
 * up. As on iOS, the first move the page does not cancel starts a native scroll, and from then
 * on no move can be cancelled: the page scrolls under the finger, then coasts like iOS momentum.
 * `cancelable: false` is a swipe iOS has already taken over from the start. Resolves to whether
 * the swipe scrolled natively.
 */
const swipe = (page: Page, dir = 1, cancelable = true) =>
  page.evaluate(
    async ([d, c]) => {
      const dy = d * 260;
      const x = innerWidth / 2;
      const y0 = d > 0 ? innerHeight * 0.7 : innerHeight * 0.3;
      const target = document.elementFromPoint(x, y0) ?? document.body;
      let native = !c;
      const make = (type: string, y: number): Event => {
        const touch = { identifier: 1, target, clientX: x, clientY: y };
        const ev = new Event(type, { cancelable: !native, bubbles: true });
        const list = type === 'touchend' ? [] : [touch];
        Object.defineProperty(ev, 'touches', { value: list });
        Object.defineProperty(ev, 'changedTouches', { value: [touch] });
        return ev;
      };
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      target.dispatchEvent(make('touchstart', y0));
      let last = y0;
      for (let i = 1; i <= 10; i++) {
        await frame();
        const y = y0 - dy * (i / 10) ** 2;
        const ev = make('touchmove', y);
        target.dispatchEvent(ev);
        if (!ev.defaultPrevented) native = true;
        if (native) scrollBy(0, last - y);
        last = y;
      }
      target.dispatchEvent(make('touchend', last));
      if (!native) return false;
      let v = dy / 100;
      for (let expected = scrollY; Math.abs(v) > 0.02; v *= 0.968) {
        await frame();
        if (Math.abs(scrollY - expected) > 2) break;
        if (document.documentElement.style.overflow === 'hidden') break;
        scrollBy(0, v * 16);
        expected = scrollY;
      }
      return true;
    },
    [dir, cancelable] as const,
  );

/**
 * Wait until the page rests on a stop other than `from` (stop index), as the engine tells it
 * on the stage: no glide under way (`data-glide`), and the stop it rests on (`data-stop`).
 */
const restOn = (page: Page, from: number, message: string) =>
  page
    .waitForFunction(
      (before) => {
        const stage = document.querySelector<HTMLElement>('[data-stage]');
        const stop = stage?.dataset['stop'];
        return !!stage && !stage.hasAttribute('data-glide') && !!stop && Number(stop) !== before;
      },
      from,
      // An autopilot plays for seconds, and frames drawn on the CPU stretch it further.
      { polling: 100, timeout: 90_000 },
    )
    .catch((e: unknown) => {
      throw new Error(`${message}: ${String(e)}`);
    });

/**
 * Wait until the scroll has left `from` (px) and rests, and return where: no glide under way,
 * and the same position over five frames (a native scroll may land off the stops).
 */
const rest = async (page: Page, from: number | undefined): Promise<number> => {
  let y = -1;
  await expect
    .poll(
      async () => {
        y = await scrollTop(page);
        if (y === from) return false;
        await framesPass(page, 5);
        const glide = await page.locator('[data-stage]').getAttribute('data-glide');
        return glide === null && (await scrollTop(page)) === y;
      },
      { intervals: [50], timeout: 90_000 },
    )
    .toBe(true);
  return y;
};

/** Every scroll position the page drew, frame by frame, from now on. */
const frames = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __ys: number[] };
    w.__ys = [];
    const read = (): void => {
      w.__ys.push(Math.round(scrollY));
      requestAnimationFrame(read);
    };
    requestAnimationFrame(read);
  });
const drawnYs = (page: Page) => page.evaluate(() => (window as unknown as { __ys: number[] }).__ys);
/** Largest move from one drawn frame to the next. */
const largestMove = (ys: number[]): number =>
  Math.max(0, ...ys.slice(1).map((y, i) => Math.abs(y - (ys[i] ?? y))));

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

interface Walk {
  /** Gestures pile up mid-glide instead of waiting for each glide to end. */
  fast?: boolean;
  /** Reduced motion: each beat is a cut, exactly one step. */
  cuts?: boolean;
  /** Where the visitor comes from: the journey's own page, or the landing above it. */
  from?: '/journey' | '/';
}

/**
 * Walks the whole journey down to its last stop and back up to the first, one gesture at a
 * time: slowly (each glide ends before the next gesture) or fast (gestures pile up mid-glide).
 * From the landing, the walk starts most of a screen above the first stop. Checks that every
 * gesture moved one stop (slowly) or at most one (fast), that the scroll glided frame by frame,
 * entry from the landing included, that each beat showed once and in order, and that coming
 * back up shows the same beats in reverse.
 */
async function walk(
  page: Page,
  gesture: (dir: number) => Promise<unknown>,
  { fast = false, cuts = false, from = '/journey' }: Walk = {},
) {
  await page.addInitScript(record);
  // The engine logs every gesture the pacer takes (src/engine/engine.ts, gestureLog).
  await page.addInitScript(() => {
    (window as unknown as { __pacerGestures: unknown[] }).__pacerGestures = [];
  });
  await page.goto(from);
  await page.mouse.move(450, 280).catch(() => {});
  const stops = await stopsFor(page);
  const step = (stops[1] ?? 0) - (stops[0] ?? 0);
  if (from === '/') {
    const vh = await page.evaluate(() => window.innerHeight);
    await goTo(page, (stops[0] ?? 0) - Math.round(vh * 0.75));
  }
  const at = (y: number) => stops.findIndex((s) => Math.abs(s - y) <= 2);
  /** Wait for the glide to end on a stop other than `before`; the trace has seen it. */
  const settle = async (before = -2) => {
    await restOn(page, before, `the glide from stop ${before} rests on a stop`);
    await framesPass(page, 2);
    // The pacer tells wheel gestures apart by a pause of 180 ms between events
    // (src/engine/pacing.ts, createWheelGestures): with reduced motion a cut ends at once, and
    // the next turn of the wheel must not come as the tail of this one.
    await page.waitForTimeout(250);
  };
  const legs: Sample[][] = [];
  for (const dir of [1, -1]) {
    const end = dir > 0 ? stops.length - 1 : 0;
    await page.evaluate(() => {
      (window as unknown as { __trace: unknown[] }).__trace.length = 0;
      (window as unknown as { __pacerGestures: unknown[] }).__pacerGestures.length = 0;
    });
    let gestures = 0;
    // Past the last stop the scroll is native again: a key pressed there scrolls on.
    const arrived = (y: number) => (dir > 0 ? y >= (stops[end] ?? 0) - 2 : at(y) === end);
    while (!arrived(await scrollTop(page))) {
      // Fast, gestures pile up mid-glide and the extra ones are absorbed.
      expect(gestures++, 'gestures to cross the journey').toBeLessThan(stops.length * 20);
      const before = at(await scrollTop(page));
      await gesture(dir);
      if (fast) {
        // Spaced by frames, not by the clock: the same point of the glide on any machine.
        await framesPass(page, 6);
        continue;
      }
      await settle(before);
      // Slowly, every gesture moves exactly one stop: the same beat of story each time.
      expect(at(await scrollTop(page)), `one gesture from stop ${before}`).toBe(
        nextStop(before, dir),
      );
    }
    await settle();
    // No gesture moved more than one stop, fast ones included. An autopilot is one gesture.
    const log = await page.evaluate(
      () =>
        (window as unknown as { __pacerGestures: { from: number; to: number; auto: boolean }[] })
          .__pacerGestures,
    );
    for (const g of log) {
      // From the landing above the journey, one gesture lands on its first stop.
      if (g.from < 0 && g.to === 0) continue;
      // An autopilot set off or rewound from inside it (src/engine/gesture-rules.ts).
      if (g.auto && g.to !== g.from)
        expect(autopilotGestureOk(g, AUTOPILOTS), `gesture ${g.from} to ${g.to}`).toBe(true);
      else
        expect(Math.abs(g.to - g.from), `gesture ${g.from} to ${g.to}`).toBeLessThanOrEqual(1.01);
    }
    expect(log.length, 'every gesture logged').toBeGreaterThan(0);
    legs.push(await page.evaluate(() => (window as unknown as { __trace: Sample[] }).__trace));
  }
  const [down = [], up = []] = legs;
  // With reduced motion an autopilot is one cut, from its point to its end.
  const longestCut = Math.max(1, ...AUTOPILOTS.map((a) => a.to - a.from));
  // The scroll glided: frame to frame it moves well under a step, entry from the landing
  // included (with reduced motion each beat is a cut, exactly one step). Past the last stop
  // the scroll is native and not checked.
  const inside = (y: number) => y <= (stops.at(-1) ?? 0) + 2;
  for (const leg of [down, up]) {
    const moves = leg
      .slice(1)
      .map((s, i) => ({ from: leg[i]?.y ?? s.y, to: s.y }))
      .filter((m) => inside(m.from) && inside(m.to));
    const big = moves.reduce(
      (a, m) => (Math.abs(m.to - m.from) > Math.abs(a.to - a.from) ? m : a),
      { from: 0, to: 0 },
    );
    expect(
      Math.abs(big.to - big.from),
      `largest move in one frame, ${big.from} to ${big.to}`,
    ).toBeLessThanOrEqual(cuts ? longestCut * step + 2 : step * 0.4);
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

/** A context with reduced motion, sized like the walks' desktop window. */
const reducedPage = async (browser: Browser) => {
  const ctx = await browser.newContext({
    reducedMotion: 'reduce',
    viewport: { width: 900, height: 560 },
    deviceScaleFactor: 1,
  });
  return { ctx, page: await ctx.newPage() };
};

test.describe('pacing', () => {
  // On a slow machine (WebGL drawn on the CPU) a frame can take a second, and a glide counts
  // at most 100 ms per frame: one beat can take ten seconds there. Light pages, and time.
  test.describe.configure({ timeout: 120_000 });
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 900, height: 560 });
  });
  test('a long scroll from the first take stops at the next one', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    await page.goto('/journey#horizon');
    const stops = await stopsFor(page);
    const index = SCENES.findIndex((s) => s.id === 'horizon');
    const horizon = createTimeline(SCENES).first[index] ?? 0;
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[horizon]);
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, 1500);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[horizon + 1]);
  });

  test('one flick moves one beat, ramp and momentum included, in both directions', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[3] ?? 0);
    await flick(page);
    expect(await rest(page, stops[3])).toBe(stops[4]);
    await flick(page);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[5]);
    await flick(page, -1);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[4]);
  });

  test('a flick that ramps up from a light touch is still one gesture', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[3] ?? 0);
    await burst(page, 1, [3, 10, 25]);
    expect(await rest(page, stops[3])).toBe(stops[4]);
  });

  test('a wheel turned a few notches moves one beat, and one more after a rest', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[3] ?? 0);
    await notches(page, 1, 30);
    expect(await rest(page, stops[3]), 'a wheel kept turning is one gesture').toBe(stops[4]);
    await notches(page);
    expect(await rest(page, stops[4])).toBe(stops[5]);
  });

  test('with reduced motion, a flick or a turn of the wheel cuts one beat', async ({
    browser,
    isMobile,
  }) => {
    test.skip(isMobile, 'the wheel is a desktop gesture');
    const { ctx, page } = await reducedPage(browser);
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[3] ?? 0);
    for (const [i, move] of [
      () => flick(page),
      () => burst(page),
      () => burst(page, 1, [3, 10, 25]),
      () => notches(page, 1, 30),
    ].entries()) {
      await move();
      expect(await rest(page, stops[3 + i]), `gesture ${i}: one cut`).toBe(stops[4 + i]);
    }
    await ctx.close();
  });

  test('the arrow keys step through the beats too', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a keyboard is a desktop thing');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[2] ?? 0);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[3]);
  });

  test('a swipe moves one beat', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[5] ?? 0);
    // The page holds the finger from its very first move, so iOS never takes the swipe over.
    expect(await swipe(page), 'the swipe went native').toBe(false);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[6]);
    expect(await swipe(page, -1), 'the swipe went native').toBe(false);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[5]);
  });

  test('a swipe the page cannot hold still stops at the next beat', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[5] ?? 0);
    await swipe(page, 1, false);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[6]);
  });

  test('on frames that take a third of a second, that swipe still stops at the next beat', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[5] ?? 0);
    // A slow phone, or a test runner drawing WebGL on its CPU: every frame takes 350 ms, longer
    // than the momentum's idle time, so only frames can tell the coast is still going.
    await page.evaluate(() => {
      const jank = (): void => {
        const end = performance.now() + 350;
        while (performance.now() < end) {
          // Busy: this frame takes 350 ms.
        }
        requestAnimationFrame(jank);
      };
      requestAnimationFrame(jank);
    });
    await swipe(page, 1, false);
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(stops[6]);
  });

  test('a swipe up from the first stop, or the door, goes back to the landing', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/');
    const stops = await stopsFor(page);
    const first = stops[0] ?? 0;
    const vh = await page.evaluate(() => window.innerHeight);
    for (const from of [first, first - Math.round(vh * 0.5)]) {
      await goTo(page, from);
      // No stop that way: the browser takes the swipe from its first move.
      expect(await swipe(page, -1), `from ${from}: the swipe went native`).toBe(true);
      expect(await rest(page, from), `from ${from}: back on the landing`).toBeLessThan(from);
    }
  });

  test('a sideways drag in the journey is left to the browser', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[5] ?? 0);
    const held = await page.evaluate(async () => {
      const target = document.elementFromPoint(innerWidth / 2, innerHeight / 2) ?? document.body;
      const make = (type: string, x: number, y: number): Event => {
        const touch = { identifier: 1, target, clientX: x, clientY: y };
        const ev = new Event(type, { cancelable: true, bubbles: true });
        Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : [touch] });
        Object.defineProperty(ev, 'changedTouches', { value: [touch] });
        return ev;
      };
      const y = innerHeight / 2;
      target.dispatchEvent(make('touchstart', 100, y));
      const prevented: boolean[] = [];
      for (const [dx, dy] of [
        [3, 1],
        [8, 2],
        [20, 3],
        [40, 5],
      ] as const) {
        const ev = make('touchmove', 100 + dx, y - dy);
        target.dispatchEvent(ev);
        prevented.push(ev.defaultPrevented);
      }
      target.dispatchEvent(make('touchend', 140, y - 5));
      return prevented;
    });
    expect(held, 'touchmoves the page cancelled').toEqual([false, false, false, false]);
    expect(await scrollTop(page)).toBe(stops[5]);
  });

  test('pinch-zoomed in, a swipe pans the page instead of moving a beat', async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(!isMobile || browserName !== 'chromium', 'zoom is set through Chromium (CDP)');
    await page.goto('/journey');
    const stops = await stopsFor(page);
    await goTo(page, stops[5] ?? 0);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await expect.poll(() => page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(2);
    expect(await swipe(page), 'the browser took the swipe').toBe(true);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  });

  test('from the landing, the journey glides in, it does not cut', async ({ page, isMobile }) => {
    test.setTimeout(60_000);
    await page.goto('/');
    const stops = await stopsFor(page);
    const first = stops[0] ?? 0;
    const step = (stops[1] ?? 0) - first;
    const vh = await page.evaluate(() => window.innerHeight);
    await goTo(page, first - Math.round(vh * 0.75));
    await frames(page);
    if (isMobile) await swipe(page);
    else await page.keyboard.press('PageDown');
    await expect.poll(() => scrollTop(page), { timeout: 90_000 }).toBe(first);
    const ys = await drawnYs(page);
    expect(largestMove(ys), `frames ${ys.join(' ')}`).toBeLessThan(step * 0.4);
  });
});

/**
 * These walks draw every scene for a minute or more. They run at one device pixel per CSS pixel
 * and, on desktop, in a small window, so they do not starve the timing tests beside them
 * (tests/e2e/renderers.spec.ts does the same).
 *
 * Each walk runs where its input is real: the trackpad on Chromium for the desktop, the finger
 * on WebKit for the phone, the mouse wheel on WebKit for the desktop, the keyboard and reduced
 * motion once. Every input on every frame time, reduced motion included, is walked in Vitest in
 * milliseconds (src/engine/pacer.journey.test.ts): these walks check the real browser's events
 * and what each beat shows.
 *
 * In the CI's slow lanes each walk is a shard of its own (scripts/e2e-lanes.mjs), in this order,
 * so the two shortest come first: Playwright gives the first shard the extra test.
 */
test.describe('the whole journey, beat by beat @slow', () => {
  // No retries: a walk that runs out of time fails at once instead of taking three times as
  // long to fail (a retry lands on the same slow runner).
  test.describe.configure({ timeout: 300_000, retries: 0 });
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page, isMobile }) => {
    skipOffProject();
    await fixedQuality(page);
    if (!isMobile) await page.setViewportSize({ width: 900, height: 560 });
  });

  test('down and back up with the keyboard', on('chromium-desktop'), async ({ page }) => {
    await walk(page, (d) => page.keyboard.press(d > 0 ? 'PageDown' : 'PageUp'), { fast: true });
  });

  test(
    'down and back up, fast',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ page, isMobile }) => {
      await walk(page, (d) => (isMobile ? swipe(page, d) : burst(page, d)), { fast: true });
    },
  );

  test(
    'down and back up, slow',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ page, isMobile }) => {
      await walk(page, (d) => (isMobile ? swipe(page, d) : flick(page, d)));
    },
  );

  test(
    'from the landing, down and back up',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ page, isMobile }) => {
      // On the landing the wheel scrolls natively, which synthetic wheel events cannot do: the
      // way in is a real wheel event from the test browser, then flicks inside the journey.
      let inside = false;
      await walk(
        page,
        async (d) => {
          if (isMobile) return swipe(page, d);
          if (inside) return flick(page, d);
          inside = true;
          return page.mouse.wheel(0, 500);
        },
        { from: '/' },
      );
    },
  );

  test('down and back up with a mouse wheel', on('webkit-desktop'), async ({ page }) => {
    await walk(page, (d) => notches(page, d));
  });

  // A trackpad: the input whose tail could run into the next cut (a cut ends at once).
  test(
    'with reduced motion and a trackpad: a cut per beat',
    on('chromium-desktop'),
    async ({ browser }) => {
      const { ctx, page } = await reducedPage(browser);
      await fixedQuality(page);
      await walk(page, (d) => flick(page, d), { cuts: true });
      await ctx.close();
    },
  );
});
