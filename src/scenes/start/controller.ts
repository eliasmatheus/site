/**
 * Start controller. The code loads when the camera gets near, but the painting, the traveller
 * and the WebGL setup wait until the scene owns the page's one WebGL context (onBuild) and the
 * page has settled: setting it up stalls the main thread for a moment, and a machine that
 * draws WebGL on the CPU without saying so (WebKit on Linux) would freeze the scroll and the
 * next scene while it does. The render loop runs only while the layer is visible, and the
 * whole screen is torn down when the context goes to another scene (onFree), its last frame
 * left as a still. The scene's progress to its second stop is his walk to the launch tower
 * (src/start/main.ts); the words stepping aside and the screen going dark follow the same
 * progress in CSS (Start.astro). Without WebGL, or with one drawn by the CPU, the painted plate
 * stands still behind the words.
 */
import type { SceneController } from '../registry';
import type { StartScreen } from '../../start/main';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import { softwareGl } from '../software-gl';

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
  const mount = (): void => {
    if (screen || stillForGood || !live || !module || !slot) return;
    if (softwareGl()) {
      stillForGood = true;
      el.setAttribute('data-still', '');
      return;
    }
    void module.then(({ mountStart }) => {
      if (screen || !live) return;
      screen = mountStart(el, () => slot.drawn());
      if (!screen) {
        stillForGood = true;
        el.setAttribute('data-still', '');
        return;
      }
      built = true;
      screen.walk(progress);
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
      screen?.destroy((drew) => slot?.free(drew));
      screen = null;
    },
    onProgress(p) {
      progress = p;
      screen?.walk(p);
      // Once the words have stepped aside, their links go too (they fade out in CSS).
      el.toggleAttribute('data-walked', p > 0.25);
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
