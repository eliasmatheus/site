/**
 * Start controller. The code loads when the camera gets near, but the painting, the traveller
 * and the WebGL setup wait until the scene owns the page's one WebGL context (onBuild) and the
 * page has settled: setting it up stalls the main thread for a moment, and a machine that
 * draws WebGL on the CPU without saying so (WebKit on Linux) would freeze the scroll and the
 * next scene while it does. The render loop runs only while the layer is visible, and the
 * whole screen is torn down when the context goes to another scene (onFree), its last frame
 * left as a still. The scene's progress is his walk to the lip, the path, boarding and the
 * lift-off (src/start/stops.ts, src/start/launch.ts); the words stepping aside follow his walk
 * as shown, in CSS (Start.astro). Until the painting draws, its plate stands in, the traveller
 * painted on it in the 3D one's first pose (scripts/start-silhouette.mjs), so he is there from
 * the first frame. A visitor who scrolls on before the 3D one comes (the first time, while it
 * loads) still sees him turn: he waits in that pose, in the light, with the words; once the
 * painting has faded in over the plate he turns and catches up with the scroll at the
 * autopilot's pace, and the words go with him. Past the lip nothing is played late. Gone from
 * the scene before that, the visitor finds him where the scroll is when coming back. Without
 * WebGL, or with one drawn by the CPU, and with reduced motion past the first frame, a still
 * stands for each stop (Start.astro), the next one dissolving in with the scroll. In the
 * flight out the ember (the flame, far off) crosses over both pictures to the ring ship.
 */
import type { SceneController } from '../registry';
import type { StartScreen } from '../../start/main';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import { softwareGl } from '../software-gl';
import { HANDOFF_MS, catchUp } from '../../start/walk';
import { emberAt, launchFrame, stillNozzle } from '../../start/launch';
import { EDGE, LIFT, START_STOPS } from '../../start/stops';
import { driveAt } from '../earth/frame';

/** How long the scene waits, owning the context, before it builds the painting (ms). */
const SETTLE = 1200;
/** How long he stands at a stop, A to D, before the way on shows (ms). */
const NEXT_AFTER = 600;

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
  /** The scene's progress, for a screen built later too, and how far into the flight out. */
  let progress = 0;
  let out = 0;
  /**
   * The ember: the flame seen from far in the flight out, one point over both pictures (the
   * stage's, Stage.astro), from the rocket's engine to the ring ship's drive on the Earth's first
   * picture. The Start places it, with or without its painting.
   */
  const ember = el.closest('[data-stage]')?.querySelector<HTMLElement>('[data-stage-ember]');
  const placeEmber = (): void => {
    if (!ember) return;
    if (progress < LIFT || out <= 0 || out >= 0.5) {
      ember.style.setProperty('--ea', '0');
      return;
    }
    const w = el.clientWidth || innerWidth;
    const h = el.clientHeight || innerHeight;
    // The stills show (no painting, or one not yet caught up): their nozzle is where still D's
    // crop puts it, not where the live picture would. The painting: its own.
    const f = el.hasAttribute('data-caught')
      ? launchFrame(
          LIFT,
          out,
          { w, h, hero: { feet: [0, 0], h: 1 }, base: [0, 0], below: 0 },
          driveAt,
        ).ember
      : emberAt(out, stillNozzle(w, h), driveAt(w, h));
    ember.style.setProperty('--ex', `${f.x.toFixed(1)}px`);
    ember.style.setProperty('--ey', `${f.y.toFixed(1)}px`);
    ember.style.setProperty('--ea', f.a.toFixed(3));
  };
  /**
   * Where he is shown on his walk while he is behind the scroll, or -1 when he is with it.
   * The first time, until his first frame, he stands in the plate's pose (0); then he catches
   * up. With reduced motion he is always with the scroll.
   */
  let shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? -1 : 0;
  let raf = 0;
  let handoff = 0;
  /**
   * The way on (Start.astro, .next): after he has stood still at A, B, C or D for a moment, as
   * shown, a word at the bottom says the next gesture goes on. Any gesture takes it away.
   */
  let nextTimer = 0;
  const atStop = (): boolean => {
    const p = shown < 0 ? progress : shown;
    return out <= 0 && START_STOPS.some((s) => s > 0 && Math.abs(p - s) < 1e-4);
  };
  const hideNext = (): void => {
    clearTimeout(nextTimer);
    nextTimer = 0;
    el.removeAttribute('data-next');
  };
  const waitNext = (): void => {
    hideNext();
    if (!visible || !atStop()) return;
    nextTimer = window.setTimeout(() => {
      nextTimer = 0;
      if (visible && atStop()) el.setAttribute('data-next', '');
    }, NEXT_AFTER);
  };
  const GESTURES = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  const onGesture = (): void => {
    if (el.hasAttribute('data-next') || nextTimer) hideNext();
  };
  /**
   * The walk as shown: his pose, and with it the words stepping aside and the dark (--walk
   * over the scroll's --p in Start.astro), so he never turns in the dark or after the words.
   */
  const apply = (): void => {
    const p = shown < 0 ? progress : shown;
    screen?.at(p, shown < 0 ? out : 0);
    const walk = Math.min(1, p / EDGE);
    // Once the words have stepped aside, their links go too (they fade out in CSS).
    el.toggleAttribute('data-walked', walk > 0.25);
    // Past the first gesture the launch's pictures may load (the stills too, in CSS).
    if (progress > 0) el.setAttribute('data-launch', '');
    // Before the painting draws (built later, or again on the way back), it has caught up only
    // where the plate stands for it: the first frame and his walk. Past the lip the stills do.
    if (!screen && !stillForGood) el.toggleAttribute('data-caught', p <= EDGE);
    if (shown < 0) el.style.removeProperty('--walk');
    else el.style.setProperty('--walk', walk.toFixed(4));
    placeEmber();
    waitNext();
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
    el.removeAttribute('data-caught');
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
      screen = mountStart(
        el,
        driveAt,
        () => {
          slot.drawn();
          if (shown < 0) return;
          // Gone on before he came: he is simply where the scroll is. Here: he fades in over the
          // plate in its pose, then turns.
          if (!visible) release();
          else if (!raf && !handoff) handoff = window.setTimeout(followScroll, HANDOFF_MS);
        },
        // A machine too slow to draw it with the scroll (WebGL on the CPU without saying so):
        // the stills stand in, as without WebGL.
        still,
      );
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
    onProgress(p, offset) {
      progress = p;
      out = Math.max(0, offset);
      // Behind the scroll, he keeps his pace (and the words and the light keep his), unless
      // the scroll went back behind him.
      if (shown >= 0 && p >= shown) return;
      shown = -1;
      apply();
    },
    onShow() {
      visible = true;
      screen?.show();
      for (const g of GESTURES) addEventListener(g, onGesture, { passive: true });
      waitNext();
    },
    onHide() {
      for (const g of GESTURES) removeEventListener(g, onGesture);
      hideNext();
      // The visitor left the scene before he caught up: no walk is played for no one later.
      if (visible && shown >= 0) release();
      visible = false;
      screen?.hide();
      ember?.style.setProperty('--ea', '0');
    },
  };
};

export default startScene;
