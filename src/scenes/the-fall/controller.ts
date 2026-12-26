/**
 * The fall controller. Scroll (the scene's progress) drives the overlays and the descent, both
 * from the same value; a render loop draws the tesseract only while the layer is visible. three.js
 * loads on the first sign of a visitor (scroll, pointer, touch or key), so it never weighs on
 * the first paint. The world is built only while the scene owns the page's one WebGL context
 * (onBuild) and torn down when it gives it back (onFree), leaving its last frame as a still.
 * Coming down from the Horizon it is not built at all: the Horizon's renderer comes with the
 * context at the seam (src/scenes/passage/session.ts), already drawing the same picture.
 *
 * From the seam to G the camera is the passage's (src/scenes/passage/pose.ts): through the
 * mouth, the free fall, the turn, the brake and the sway. From G on, the old course.
 *
 * Without WebGL, or with a software one, nothing 3D is built: a still view stands in, F and G
 * from the passage's, then one per stop with its memory in sight, fetched only once the visitor
 * is in the scene, and the old computer still opens.
 */
import { brightView } from '../../components/header-view';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import type { SceneController } from '../registry';
import { softwareGl } from '../software-gl';
import { fallState, G_AT, stillView } from './beats';
import { createCue, cueElement, onStop } from '../passage/cue';
import { createStills, stillSrc } from './stills';
import type { Frame, World } from './world';
import { adopt, park, worldModule } from '../passage/session';
import { chaseExposure, exposureAt, fallS, flowAt } from '../passage/timing';
import { smooth, tesseractPose } from '../passage/pose';
import { S, SHIFT } from '../passage/stops';

const SIGNS = ['scroll', 'pointerdown', 'pointermove', 'wheel', 'touchstart', 'keydown'] as const;

const theFallScene: SceneController = ({ el, mode }) => {
  const q = <T extends Element>(sel: string): T | null => el.querySelector<T>(sel);
  const canvas = q<HTMLCanvasElement>('[data-gl]');
  const intro = q<HTMLElement>('[data-intro]');
  const glimpse = q<HTMLElement>('[data-glimpse]');
  const glimpseText = q<HTMLElement>('[data-glimpse-text]');
  const retro = q<HTMLElement>('[data-retro]');
  const noWebgl = q<HTMLElement>('[data-no-webgl]');
  const views = q<HTMLElement>('[data-views]');
  // The words made here come with the page, in its language (TheFall.astro): the cue, and the
  // moments seen through the gaps, newest first, then the first computer.
  const cue = createCue(cueElement(el, el.dataset['cue'] ?? ''));
  const moments = JSON.parse(el.dataset['moments'] ?? '[]') as string[];
  const still = mode === 'fade';
  const coarse = window.matchMedia('(pointer: coarse)').matches;

  const slot = canvas ? createGlSlot(canvas) : null;
  let world: World | null = null;
  let module: Promise<typeof import('./world')> | null = null;
  /** How far the flight in from the Horizon has come (-1 to 0): the seam. */
  let offset = 0;
  /** The passage's exposure as shown, eased by real time (src/scenes/passage/timing.ts). */
  let shownGain = 1;
  let lastS = -1;
  /** The engine gave this scene the page's one WebGL context. */
  let live = false;
  /** The last frame drawn by this renderer, drawn again into the still when it goes. */
  let last: Frame | null = null;
  /** Built once already: a rebuild waits for the flight to settle, under the still. */
  let built = false;
  const settle = createSettle();
  let visible = false;
  let raf = 0;
  let p = 0;
  /** The progress the last frame drew, and how fast it moves (progress per second). */
  let drawn = 0;
  let pace = 0;
  let lastTime = 0;
  let glimpseAt = -2;
  let screen = -1;
  let hole = -1;
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  /** No 3D here (a CPU WebGL, or none): the still views stand in. */
  let stills = false;
  /** The visitor is in the scene: its still views may load. */
  let arrived = false;
  /** The tall cut: the screen is narrower than 4:5 (a phone upright). */
  const tall = window.matchMedia('(max-aspect-ratio: 4/5)');
  // F and G are the passage's stills; past G, the old course's, G's own first.
  const pictures = views
    ? createStills(
        views,
        () => showView(),
        (key, shape) =>
          typeof key === 'string' ? `/images/passage/${key}-${shape}.webp` : stillSrc(key, shape),
      )
    : null;
  const showView = (): void => {
    if (!stills || !arrived) return;
    const shape = tall.matches ? 'tall' : 'wide';
    if (p < G_AT / 2) pictures?.show('f', shape);
    else if (stillView(p) === 0) pictures?.show('g', shape);
    else pictures?.show(stillView(p), shape);
  };
  const showStills = (): void => {
    stills = true;
    el.setAttribute('data-still', '');
    // The pictures stand in: no word about what this machine cannot draw over them.
    if (noWebgl) noWebgl.hidden = true;
    tall.addEventListener('change', showView);
    showView();
  };

  const onPointer = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    look.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    look.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  };

  const loop = (now: number): void => {
    raf = 0;
    if (!visible || !world) return;
    look.x += (look.tx - look.x) * 0.05;
    look.y += (look.ty - look.y) * 0.05;
    const dt = lastTime ? Math.min(0.1, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    // The descent is the scroll, like the overlays: the engine's glide (src/engine/pacing.ts)
    // gives each beat its time.
    const s = fallState(p);
    // A far jump (an anchor, the scroll bar) is not a rush down the shaft.
    const moved = Math.abs(p - drawn) > 0.2 ? 0 : (p - drawn) / dt;
    pace = still ? 0 : pace + (moved - pace) * Math.min(1, dt * 8);
    drawn = p;
    // Progress per second: one beat of the shaft in a glide is about 0.3.
    const speed = Math.min(1, Math.abs(pace) / 0.3);
    const fresh = !last;
    // Over the mouth and down the shaft to G, the passage's camera; from G on, the old course,
    // its wide lens coming in over the first glide (never during the fall).
    const sec = fallS(p, offset);
    const w = canvas?.clientWidth ?? 1;
    const h = canvas?.clientHeight ?? 1;
    const target = exposureAt(Math.min(sec, S.G) + SHIFT);
    const jump = still || Math.abs(sec - lastS) > 1.2;
    shownGain = chaseExposure(shownGain, target, dt, jump, sec < lastS);
    lastS = sec;
    const after = (p - G_AT) / (1 - G_AT);
    last =
      sec < S.G
        ? {
            fall: 0,
            through: 0,
            lookX: 0,
            lookY: 0,
            speed: 0,
            now,
            pose: tesseractPose(sec, w / Math.max(1, h)),
            gain: shownGain,
            flow: flowAt(sec + SHIFT) / 10,
            lens: 0,
          }
        : {
            fall: s.fall,
            through: s.through,
            lookX: look.x * smooth(0, 0.05, after),
            lookY: look.y * smooth(0, 0.05, after),
            speed: speed * smooth(0, 0.05, after),
            now,
            gain: shownGain,
            lens: smooth(0, 0.06, after),
          };
    world.draw(last);
    if (fresh) {
      el.setAttribute('data-ready', '');
      slot?.drawn();
    }
    raf = requestAnimationFrame(loop);
  };

  const run = (): void => {
    if (!raf && visible && world) raf = requestAnimationFrame(loop);
  };

  /** three.js and the world's code, fetched on the first sign of a visitor. */
  const fetchCode = (): void => {
    SIGNS.forEach((s) => window.removeEventListener(s, fetchCode));
    module ??= worldModule();
  };

  const build = (): void => {
    if (!live || world || !slot) return;
    if (softwareGl()) {
      showStills();
      return;
    }
    fetchCode();
    void module
      ?.then(({ createWorld }) => {
        if (!live || world) return;
        world = createWorld({ canvas: slot.canvas, coarse, still });
        if (!world) throw new Error('no webgl');
        built = true;
        if (noWebgl) noWebgl.hidden = true;
        last = null;
        run();
      })
      .catch(showStills);
  };

  const free = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!world || !slot) return;
    // Going back up through the seam the Horizon takes this very renderer; not taken, it goes
    // the usual way: the last frame again, so the still that covers the next build is this
    // very picture.
    const w = world;
    const lastFrame = last;
    const s = slot;
    world = null;
    last = null;
    park({
      world: w,
      slot: s,
      release: () => {
        if (lastFrame) w.draw(lastFrame);
        s.free(lastFrame !== null);
        w.dispose();
      },
    });
  };

  return {
    onNear() {
      SIGNS.forEach((s) => window.addEventListener(s, fetchCode, { passive: true }));
    },
    onBuild() {
      live = true;
      // From the Horizon through the seam: its renderer comes with the context, drawing the
      // same picture, so there is nothing to build and no frame to lose. Ready first, so this
      // layer's CSS shows the canvas at once.
      if (slot && !world) {
        const wasReady = el.hasAttribute('data-ready');
        el.setAttribute('data-ready', '');
        const taken = adopt(slot);
        if (taken) {
          world = taken;
          built = true;
          if (noWebgl) noWebgl.hidden = true;
          run();
          return;
        }
        if (!wasReady) el.removeAttribute('data-ready');
      }
      if (built) settle.wait(build);
      else build();
    },
    onRest() {
      settle.rest();
    },
    onEnter() {
      arrived = true;
      showView();
    },
    onFree() {
      live = false;
      settle.cancel();
      free();
    },
    onShow() {
      visible = true;
      drawn = p;
      pace = 0;
      lastTime = 0;
      window.addEventListener('pointermove', onPointer, { passive: true });
      run();
    },
    onHide() {
      visible = false;
      window.removeEventListener('pointermove', onPointer);
      cancelAnimationFrame(raf);
      raf = 0;
      brightView('the-fall', false);
    },
    onProgress(progress, d) {
      p = progress;
      offset = Math.min(0, d);
      showView();
      // The cue at rest on F and G.
      cue.set(offset === 0 && onStop(p, [0, G_AT]));
      const s = fallState(p);
      // Out of the flash and down the lattice its lines would run through the header's letters:
      // it keeps the Horizon's bright view (header-view.ts) until the iris on the old computer
      // is open, its dark screen behind the header, where both looks are the same. Not while
      // the scene still waits ahead (progress 0, faint behind the Horizon), but already whole
      // under the white: halfway through the cut the Horizon has gone and this scene's
      // progress has not started yet (the engine sets the layer's opacity before this hook).
      brightView('the-fall', (p > 0 || el.style.opacity === '1') && s.hole < 1);
      // The title only once afloat: from 12 s of the passage on, over a shadow.
      const sec = fallS(p, offset);
      const title = sec < S.G ? smooth(12, 12.4, sec) : s.intro;
      if (intro) intro.style.opacity = title.toFixed(3);
      if (s.glimpse !== glimpseAt) {
        glimpseAt = s.glimpse;
        glimpse?.toggleAttribute('data-on', s.glimpse >= 0);
        const label = moments[Math.min(s.glimpse, moments.length - 1)];
        if (glimpseText && label) glimpseText.textContent = label;
      }
      if (retro && s.hole !== hole) {
        hole = s.hole;
        retro.style.setProperty('--hole', `${(s.hole * 75).toFixed(2)}%`);
        retro.toggleAttribute('data-open', s.hole >= 1);
      }
      if (retro && s.retro !== screen) {
        screen = s.retro;
        retro.dataset['screen'] = String(s.retro);
      }
    },
  };
};

export default theFallScene;
