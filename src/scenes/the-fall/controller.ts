/**
 * The fall controller. Scroll (the dwell progress) drives the overlays at once and the descent
 * through a spring; a render loop draws the tesseract only while the layer is visible. three.js
 * loads on the first sign of a visitor (scroll, pointer, touch or key), so it never weighs on
 * the first paint. The world is built only while the scene owns the page's one WebGL context
 * (onBuild) and torn down when it gives it back (onFree), leaving its last frame as a still.
 * Without WebGL, or with a software one, a still gradient stands in and the old computer
 * still opens.
 */
import { theFall } from '../../content/the-fall';
import { createFollow } from '../../engine/follow';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import type { SceneController } from '../registry';
import { softwareGl } from '../software-gl';
import { fallState } from './beats';
import type { Frame, World } from './world';

const SIGNS = ['scroll', 'pointerdown', 'pointermove', 'wheel', 'touchstart', 'keydown'] as const;

const theFallScene: SceneController = ({ el, mode }) => {
  const q = <T extends Element>(sel: string): T | null => el.querySelector<T>(sel);
  const canvas = q<HTMLCanvasElement>('[data-gl]');
  const whiteout = q<HTMLElement>('[data-whiteout]');
  const intro = q<HTMLElement>('[data-intro]');
  const glimpse = q<HTMLElement>('[data-glimpse]');
  const glimpseText = q<HTMLElement>('[data-glimpse-text]');
  const retro = q<HTMLElement>('[data-retro]');
  const noWebgl = q<HTMLElement>('[data-no-webgl]');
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
  // The camera follows the scroll with mass: a flick becomes one flight that starts and ends
  // slow. Copy and overlays stay on the raw scroll.
  const view = createFollow(3.6);
  /** The fall plays at most this fast (dwell per second), so a flick never skips it. */
  const FALL_SPEED = 0.16;
  /** Going back, the tape rewinds, visibly faster. */
  const REWIND_SPEED = 0.5;
  let rewinding = false;
  let lastTime = 0;
  let glimpseAt = -2;
  let screen = -1;
  let hole = -1;
  const look = { x: 0, y: 0, tx: 0, ty: 0 };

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
    if (still) view.snap(p);
    const s = fallState(view.step(p, dt, p < view.value ? REWIND_SPEED : FALL_SPEED));
    const rewind = !still && view.speed < -0.02;
    if (rewind !== rewinding) {
      rewinding = rewind;
      window.dispatchEvent(new CustomEvent('journey:rewind', { detail: rewind }));
    }
    // Progress per second: a hard flick is about 0.3.
    const speed = Math.min(1, Math.abs(view.speed) / 0.3);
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
      el.setAttribute('data-still', '');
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
      .catch(() => {
        if (noWebgl) noWebgl.hidden = false;
      });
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
    onFree() {
      live = false;
      settle.cancel();
      free();
    },
    onShow() {
      visible = true;
      view.snap(p);
      lastTime = 0;
      window.addEventListener('pointermove', onPointer, { passive: true });
      run();
    },
    onHide() {
      if (rewinding) {
        rewinding = false;
        window.dispatchEvent(new CustomEvent('journey:rewind', { detail: false }));
      }
      visible = false;
      window.removeEventListener('pointermove', onPointer);
      cancelAnimationFrame(raf);
      raf = 0;
    },
    onProgress(progress) {
      p = progress;
      const s = fallState(p);
      if (whiteout) whiteout.style.opacity = s.whiteout.toFixed(3);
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
