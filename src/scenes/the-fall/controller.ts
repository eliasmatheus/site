/**
 * The fall controller. Scroll (the scene's progress) drives the overlays and the descent, both
 * from the same value; a render loop draws the tesseract only while the layer is visible. three.js
 * loads on the first sign of a visitor (scroll, pointer, touch or key), so it never weighs on
 * the first paint. The world is built only while the scene owns the page's one WebGL context
 * (onBuild) and torn down when it gives it back (onFree), leaving its last frame as a still.
 * Without WebGL, or with a software one, nothing 3D is built: a still view of the shaft stands
 * in, one per stop with its memory in sight, fetched only once the visitor is in the scene, and
 * the old computer still opens.
 */
import { brightView } from '../../components/header-view';
import { theFall } from '../../content/the-fall';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import type { SceneController } from '../registry';
import { softwareGl } from '../software-gl';
import { fallState, stillView } from './beats';
import { createStills } from './stills';
import type { Frame, World } from './world';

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
  const still = mode === 'fade';
  const coarse = window.matchMedia('(pointer: coarse)').matches;

  const slot = canvas ? createGlSlot(canvas) : null;
  let world: World | null = null;
  let module: Promise<typeof import('./world')> | null = null;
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
  const pictures = views ? createStills(views, () => showView()) : null;
  const showView = (): void => {
    if (!stills || !arrived) return;
    pictures?.show(stillView(p), tall.matches ? 'tall' : 'wide');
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
    last = { fall: s.fall, through: s.through, lookX: look.x, lookY: look.y, speed, now };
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
    module ??= import('./world');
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
    // The last frame again, so the still that covers the next build is this very picture.
    if (last) world.draw(last);
    slot.free(last !== null);
    world.dispose();
    world = null;
    last = null;
  };

  return {
    onNear() {
      SIGNS.forEach((s) => window.addEventListener(s, fetchCode, { passive: true }));
    },
    onBuild() {
      live = true;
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
    onProgress(progress) {
      p = progress;
      showView();
      const s = fallState(p);
      // Out of the flash and down the lattice its lines would run through the header's letters:
      // it keeps the Horizon's bright view (header-view.ts) until the iris on the old computer
      // is open, its dark screen behind the header, where both looks are the same. Not while
      // the scene still waits ahead (progress 0, faint behind the Horizon), but already whole
      // under the white: halfway through the cut the Horizon has gone and this scene's
      // progress has not started yet (the engine sets the layer's opacity before this hook).
      brightView('the-fall', (p > 0 || el.style.opacity === '1') && s.hole < 1);
      if (intro) intro.style.opacity = s.intro.toFixed(3);
      if (s.glimpse !== glimpseAt) {
        glimpseAt = s.glimpse;
        glimpse?.toggleAttribute('data-on', s.glimpse >= 0);
        const label =
          s.glimpse >= theFall.moments.length ? theFall.first : theFall.moments[s.glimpse]?.label;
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
