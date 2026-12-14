import { expect, test, type Page } from '@playwright/test';
import { MODE_CONFIG } from '../../src/engine/engine';
import type { StageMode } from '../../src/engine/layers';
import { createTimeline, scrollFor } from '../../src/engine/timeline';
import { SCENES } from '../../src/scenes/registry';
import { LAYER_NAMES } from '../../src/scenes/horizon/layers';
import { FALL_STOPS } from '../../src/scenes/the-fall/beats';
import {
  ARRIVE_END,
  atQ,
  DEPARTURE_END,
  GLOW_Q,
  HORIZON_STOPS,
  LAST_LINE,
  MOUTH_AT,
  ORBIT_Q,
  TUNNEL_END,
} from '../../src/scenes/horizon/beats';
import { on, skipOffProject } from './projects';
import { fixedQuality, framesPass, frozenClock, pixelsOff, stays } from './stage';

/** What was set off by the last move (a fade of the copy) has ended, or 3 s have passed. */
const settled = (page: Page) =>
  page.evaluate(() =>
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

const index = SCENES.findIndex((s) => s.id === 'horizon');
const horizon = SCENES[index];
if (!horizon) throw new Error('The journey should go through Horizon.');
const scene = (page: Page) => page.locator('[data-scene="horizon"]');

/**
 * The deep link into the Horizon, once the engine has drawn its first frame (data-ready) and
 * the stage stands in the Horizon. On a runner drawing WebGL on its CPU that can take seconds.
 */
const open = async (page: Page) => {
  await page.goto('/journey#horizon');
  const stage = page.locator('[data-stage]');
  await expect(stage).toHaveAttribute('data-ready', '', { timeout: 30_000 });
  await expect(stage).toHaveAttribute('data-active', 'horizon', { timeout: 30_000 });
};

/** Scroll to a point of the Horizon (0 to 1). It comes right after the first frame. */
const at = async (page: Page, p: number, j = index) => {
  const mode = ((await page.locator('[data-stage]').getAttribute('data-mode')) ??
    'fly') as StageMode;
  const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
  const y = Math.round(scrollFor(tl, j, p));
  // The #horizon anchor sends the page to the scene's first stop (engine.ts goToHash). A scroll
  // made before that is overwritten by it, so wait for the engine's first frame (data-ready)
  // and for the page to be there.
  await expect(page.locator('[data-stage]')).toHaveAttribute('data-ready', '', { timeout: 30_000 });
  const first = Math.round(scrollFor(tl, index, horizon.stops[0] ?? 0));
  await expect
    .poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 30_000 })
    .toBeGreaterThanOrEqual(first);
  await expect
    .poll(() =>
      page.evaluate((top) => {
        window.scrollTo(0, top);
        // WebKit on CI can skip the scroll event for a programmatic jump; nudge the engine.
        window.dispatchEvent(new Event('scroll'));
        return Math.round(window.scrollY);
      }, y),
    )
    .toBe(y);
};

test.describe('horizon', () => {
  // The Horizon's shader is drawn on the CPU in CI: a busy page can hold a locator for seconds.
  test.describe.configure({ timeout: 60_000 });
  test('starts at the ringed planet, then meets Elias at the black hole', async ({ page }) => {
    await open(page);
    await expect(
      scene(page).getByRole('heading', { name: 'The long version starts far from here.' }),
    ).toBeVisible();
    await at(page, atQ(0.35));
    await expect(scene(page).getByRole('heading', { level: 1, name: 'Meet Elias.' })).toBeVisible();
    // One line at a time: the wormhole line is switched off (it fades out, then hides; the
    // fade can stall in a background tab on CI, so check the switch, not the animation end).
    await expect(scene(page).locator('[data-beat="0"]')).not.toHaveAttribute('data-on');
    await expect(scene(page).locator('[data-beat="1"]')).toHaveAttribute('data-on', '');
  });

  test('the fall brings up the instruments and every alert', async ({ page }) => {
    await open(page);
    await expect(scene(page).locator('[data-hud]')).toBeHidden();
    await at(page, 0.95);
    const hud = scene(page).locator('[data-hud]');
    await expect(hud).toBeVisible();
    await expect(hud.getByText('Signal lost')).toBeVisible();
    await expect(hud.locator('[data-hull]')).not.toHaveText('100%');
    await at(page, 0.97);
    await expect(
      scene(page).getByRole('heading', { name: 'Past this line, there is only forward.' }),
    ).toBeVisible();
  });

  test('the last line sits high, in the shadow, clear of the instruments', async ({ page }) => {
    await open(page);
    await at(page, LAST_LINE);
    const line = scene(page).locator('[data-beat="3"]');
    const hud = scene(page).locator('[data-hud]');
    await expect(line).toHaveAttribute('data-on', '');
    await expect(hud).toBeVisible();
    // The bright gas fills the lower half: the whole line stays above the middle (the review
    // of 13 Dec found it split over the shadow and the gas, centered).
    const viewport = page.viewportSize();
    const box = await line.boundingBox();
    const panel = await hud.boundingBox();
    if (!viewport || !box || !panel) throw new Error('The line and the instruments should show.');
    expect(box.y + box.height).toBeLessThan(viewport.height * 0.5);
    const beside = box.x + box.width <= panel.x;
    const below = box.y >= panel.y + panel.height;
    expect(beside || below).toBe(true);
    // On a phone the alerts fold into the latest, so the line fits under the instruments.
    await expect(hud.getByText('Signal lost')).toBeVisible();
  });

  test('the text paints before the shader, over a still ringed planet, not the black hole', async ({
    page,
  }) => {
    await open(page);
    // The film starts in the dark: the first stop is the line alone, the planet still dark too.
    await expect(
      scene(page).getByRole('heading', { name: 'The long version starts far from here.' }),
    ).toBeVisible();
    await expect(scene(page).locator('.still.planet')).toHaveCSS('opacity', '0');
    // The black hole is a surprise for later: the planet comes up with the dawn.
    await at(page, 0.04);
    await expect(scene(page).locator('.still.planet')).toHaveCSS('opacity', '1');
    await expect(scene(page).locator('.still.hole')).toHaveCSS('opacity', '0');
  });

  test('without WebGL a still sits behind the text: the star, the black hole, the disk', async ({
    page,
  }) => {
    // A browser that cannot draw WebGL.
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string) {
        if (id.startsWith('webgl') || id === 'experimental-webgl') return null;
        // eslint-disable-next-line prefer-rest-params
        return get.apply(this, arguments as unknown as Parameters<typeof get>);
      } as typeof get;
    });
    await open(page);
    const still = (name: string) => scene(page).locator(`.still.${name}`);
    await at(page, DEPARTURE_END);
    // The shader tries (and fails) once the visitor shows up. Moving the camera past the
    // scene's first frame counts, even when the scene's code loaded after the scroll event.
    await expect(scene(page).locator('[data-no-webgl]')).toBeVisible();
    await expect(still('star')).toHaveCSS('opacity', '1');
    // The star is a surprise: no black hole yet, not even while it glows.
    await expect(still('hole')).toHaveCSS('opacity', '0');
    await at(page, atQ(GLOW_Q));
    await expect(still('star')).toHaveCSS('opacity', '1');
    await at(page, atQ(ARRIVE_END));
    await expect(still('hole')).toHaveCSS('opacity', '1');
    await expect(scene(page).getByRole('heading', { level: 1, name: 'Meet Elias.' })).toBeVisible();
    await at(page, atQ(ORBIT_Q));
    await expect(still('disk')).toHaveCSS('opacity', '1');
    await expect(still('hole')).toHaveCSS('opacity', '0');
    await expect(
      scene(page).getByRole('heading', { name: 'Every story has a point of no return.' }),
    ).toBeVisible();
  });

  test('if the black hole program will not link, its stills stand in', async ({ page }) => {
    // A driver that links the departure but not the black hole's program.
    await page.addInitScript(() => {
      const proto = WebGLRenderingContext.prototype;
      const param = proto.getProgramParameter;
      proto.getProgramParameter = function (this: WebGLRenderingContext, program, name) {
        const hole = (this.getAttachedShaders(program) ?? []).some((sh) =>
          (this.getShaderSource(sh) ?? '').includes('vec3 hole('),
        );
        if (hole && name === this.LINK_STATUS) return false;
        return param.call(this, program, name);
      };
    });
    await open(page);
    const ready = scene(page);
    await at(page, DEPARTURE_END);
    await expect(ready).toHaveAttribute('data-ready', '', { timeout: 30_000 });
    await at(page, atQ(ARRIVE_END));
    await expect(ready).not.toHaveAttribute('data-ready');
    await expect(scene(page).locator('.still.hole')).toHaveCSS('opacity', '1');
    // Back at the star the departure's program draws again.
    await at(page, DEPARTURE_END);
    await expect(ready).toHaveAttribute('data-ready', '');
  });

  test("the tunnel's painted layers load only on the journey, once the shader is up", async ({
    page,
  }) => {
    const layers: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/textures/wormhole/')) layers.push(new URL(r.url()).pathname);
    });
    // Nothing before the shader is built (right after the load, before it can be).
    await page.goto('/journey#horizon');
    expect(layers).toEqual([]);
    await at(page, MOUTH_AT);
    await expect(scene(page)).toHaveAttribute('data-ready', '', { timeout: 30_000 });
    await expect.poll(() => layers.length).toBe(LAYER_NAMES.length);
  });

  /**
   * Watches the painted layers in the page: the last uLayers the shader was given (1 draws
   * them) and how many textures went up to the GPU (texImage2D from an image).
   */
  const watchLayers = (page: Page) =>
    page.addInitScript(() => {
      const w = window as unknown as { uLayers?: number; uploads: number };
      w.uploads = 0;
      const proto = WebGLRenderingContext.prototype;
      const names = new WeakMap<WebGLUniformLocation, string>();
      const locate = proto.getUniformLocation;
      proto.getUniformLocation = function (this: WebGLRenderingContext, program, name) {
        const loc = locate.call(this, program, name);
        if (loc) names.set(loc, name);
        return loc;
      };
      const set = proto.uniform1f;
      proto.uniform1f = function (this: WebGLRenderingContext, loc, value) {
        if (loc && names.get(loc) === 'uLayers') w.uLayers = value;
        return set.call(this, loc, value);
      };
      const image = proto.texImage2D as (...args: unknown[]) => void;
      proto.texImage2D = function (this: WebGLRenderingContext, ...args: unknown[]) {
        // (target, level, internalformat, format, type, source): an image the size of a
        // painted layer (2048x1024 or 512x512), not another scene's texture.
        const src = args[5] as { width?: number; height?: number } | undefined;
        const size = `${src?.width}x${src?.height}`;
        if (args.length === 6 && (size === '2048x1024' || size === '512x512')) w.uploads++;
        return image.apply(this, args);
      } as typeof proto.texImage2D;
    });
  const layersUniform = (page: Page) =>
    page.evaluate(() => (window as unknown as { uLayers?: number }).uLayers);
  const uploads = (page: Page) =>
    page.evaluate(() => (window as unknown as { uploads: number }).uploads);
  /**
   * Rest at the mouth until `count` layers are on the GPU (they go up only at rest, out of the
   * tunnel, one a frame), then into the tunnel. Waiting on the uploads, not on a clock, holds
   * on a slow machine too.
   */
  const intoTheTunnel = async (page: Page, count: number) => {
    await open(page);
    await at(page, MOUTH_AT);
    await expect(scene(page)).toHaveAttribute('data-ready', '', { timeout: 30_000 });
    await expect.poll(() => uploads(page), { timeout: 60_000 }).toBe(count);
    await at(page, (MOUTH_AT + TUNNEL_END) / 2);
  };

  test('the tunnel draws with the painted layers once they are up', async ({ page }) => {
    await watchLayers(page);
    await intoTheTunnel(page, LAYER_NAMES.length);
    await expect.poll(() => layersUniform(page), { timeout: 30_000 }).toBe(1);
  });

  test('if a layer fails to load, the procedural tunnel stays', async ({ page }) => {
    await watchLayers(page);
    const failed: string[] = [];
    page.on('requestfailed', (r) => failed.push(new URL(r.url()).pathname));
    await page.route('**/textures/wormhole/wall-color.webp', (r) => r.abort());
    // The other layers do go up: only the failed one is missing.
    await intoTheTunnel(page, LAYER_NAMES.length - 1);
    expect(failed).toContain('/textures/wormhole/wall-color.webp');
    await expect.poll(() => layersUniform(page), { timeout: 30_000 }).toBe(0);
    // In the tunnel, and still none: the shader keeps drawing the procedural one.
    await page.waitForTimeout(1500);
    expect(await layersUniform(page)).toBe(0);
    expect(await uploads(page)).toBe(LAYER_NAMES.length - 1);
  });

  test('the header keeps its dark base under the rings and through the flash', async ({ page }) => {
    const html = page.locator('html');
    await open(page);
    await expect(html).not.toHaveAttribute('data-bright-view');
    // The view from under the planet, the rings' sand behind the quests and Work.
    await at(page, HORIZON_STOPS[4] ?? 0);
    await expect(html).toHaveAttribute('data-bright-view', '');
    await at(page, HORIZON_STOPS[5] ?? 0);
    await expect(html).not.toHaveAttribute('data-bright-view');
    // From the last line, through the white and down the lattice, the letters never swap.
    await at(page, LAST_LINE);
    await expect(html).toHaveAttribute('data-bright-view', '');
    await at(page, FALL_STOPS[0] ?? 0, index + 1);
    await expect(html).toHaveAttribute('data-bright-view', '');
    // The old computer's dark screen: both looks are the same, the blend comes back.
    await at(page, FALL_STOPS[6] ?? 1, index + 1);
    await expect(html).not.toHaveAttribute('data-bright-view');
    await at(page, LAST_LINE);
    await expect(html).toHaveAttribute('data-bright-view', '');
  });

  test('with reduced motion the tunnel stands still', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    // Quality held, so what changes is the picture, not its resolution.
    await fixedQuality(page);
    await open(page);
    await at(page, TUNNEL_END);
    // The tunnel on screen and drawn, the copy's fade over.
    await stays(page);
    await expect(scene(page)).toHaveAttribute('data-ready', '');
    await framesPass(page, 10);
    await settled(page);
    const a = await page.screenshot({ animations: 'allow' });
    await page.waitForTimeout(500);
    await framesPass(page, 10);
    const b = await page.screenshot({ animations: 'allow' });
    // Running, about a third of the screen changed in half a second.
    expect(await pixelsOff(page, a, b), 'pixels that changed in half a second').toBeLessThan(0.001);
    await ctx.close();
  });

  // The disk keeps a slowed clock with reduced motion (almost still, a choice): held by the
  // test hook, each of its stops is one picture. The tunnel's stops are the test above. A small
  // window, as WebGL is drawn on the CPU here.
  test(
    'with reduced motion and the clocks held, every stop at the black hole is one picture',
    on('chromium-desktop', 'webkit-mobile'),
    async ({ browser, isMobile }) => {
      skipOffProject();
      test.setTimeout(120_000);
      const ctx = await browser.newContext({
        reducedMotion: 'reduce',
        deviceScaleFactor: 1,
        ...(isMobile
          ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
          : { viewport: { width: 900, height: 560 } }),
      });
      const page = await ctx.newPage();
      await fixedQuality(page);
      await frozenClock(page);
      await open(page);
      for (const stop of HORIZON_STOPS.filter((q) => q >= DEPARTURE_END)) {
        await at(page, stop);
        await stays(page);
        await settled(page);
        const a = await page.screenshot({ animations: 'allow' });
        await page.waitForTimeout(500);
        await framesPass(page, 10);
        const b = await page.screenshot({ animations: 'allow' });
        expect
          .soft(await pixelsOff(page, a, b), `stop ${stop}: pixels that changed in half a second`)
          .toBeLessThan(0.001);
      }
      await ctx.close();
    },
  );

  test('reduced motion never shakes the view', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await open(page);
    await at(page, MOUTH_AT + 0.03);
    await at(page, 0.9);
    await page.waitForTimeout(300);
    const transform = await scene(page)
      .locator('[data-shake]')
      .evaluate((el) => (el as HTMLElement).style.transform);
    expect(transform).toBe('');
    await ctx.close();
  });
});
