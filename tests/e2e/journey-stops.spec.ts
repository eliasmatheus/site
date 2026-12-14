import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { autopilotSpans, createTimeline, stopPositions } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';
import { MOUTH_AT } from '../../src/scenes/horizon/beats';
import { on, skipOffProject } from './projects';
import { fixedQuality, framesPass, jump, markMoving, softwareGpu, stopsFor } from './stage';

// Every stop of the journey, the page moved there directly (no gesture: tests/e2e/pacing.spec.ts
// walks the gestures), down to the end and back up. Without a GPU, as the CI's runners are (the
// renderer is masked as one drawing on the CPU, so a laptop takes the same path):
//
// - One way on at a time: at most one invitation to go on ("Begin the journey" on the door,
//   "Start the journey" on the first frame) shows and takes a click, at every stop and while the
//   door comes back on the way up (the two once showed together there). On the way down, while
//   the journey fades in over the door, both may: they move on alike (src/components/Stage.astro).
// - A picture at every stop of a WebGL scene: the scenes keep a still picture there
//   (src/scenes/software-gl.ts). It must be there, decoded and covering the screen, with no word
//   about what the machine cannot draw over it.
// - The cinema bars where the film is, the same coming back, never on a phone or with reduced
//   motion.
// - With reduced motion nothing moves at a stop (@slow).
// - Coming back up shows the picture going down showed, at each stop and mid-flight (@slow).
//
// The file name puts it before pacing.spec.ts: in the CI's slow shards (scripts/e2e-lanes.mjs)
// its two short @slow tests share the first one.

/**
 * The invitations to go on that show and take a click, by their text. Shows: what is left of
 * it through the opacity of every box around it, past a tenth. Takes a click: the middle of it,
 * as much as is on screen, reaches it.
 */
const waysOn = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a[data-journey-next]')].flatMap((a) => {
      const r = a.getBoundingClientRect();
      const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
      const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
      if (r.width === 0 || x <= 0 || y <= 0 || x >= innerWidth || y >= innerHeight) return [];
      // Visibility is inherited and a child can turn it back on (the stage is hidden in CSS while
      // its layers show): the element's own value is the one that counts.
      if (getComputedStyle(a).visibility !== 'visible') return [];
      let alpha = 1;
      for (let el: Element | null = a; el; el = el.parentElement) {
        const css = getComputedStyle(el);
        if (css.display === 'none') return [];
        alpha *= Number(css.opacity);
      }
      if (alpha <= 0.1) return [];
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(hit === a || a.contains(hit)) || a.closest('[inert]')) return [];
      return [a.textContent?.trim() ?? ''];
    }),
  );

/**
 * What stands for the scene's picture: a decoded image (an <img>, or a box's background) that
 * shows and covers most of the screen, or the scene's own drawing once it is ready (the
 * Horizon's shader still runs on a CPU). Null: nothing, or a word about WebGL over it.
 */
const picture = (page: Page, id: string) =>
  page.evaluate(async (scene) => {
    const layer = document.querySelector<HTMLElement>(`[data-scene="${scene}"]`);
    if (!layer) return null;
    const notice = layer.querySelector<HTMLElement>('[data-no-webgl]');
    if (notice && !notice.hidden && getComputedStyle(notice).display !== 'none') return null;
    if (layer.hasAttribute('data-ready')) return 'drawn';
    const shows = (el: Element): boolean => {
      if (getComputedStyle(el).visibility !== 'visible') return false;
      let alpha = 1;
      for (let e: Element | null = el; e && e !== layer.parentElement; e = e.parentElement) {
        const css = getComputedStyle(e);
        if (css.display === 'none') return false;
        alpha *= Number(css.opacity);
      }
      const r = el.getBoundingClientRect();
      const w = Math.min(innerWidth, r.right) - Math.max(0, r.left);
      const h = Math.min(innerHeight, r.bottom) - Math.max(0, r.top);
      return alpha > 0.5 && w > 0 && h > 0 && w * h >= innerWidth * innerHeight * 0.5;
    };
    const decoded = async (src: string): Promise<boolean> => {
      const img = new Image();
      img.src = src;
      try {
        await img.decode();
        return img.naturalWidth > 0;
      } catch {
        return false;
      }
    };
    for (const el of layer.querySelectorAll('*')) {
      if (!shows(el)) continue;
      if (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0) {
        return `img ${new URL(el.src).pathname}`;
      }
      const urls = [...getComputedStyle(el).backgroundImage.matchAll(/url\("?([^")]+)"?\)/g)];
      for (const [, src] of urls) {
        if (src && (await decoded(src))) return `background ${new URL(src).pathname}`;
      }
    }
    return null;
  }, id);

// About twenty seconds on a laptop: no stop takes a gesture, and the Horizon draws at its floor.
test.describe('every stop, down and back up', () => {
  test.describe.configure({ timeout: 180_000 });
  test.use({ deviceScaleFactor: 1 });

  test(
    'without a GPU: one way on at a time, and a picture at every stop',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ page, isMobile }) => {
      skipOffProject();
      await softwareGpu(page);
      await fixedQuality(page);
      if (!isMobile) await page.setViewportSize({ width: 900, height: 560 });
      await page.goto('/');
      // The first sign of a visitor: the journey may load (issue #98).
      await page.mouse.move(100, 100).catch(() => {});
      const stops = await stopsFor(page);
      const first = stops[0] ?? 0;
      const vh = await page.evaluate(() => window.innerHeight);
      // The door's way in, mid-screen.
      const door = await page.evaluate(() => {
        const r = document.querySelector('#door a')?.getBoundingClientRect();
        return Math.round((r ? r.top + r.height / 2 : 0) + scrollY - innerHeight / 2);
      });
      // The door, then the journey fading in over it (engine.ts, entry: over 0.6 of a screen).
      const above = [0, door, ...[0.9, 0.6, 0.3].map((k) => first - Math.round(vh * k))];
      const places = [
        ...above.map((y) => ({ y, stop: -1 })),
        ...stops.map((y, stop) => ({ y, stop })),
      ];
      const gl = new Set(SCENES.filter((s) => s.gl).map((s) => s.id));
      const pictures: string[] = [];
      for (const [leg, list] of [
        ['down', places],
        ['up', [...places].reverse()],
      ] as const) {
        for (const { y, stop } of list) {
          await jump(page, y, stop);
          const where = `${leg}, ${stop >= 0 ? `stop ${stop}` : `${y}px above the journey`}`;
          const ways = await waysOn(page);
          const fadingIn = leg === 'down' && stop < 0 && y > door;
          if (!fadingIn) {
            expect(ways.length, `${where}: ways on ${ways.join(', ')}`).toBeLessThanOrEqual(1);
          }
          // Where one way on is expected, it comes (the first frame's words wait for the
          // traveller): the check above is not passing on an empty page.
          const one = y === door ? /Begin the journey/ : stop === 0 ? /Start the journey/ : null;
          if (one) {
            await expect
              .poll(() => waysOn(page), { message: `${where}: its way on`, timeout: 30_000 })
              .toEqual([expect.stringMatching(one)]);
          }
          const id = await page.locator('[data-stage]').getAttribute('data-active');
          if (stop < 0 || !id || !gl.has(id)) continue;
          let shown: string | null = null;
          await expect
            .poll(async () => (shown = await picture(page, id)), {
              message: `${where} (${id}): a picture, decoded, and no word about WebGL`,
              timeout: 20_000,
            })
            .not.toBeNull();
          pictures.push(`${where} ${id}: ${shown}`);
        }
      }
      // The Horizon drew at its floor all along (src/testing/hooks.ts).
      await expect(page.locator('[data-scene="horizon"]')).toHaveAttribute(
        'data-test-quality',
        'floor',
      );
      // Without a GPU the scenes built on three.js keep their stills (the Horizon draws anyway).
      expect(pictures.filter((p) => / start: background /.test(p)).length).toBeGreaterThan(0);
      expect(pictures.filter((p) => / the-fall: img /.test(p)).length).toBeGreaterThan(0);
      test.info().annotations.push({ type: 'pictures', description: pictures.join('\n') });
    },
  );
});

/** Each stop of the journey: its scene and its point in the scene (0 to 1), in order. */
const STOPS = SCENES.flatMap((s) => s.stops.map((p) => ({ id: s.id, p })));

/** Down the stops, then back up: each stop index, twice. */
const downAndUp = (n: number) => [
  ...Array.from({ length: n }, (_, i) => ({ stop: i, leg: 'down' as const })),
  ...Array.from({ length: n }, (_, i) => ({ stop: n - 1 - i, leg: 'up' as const })),
];

const opened = async (page: Page) => {
  await page.goto('/journey');
  await expect(page.locator('[data-stage]')).toHaveAttribute('data-ready', '', { timeout: 30_000 });
  const stops = await stopsFor(page);
  expect(stops, 'one stop per beat of the registry').toHaveLength(STOPS.length);
  return stops;
};

/**
 * The cinema bars over the scene in front, in px: what shows of the top one and of the bottom
 * one (a bar slid away shows nothing).
 */
const bars = (page: Page) =>
  page.evaluate(() => {
    const id = document.querySelector<HTMLElement>('[data-stage]')?.dataset['active'] ?? '';
    const el = document.querySelector(`[data-scene="${id}"] .bars`);
    if (!el || getComputedStyle(el).display === 'none') return [0, 0];
    return (['::before', '::after'] as const).map((side) => {
      const css = getComputedStyle(el, side);
      const h = parseFloat(css.height) || 0;
      const shift = css.transform === 'none' ? 0 : Math.abs(new DOMMatrix(css.transform).m42);
      return Math.round(Math.max(0, h - shift));
    });
  });

test.describe('the cinema bars', () => {
  test.describe.configure({ timeout: 180_000 });
  test.use({ deviceScaleFactor: 1 });

  test(
    'close in at the Earth departure, open at the wormhole, the same coming back; never on a phone',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ page, isMobile }) => {
      skipOffProject();
      await softwareGpu(page);
      await fixedQuality(page);
      // Smaller than the project's window: the Horizon draws on the runner's CPU. The bars keep
      // the proportion (about 149 px each at 1440 x 900, 99 here).
      if (!isMobile) await page.setViewportSize({ width: 960, height: 600 });
      const stops = await opened(page);
      const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
      // 2.39:1 inside the window (Earth.astro, Horizon.astro).
      const bar = Math.round((height - width / 2.39) / 2);
      // The film's scenes and the stop on either side of them.
      const film = STOPS.flatMap((x, i) => (x.id === 'earth' || x.id === 'horizon' ? [i] : []));
      const near = new Set([(film[0] ?? 0) - 1, ...film, (film.at(-1) ?? 0) + 1]);
      for (const { stop, leg } of downAndUp(stops.length)) {
        const s = STOPS[stop];
        if (!s || !near.has(stop)) continue;
        await jump(page, stops[stop] ?? 0, stop);
        // The bars hold through the wormhole's mouth inclusive and open with the plunge into
        // the tunnel (09), first person (Horizon controller, data-cutscene).
        const shot = s.id === 'earth' || (s.id === 'horizon' && s.p <= MOUTH_AT);
        const want = !isMobile && shot ? [bar, bar] : [0, 0];
        await expect
          .poll(() => bars(page), {
            message: `${leg}, stop ${stop} (${s.id} at ${s.p}): the bars`,
            timeout: 15_000,
          })
          .toEqual(want.map((v) => expect.closeTo(v, 0)));
      }
    },
  );

  test('none with reduced motion', on('chromium-desktop'), async ({ browser }) => {
    skipOffProject();
    const ctx = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: { width: 960, height: 600 },
    });
    const page = await ctx.newPage();
    await softwareGpu(page);
    const stops = await opened(page);
    for (const [stop, s] of STOPS.entries()) {
      if (s.id !== 'earth' && s.id !== 'horizon') continue;
      await jump(page, stops[stop] ?? 0, stop);
      expect(await bars(page), `stop ${stop} (${s.id} at ${s.p})`).toEqual([0, 0]);
    }
    await ctx.close();
  });
});

test.describe('reduced motion, stop by stop @slow', () => {
  test.describe.configure({ timeout: 300_000, retries: 0 });

  test(
    'nothing moves: no endless animation, the same picture half a second later, no flight, no flash',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ browser, isMobile }) => {
      skipOffProject();
      const ctx = await browser.newContext({
        reducedMotion: 'reduce',
        deviceScaleFactor: 1,
        ...(isMobile
          ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
          : { viewport: { width: 900, height: 560 } }),
      });
      const page = await ctx.newPage();
      await softwareGpu(page);
      await fixedQuality(page);
      const stops = await opened(page);
      for (const { stop, leg } of downAndUp(stops.length)) {
        const where = `${leg}, stop ${stop} (${STOPS[stop]?.id})`;
        await jump(page, stops[stop] ?? 0, stop);
        // What was set off by getting here (a fade of the copy) has ended.
        await page.evaluate(() =>
          Promise.race([
            Promise.all(
              document
                .getAnimations()
                .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
                .map((a) => a.finished.catch(() => undefined)),
            ),
            new Promise((r) => setTimeout(r, 3000)),
          ]),
        );
        const state = await page.evaluate(() => {
          const running = document
            .getAnimations()
            .filter((a) => a.playState === 'running')
            .map((a) => {
              const t = a.effect?.getComputedTiming();
              const target = (a.effect as KeyframeEffect | null)?.target;
              return {
                name: (a as CSSAnimation).animationName ?? a.constructor.name,
                on: target instanceof Element ? target.className.toString().slice(0, 40) : '',
                endless: t?.iterations === Infinity,
              };
            });
          const flash = document.querySelector<HTMLElement>('[data-stage-flash]');
          return {
            endless: running.filter((a) => a.endless),
            moved: [...document.querySelectorAll<HTMLElement>('[data-scene]')]
              .filter((l) => l.style.visibility === 'visible')
              .filter((l) => l.style.transform !== '' && l.style.transform !== 'none')
              .map((l) => `${l.dataset['scene']}: ${l.style.transform}`),
            flash: flash ? Number(getComputedStyle(flash).opacity) : 0,
          };
        });
        expect.soft(state.endless, `${where}: endless animations`).toEqual([]);
        expect(state.moved, `${where}: a layer in flight`).toEqual([]);
        expect(state.flash, `${where}: the flash`).toBe(0);
        // The Horizon's shader keeps a slowed clock with reduced motion (the tunnel at 0.3, the
        // disk at 0.25, src/scenes/horizon/controller.ts): a choice, not a flight. Everything
        // else, its 2D effects included, holds still.
        await markMoving(page);
        const shader = page.locator('[data-scene="horizon"] canvas[data-gl][data-test-mask]');
        const still = { animations: 'allow' as const, mask: [shader] };
        const a = await page.screenshot(still);
        await page.waitForTimeout(500);
        const b = await page.screenshot(still);
        expect.soft(await differs(page, a, b), `${where}: the picture moved`).toBeLessThan(0.001);
      }
      await ctx.close();
    },
  );
});

/**
 * Two PNG captures of the same size, compared in the page: the share of the screen compared
 * (neither capture masked there: Playwright paints masks #FF00FF) and, of that, the share of
 * pixels that differ (a channel more than 24 apart). Sizes that differ: nothing compared.
 */
async function compare(page: Page, a: Buffer, b: Buffer): Promise<{ off: number; seen: number }> {
  return page.evaluate(
    async ([x, y]) => {
      const load = async (b64: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx?.drawImage(img, 0, 0);
        return ctx?.getImageData(0, 0, c.width, c.height);
      };
      const [p, q] = await Promise.all([load(x), load(y)]);
      if (!p || !q || p.width !== q.width || p.height !== q.height) return { off: 1, seen: 0 };
      const masked = (d: Uint8ClampedArray, i: number) =>
        d[i] === 255 && d[i + 1] === 0 && d[i + 2] === 255;
      let off = 0;
      let seen = 0;
      for (let i = 0; i < p.data.length; i += 4) {
        if (masked(p.data, i) || masked(q.data, i)) continue;
        seen++;
        for (let k = 0; k < 3; k++) {
          if (Math.abs((p.data[i + k] ?? 0) - (q.data[i + k] ?? 0)) > 24) {
            off++;
            break;
          }
        }
      }
      const all = p.width * p.height;
      return { off: seen ? off / seen : 0, seen: seen / all };
    },
    [a.toString('base64'), b.toString('base64')] as const,
  );
}

/** Share of the compared pixels that differ between two captures (see `compare`). */
const differs = async (page: Page, a: Buffer, b: Buffer): Promise<number> =>
  (await compare(page, a, b)).off;

const attach = async (info: TestInfo, name: string, png: Buffer) =>
  info.attach(name, { body: png, contentType: 'image/png' });

/**
 * Going down and coming back up show the same picture at the same place: each stop, and the
 * middle of the way to the next one (a flight between two scenes, or a beat on its way). No image
 * is kept: both captures come from this run, so fonts and the machine do not matter. WebGL and
 * the 2D effects are covered (they move with time); without a GPU the scenes show their stills.
 */
test.describe('down and back up, the same picture @slow', () => {
  test.describe.configure({ timeout: 300_000, retries: 0 });
  test.use({ deviceScaleFactor: 1 });

  test(
    'at every stop and halfway through every flight',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ page, isMobile }, info) => {
      skipOffProject();
      await softwareGpu(page);
      await fixedQuality(page);
      if (!isMobile) await page.setViewportSize({ width: 900, height: 560 });
      const stops = await opened(page);
      // Inside an autopilot (the first frame's walk, the Horizon's tunnel) nobody stops on the
      // way down: it plays on by itself, so no point between its stops is a place. Its stops
      // are (TUNNEL_END inside the tunnel's: a visitor rests there coming back up).
      const tl = createTimeline(SCENES);
      const ys = stopPositions(tl);
      const auto = autopilotSpans(tl).map((a) => ({
        from: ys.indexOf(a.from),
        to: ys.indexOf(a.to),
      }));
      const inAuto = (i: number) => auto.some((a) => i >= a.from && i < a.to);
      // Each stop, and the middle of each flight from one scene to the next (between two beats
      // of a scene the stops already show what changes).
      // The Horizon is left out: its picture is its shader, drawn with time and masked whole, so
      // nothing of it would be compared (the floor below would fail). Its way back is checked
      // by the walks (tests/e2e/pacing.spec.ts, each beat in reverse order).
      const places = stops.flatMap((y, i) => {
        if (STOPS[i]?.id === 'horizon') return [];
        const next = stops[i + 1];
        const flight = STOPS[i + 1] !== undefined && STOPS[i + 1]?.id !== STOPS[i]?.id;
        return next === undefined || inAuto(i) || !flight
          ? [{ y, stop: i }]
          : [
              { y, stop: i },
              { y: Math.round((y + next) / 2), stop: -1 },
            ];
      });
      const capture = async () =>
        page.screenshot({
          animations: 'disabled',
          caret: 'hide',
          // Drawn with time, not with the scroll: the shader, the 3D, the 2D effects.
          mask: [page.locator(await markMoving(page))],
        });
      // Once the picture holds: a scene reached by a jump may still be playing into place (the
      // first frame going dark after the walk), as it would have played on the way.
      const shoot = async () => {
        let last = await capture();
        for (let k = 0; k < 20; k++) {
          await page.waitForTimeout(250);
          const next = await capture();
          if ((await differs(page, last, next)) < 0.001) return next;
          last = next;
        }
        return last;
      };
      const down = new Map<number, Buffer>();
      /** The scene in front at each place, going down. */
      const scene = new Map<number, string>();
      for (const { y, stop } of places) {
        // The end of an autopilot is reached the visitor's way, by playing it: one key from its
        // point. Coming back up, a jump is the visitor's way (one gesture rewinds it).
        const played = auto.find((a) => a.to === stop);
        if (played) {
          await page.keyboard.press('ArrowDown');
          await expect(page.locator('[data-stage]')).toHaveAttribute('data-stop', String(stop), {
            timeout: 60_000,
          });
          await expect(page.locator('[data-stage]')).not.toHaveAttribute('data-glide');
        } else await jump(page, y, stop);
        await framesPass(page, 3);
        down.set(y, await shoot());
        scene.set(y, (await page.locator('[data-stage]').getAttribute('data-active')) ?? '');
      }
      const off: string[] = [];
      /** The share of the screen compared at each place. */
      const compared: number[] = [];
      for (const { y, stop } of [...places].reverse()) {
        await jump(page, y, stop);
        await framesPass(page, 3);
        const up = await shoot();
        const before = down.get(y);
        if (!before) continue;
        const { off: d, seen } = await compare(page, before, up);
        const where = stop >= 0 ? `stop ${stop}` : `${y}px`;
        // A floor: under a tenth of the screen left once the moving canvases are masked, the
        // place is compared blind, and that is a failure, not a pass.
        if (seen < 0.1) {
          off.push(`${where} (${scene.get(y)}): only ${(seen * 100).toFixed(1)}% compared`);
          continue;
        }
        compared.push(seen);
        if (d < 0.01) continue;
        off.push(`${where}: ${(d * 100).toFixed(1)}% of the pixels compared`);
        await attach(info, `${where} down`, before);
        await attach(info, `${where} up`, up);
      }
      info.annotations.push({
        type: 'compared',
        description: `least share of the screen compared: ${Math.round(Math.min(...compared) * 100)}%`,
      });
      expect(off, 'places that look different coming back up').toEqual([]);
    },
  );
});
