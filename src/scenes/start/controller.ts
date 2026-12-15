/**
 * Start controller. The code loads when the camera gets near, but the painting, the traveller
 * and the WebGL setup wait until the scene owns the page's one WebGL context (onBuild) and the
 * page has settled: setting it up stalls the main thread for a moment, and a machine that
 * draws WebGL on the CPU without saying so (WebKit on Linux) would freeze the scroll and the
 * next scene while it does. The render loop runs only while the layer is visible, and the
 * whole screen is torn down when the context goes to another scene (onFree), its last frame
 * left as a still. The scene's progress is the character select (he turns to his left and walks
 * out of the frame), the cut to the launch base and the lift-off (src/start/stops.ts,
 * src/start/walk.ts, src/start/launch.ts); the words stepping aside follow his walk as shown,
 * in CSS (Start.astro). Until the painting draws, its plate stands in, the traveller painted on
 * it in the 3D one's first pose (scripts/start-silhouette.mjs), so he is there from the first
 * frame. A visitor who scrolls on before the 3D one comes (the first time, while it loads) still
 * sees him go: he waits in that pose, in the light, with the words; once the painting has faded
 * in over the plate he walks out at the autopilot's pace, and the words go with him. Past the
 * base nothing is played late. Gone from the scene before that, the visitor finds the picture
 * where the scroll is when coming back. Without WebGL, or with one drawn by the CPU, and with
 * reduced motion past the first frame, a still
 * stands for each stop (Start.astro), the next one dissolving in with the scroll. In the
 * flight out the ember (the flame, far off) crosses over both pictures to the ring ship.
 */
import type { SceneController } from '../registry';
import type { StartScreen } from '../../start/main';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import { softwareGl } from '../software-gl';
import { HANDOFF_MS, catchUp } from '../../start/walk';
import { emberAt, holdFor, launchFrame, shotFor, stillNozzle } from '../../start/launch';
import { BASE, LIFT, START_STOPS } from '../../start/stops';
import { driveAt } from '../earth/frame';

/** How long the scene waits, owning the context, before it builds the painting (ms). */
const SETTLE = 1200;
/** How long he stands at a stop, A to D, before the way on shows (ms). */
const NEXT_AFTER = 600;

/**
 * What the scene adds once its code is here, not in the landing's HTML and CSS (the landing
 * carries nothing more for it, docs/arquitetura.md, performance):
 * - The plate (Start.astro) gets the painting's foreground, still, over the traveller: the tree,
 *   the grass and the rocks, where the painting draws them, so nothing pops in when it takes
 *   over (on a phone under the night that its top dissolves into). It is asked for only once
 *   the journey is on screen, and fades in when decoded: nothing more near the landing's door.
 * - The way on, once he stops at A to D (data-next, after 600 ms at rest there): a thin arrow and
 *   a word at the bottom centre, above the safe area, shown in 200 ms. The next gesture takes it
 *   away; coming back to a stop, it comes back. No button: the scroll is the way.
 */
const LATE_CSS = `
.start-fg {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 0.3s ease;
}
.screen[data-fg] .start-fg {
  opacity: 1;
  background: url('/models/start/painting/fg.webp') center / calc(max(100cqw, 100cqh * 1672 / 941) * 1.03) auto no-repeat;
}
@media (max-aspect-ratio: 4/5) {
  .screen[data-fg] .start-fg {
    background: url('/models/start/painting/fg.webp') calc(-2cqw - 330 * 60cqh / 941) 100% / auto 60cqh no-repeat;
    mask-image: linear-gradient(transparent 40cqh, black 55cqh);
  }
}
.start-next {
  position: absolute;
  left: 50%;
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + 22px);
  margin: 0;
  display: grid;
  justify-items: center;
  gap: 0.45rem;
  transform: translateX(-50%);
  font-family: 'Cinzel Variable', Georgia, serif;
  font-size: 0.74rem;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  white-space: nowrap;
  color: rgb(244 236 222 / 0.9);
  text-shadow: 0 1px 12px rgb(0 0 0 / 0.85);
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.2s ease, visibility 0s linear 0.2s;
  pointer-events: none;
}
.screen[data-next] > .start-next {
  opacity: 1;
  visibility: visible;
  transition: opacity 0.2s ease;
}
.start-next .arrow {
  position: relative;
  width: 1px;
  height: 22px;
  background: linear-gradient(rgb(240 210 150 / 0), rgb(240 210 150));
}
.start-next .arrow::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 7px;
  height: 7px;
  border-right: 1px solid rgb(240 210 150);
  border-bottom: 1px solid rgb(240 210 150);
  transform: translate(-50%, 0) rotate(45deg);
}
.start-next .touch { display: none; }
@media (hover: none) and (pointer: coarse) {
  .start-next .wheel { display: none; }
  .start-next .touch { display: inline; }
}
`;

const FG = '/models/start/painting/fg.webp';

/** The scene's late style, the plate's foreground and its way on, added once. */
function addLate(el: HTMLElement): void {
  if (!document.getElementById('start-late')) {
    const style = document.createElement('style');
    style.id = 'start-late';
    style.textContent = LATE_CSS;
    document.head.append(style);
  }
  if (el.querySelector('.start-next')) return;
  // Inside the plate: it goes with it (its opacity) and under the painting's canvas.
  const fg = document.createElement('div');
  fg.className = 'start-fg';
  el.querySelector('.plate')?.append(fg);
  const next = document.createElement('p');
  next.className = 'start-next';
  next.setAttribute('aria-hidden', 'true');
  for (const [cls, text] of [
    ['arrow', ''],
    ['wheel', 'Scroll to continue'],
    ['touch', 'Swipe up to continue'],
  ] as const) {
    const span = document.createElement('span');
    span.className = cls;
    span.textContent = text;
    next.append(span);
  }
  el.append(next);
}

const startScene: SceneController = ({ el }) => {
  addLate(el);
  /** The plate's foreground, asked for once the journey is on screen (or the scene is shown). */
  let fgAsked = false;
  const askFg = (): void => {
    if (fgAsked) return;
    fgAsked = true;
    const img = new Image();
    img.onload = () => el.setAttribute('data-fg', '');
    img.src = FG;
  };
  const onStage = (e: Event): void => {
    if ((e as CustomEvent<boolean>).detail) askFg();
  };
  addEventListener('journey:stage', onStage);
  // The journey on its own page is on screen from the start; below the landing, it waits.
  if (location.pathname.startsWith('/journey')) askFg();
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
      ? launchFrame(LIFT, out, { w, h, base: [0, 0], below: 0 }, driveAt).ember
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
   * The way on (LATE_CSS, .start-next): after he has stood still at A, B, C or D for a moment, as
   * shown, a word at the bottom says the next gesture goes on. Any gesture takes it away.
   */
  let nextTimer = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const atStop = (): boolean => {
    // When the stills own the picture (no WebGL, a layer that never came, reduced motion, or
    // the painting more than a step behind), the visible still is the scroll's stop. Only the
    // live painting has to arrive first: not held at the last stop while a step's layers load,
    // nor playing on towards it (main.ts, arrived; it calls back when it gets there).
    const stills = stillForGood || reduced || !el.hasAttribute('data-caught');
    const p = stills ? progress : shown < 0 ? progress : shown;
    const drawn = stills || !screen || screen.arrived();
    return drawn && out <= 0 && START_STOPS.some((s) => s > 0 && Math.abs(p - s) < 1e-4);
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
  /**
   * A gesture hides it. One that leaves the scene where it was (a tap or a click on the picture,
   * Shift, a key that does not scroll) brings it back: if the stop has not changed a moment later,
   * the way on shows again. A gesture that moves on changes the progress first (apply).
   */
  let rearm = 0;
  const onGesture = (): void => {
    if (el.hasAttribute('data-next') || nextTimer) hideNext();
    clearTimeout(rearm);
    rearm = window.setTimeout(waitNext, 400);
  };
  /**
   * The walk as shown: his pose, and with it the words stepping aside and the dark (--walk
   * over the scroll's --p in Start.astro), so he never turns in the dark or after the words.
   */
  const apply = (): void => {
    const p = shown < 0 ? progress : shown;
    screen?.at(p, shown < 0 ? out : 0);
    const walk = Math.min(1, p / BASE);
    // Once the words have stepped aside, their links go too (they fade out in CSS).
    el.toggleAttribute('data-walked', walk > 0.25);
    // Past the first gesture the launch's pictures may load (the stills too, in CSS).
    if (progress > 0) el.setAttribute('data-launch', '');
    // Before the painting draws (built later, or again on the way back), it has caught up only
    // where the plate stands for it: the first frame and his walk. Past the lip the stills do.
    if (!screen && !stillForGood) {
      const sh = shotFor((el.clientWidth || innerWidth) / (el.clientHeight || innerHeight));
      el.toggleAttribute('data-caught', p <= holdFor(sh));
    }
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
    module.then(({ mountStart }) => {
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
        // The picture caught up with a stop after waiting for its layers: the way on may show.
        () => waitNext(),
      );
      if (!screen) {
        still();
        return;
      }
      built = true;
      apply();
      if (!visible) screen.hide();
    }, retryMain);
  };
  /**
   * Its code did not come (a dropped request): asked again a few times, then the stills. Before,
   * one failed request left the plate up for good.
   */
  let mainTries = 0;
  function retryMain(): void {
    module = null;
    if (++mainTries > 3) {
      still();
      return;
    }
    setTimeout(() => {
      module ??= import('../../start/main');
      mount();
    }, 700 * mainTries);
  }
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
      if (p > 0) askFg();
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
      clearTimeout(rearm);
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
