import { expect, test, type Page } from '@playwright/test';
import { SCENES } from '../../src/scenes/registry';
import { on, skipOffProject } from './projects';
import { fixedQuality, framesPass, softwareGpu, stopsFor } from './stage';

// Every stop of the journey, from the landing down to the end and back up to the landing, on a
// machine without a GPU. The page is moved there directly (no gesture: tests/e2e/pacing.spec.ts
// walks the gestures), and at each place two things must hold:
//
// - One way on at a time: at most one invitation to go on ("Begin the journey" on the door,
//   "Start the journey" on the first frame) shows and takes a click, at every stop and while the
//   door comes back on the way up (the two once showed together there). On the way down, while
//   the journey fades in over the door, both may: they move on alike (src/components/Stage.astro).
// - A picture at every stop of a WebGL scene: without a GPU the scenes keep a still picture
//   (src/scenes/software-gl.ts). It must be there, decoded and covering the screen, with no word
//   about what the machine cannot draw over it.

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

/** Moves the page to y at once, as a link or the scroll bar would, and lets the engine draw. */
const jump = async (page: Page, y: number, stop: number) => {
  await expect
    .poll(() =>
      page.evaluate((top) => {
        window.scrollTo(0, top);
        window.dispatchEvent(new Event('scroll'));
        return Math.round(window.scrollY);
      }, y),
    )
    .toBe(y);
  if (stop >= 0) {
    await expect(page.locator('[data-stage]'), `at rest on stop ${stop}`).toHaveAttribute(
      'data-stop',
      String(stop),
      { timeout: 30_000 },
    );
  }
  await framesPass(page, 3);
};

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
