/**
 * Start controller. The code loads when the camera gets near, but the painting, the traveller
 * and the WebGL setup wait until the scene owns the page's one WebGL context (onBuild) and the
 * page has settled: setting it up stalls the main thread for a moment, and a machine that
 * draws WebGL on the CPU without saying so (WebKit on Linux) would freeze the scroll and the
 * next scene while it does. The render loop runs only while the layer is visible, and the
 * whole screen is torn down when the context goes to another scene (onFree), its last frame
 * left as a still. The scene's progress to its second stop is his walk to the launch tower
 * (src/start/main.ts); the words stepping aside and the screen going dark follow the same
 * progress in CSS (Start.astro). Until the painting draws, its plate stands in, the traveller
 * painted on it in the 3D one's first pose (scripts/start-silhouette.mjs), so he is there from
 * the first frame. A visitor who scrolls on before the 3D one comes (the first time, while it
 * loads) still sees him turn: he starts from that pose and catches up with the scroll at the
 * autopilot's pace. Without WebGL, or with one drawn by the CPU, the painted plate stands still
 * behind the words.
 */
import type { SceneController } from '../registry';
import type { StartScreen } from '../../start/main';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import { softwareGl } from '../software-gl';
import { catchUp } from '../../start/walk';

/** How long the scene waits, owning the context, before it builds the painting (ms). */
const SETTLE = 1200;

const startScene: SceneController = ({ el }) => {
  const canvas = el.querySelector<HTMLCanvasElement>('[data-painted]');
  const slot = canvas ? createGlSlot(canvas) : null;
  let screen: StartScreen | null = null;
  let module: Promise<typeof import('../../start/main')> | null = null;
  /** No WebGL, or a CPU one: the plate stays still for good. */
  let stillForGood = false;
  let live = false;
  let visible = false;
  let timer = 0;
  /** Built once already: coming back, the still covers the rebuild until the flight settles. */
  let built = false;
  /** He has been drawn once: from then on he is where the scroll is. */
  let seen = false;
  const settle = createSettle();
  /** The scene's progress: his walk, for a screen built later too. */
  let progress = 0;
  /** Where he is on his walk while he catches up with `progress`, or -1 when he is with it. */
  let shown = -1;
  let raf = 0;
  const followScroll = (): void => {
    let last = performance.now();
    const step = (now: number): void => {
      raf = 0;
      // The scroll went back behind him: he is with it again.
      if (shown < 0) return;
      shown = catchUp(shown, progress, now - last);
      last = now;
      if (shown >= progress) shown = -1;
      screen?.walk(shown < 0 ? progress : shown);
      if (shown >= 0 && screen) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  const mount = (): void => {
    if (screen || stillForGood || !live || !module || !slot) return;
    if (softwareGl()) {
      stillForGood = true;
      el.setAttribute('data-still', '');
      return;
    }
    void module.then(({ mountStart }) => {
      if (screen || !live) return;
      // The first time, the scroll may move on while he loads: he waits in the plate's pose and,
      // from his first frame, catches up with it (at once, with reduced motion).
      const first = !seen && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      shown = first ? 0 : -1;
      screen = mountStart(el, () => {
        seen = true;
        slot.drawn();
        if (shown >= 0) followScroll();
      });
      if (!screen) {
        shown = -1;
        stillForGood = true;
        el.setAttribute('data-still', '');
        return;
      }
      built = true;
      screen.walk(shown >= 0 ? 0 : progress);
      if (!visible) screen.hide();
    });
  };
  const schedule = (): void => {
    clearTimeout(timer);
    if (built) settle.wait(mount);
    else timer = window.setTimeout(mount, SETTLE);
  };
  return {
    onNear() {
      module ??= import('../../start/main');
    },
    onBuild() {
      live = true;
      schedule();
    },
    onRest() {
      settle.rest();
    },
    onFree() {
      live = false;
      clearTimeout(timer);
      settle.cancel();
      cancelAnimationFrame(raf);
      raf = 0;
      shown = -1;
      screen?.destroy((drew) => slot?.free(drew));
      screen = null;
    },
    onProgress(p) {
      progress = p;
      // Once the words have stepped aside, their links go too (they fade out in CSS).
      el.toggleAttribute('data-walked', p > 0.25);
      // Catching up (or waiting for his first frame), he keeps his pace, unless the scroll went
      // back behind him.
      if (shown >= 0 && p >= shown) return;
      shown = -1;
      screen?.walk(p);
    },
    onShow() {
      visible = true;
      screen?.show();
    },
    onHide() {
      visible = false;
      screen?.hide();
    },
  };
};

export default startScene;
