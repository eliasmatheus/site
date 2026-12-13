/**
 * Start controller. The code loads when the camera gets near, but the painting, the traveller
 * and the WebGL setup wait until the scene owns the page's one WebGL context (onBuild) and the
 * page has settled: setting it up stalls the main thread for a moment, and a machine that
 * draws WebGL on the CPU without saying so (WebKit on Linux) would freeze the scroll and the
 * next scene while it does. The render loop runs only while the layer is visible, and the
 * whole screen is torn down when the context goes to another scene (onFree), its last frame
 * left as a still. The scene's progress to its second stop is his walk to the launch tower
 * (src/start/main.ts); the words stepping aside and the screen going dark follow his walk as
 * shown, in CSS (Start.astro). Until the painting draws, its plate stands in, the traveller
 * painted on it in the 3D one's first pose (scripts/start-silhouette.mjs), so he is there from
 * the first frame. A visitor who scrolls on before the 3D one comes (the first time, while it
 * loads) still sees him turn: he waits in that pose, in the light, with the words; once the
 * painting has faded in over the plate he turns and catches up with the scroll at the
 * autopilot's pace, and the words and the light go with him. Gone from the scene before that,
 * the visitor finds him where the scroll is when coming back. Without WebGL, or with one drawn
 * by the CPU, the painted plate stands still behind the words, which follow the scroll.
 */
import type { SceneController } from '../registry';
import type { StartScreen } from '../../start/main';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import { softwareGl } from '../software-gl';
import { HANDOFF_MS, catchUp } from '../../start/walk';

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
  const settle = createSettle();
  /** The scene's progress: his walk, for a screen built later too. */
  let progress = 0;
  /**
   * Where he is shown on his walk while he is behind the scroll, or -1 when he is with it.
   * The first time, until his first frame, he stands in the plate's pose (0); then he catches
   * up. With reduced motion he is always with the scroll.
   */
  let shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? -1 : 0;
  let raf = 0;
  let handoff = 0;
  /**
   * The walk as shown: his pose, and with it the words stepping aside and the dark (--walk
   * over the scroll's --p in Start.astro), so he never turns in the dark or after the words.
   */
  const apply = (): void => {
    const w = shown < 0 ? progress : shown;
    screen?.walk(w);
    // Once the words have stepped aside, their links go too (they fade out in CSS).
    el.toggleAttribute('data-walked', w > 0.25);
    if (shown < 0) el.style.removeProperty('--walk');
    else el.style.setProperty('--walk', shown.toFixed(4));
  };
  /** He is with the scroll from now on: no walk played later. */
  const release = (): void => {
    cancelAnimationFrame(raf);
    clearTimeout(handoff);
    raf = handoff = 0;
    shown = -1;
    apply();
  };
  const followScroll = (): void => {
    handoff = 0;
    let last = performance.now();
    const step = (now: number): void => {
      raf = 0;
      // The scroll went back behind him: he is with it again.
      if (shown < 0) return;
      shown = catchUp(shown, progress, now - last);
      last = now;
      if (shown >= progress) shown = -1;
      apply();
      if (shown >= 0 && screen) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  // Waiting for him from the start, the words and the light wait too.
  apply();
  const still = (): void => {
    stillForGood = true;
    el.setAttribute('data-still', '');
    release();
  };
  const mount = (): void => {
    if (screen || stillForGood || !live || !module || !slot) return;
    if (softwareGl()) {
      still();
      return;
    }
    void module.then(({ mountStart }) => {
      if (screen || !live) return;
      screen = mountStart(el, () => {
        slot.drawn();
        if (shown < 0) return;
        // Gone on before he came: he is simply where the scroll is. Here: he fades in over the
        // plate in its pose, then turns.
        if (!visible) release();
        else if (!raf && !handoff) handoff = window.setTimeout(followScroll, HANDOFF_MS);
      });
      if (!screen) {
        still();
        return;
      }
      built = true;
      apply();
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
      // Halfway through catching up, he goes to where the scroll is.
      if (raf || handoff) release();
      screen?.destroy((drew) => slot?.free(drew));
      screen = null;
    },
    onProgress(p) {
      progress = p;
      // Behind the scroll, he keeps his pace (and the words and the light keep his), unless
      // the scroll went back behind him.
      if (shown >= 0 && p >= shown) return;
      shown = -1;
      apply();
    },
    onShow() {
      visible = true;
      screen?.show();
    },
    onHide() {
      // The visitor left the scene before he caught up: no walk is played for no one later.
      if (visible && shown >= 0) release();
      visible = false;
      screen?.hide();
    },
  };
};

export default startScene;
