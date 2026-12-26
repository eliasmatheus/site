/**
 * The first screen in the browser. The page paints with its words and one still of the scene;
 * three.js and the model come at the visitor's first sign, as on the home, and take over from the
 * still where it is. With reduced motion, or without WebGL, the stills are the whole story: the
 * hanging model first, the building standing once the visitor scrolls.
 */
import type { Opening } from './scene';
import type { LangSwitchDetail } from '../../i18n/switch';

type Lang = 'en' | 'pt' | 'es';

export function boot(): void {
  const root = document.querySelector<HTMLElement>('[data-op]');
  const canvas = root?.querySelector<HTMLCanvasElement>('canvas');
  if (!root || !canvas) return;
  const params = new URLSearchParams(location.search);
  const manual = params.has('shot');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia(
    '(max-width: 767px), (pointer: coarse) and (max-width: 1024px)',
  ).matches;

  // The language changes in place: the words, the address, nothing else.
  window.addEventListener('langswitch', (e) => {
    const { locale, path } = (e as CustomEvent<LangSwitchDetail>).detail;
    e.preventDefault();
    const l = locale as Lang;
    for (const el of root.querySelectorAll<HTMLElement>('[data-en]')) {
      const w = el.dataset[l];
      // Trusted markup from core/copy.ts: only <em>.
      if (w !== undefined) el.innerHTML = w;
    }
    const work = root.querySelector<HTMLAnchorElement>('[data-work]');
    if (work) work.href = l === 'en' ? '/work/' : `/${l}/work/`;
    document.documentElement.lang = l === 'pt' ? 'pt-BR' : l;
    history.replaceState(history.state, '', path + location.search + location.hash);
  });

  /** The second still, fetched only where the scene will not run. */
  const showStills = (): void => {
    root.removeAttribute('data-live');
    for (const el of root.querySelectorAll<HTMLSourceElement>('[data-srcset]')) {
      el.srcset = el.dataset['srcset'] ?? '';
    }
    for (const el of root.querySelectorAll<HTMLImageElement>('img[data-src]')) {
      el.src = el.dataset['src'] ?? '';
    }
  };
  if (reduced.matches) showStills();

  let goal = 0;
  let shown = 0;
  const mark = (p: number): void => {
    root.toggleAttribute('data-gone', p > 0.07);
    root.toggleAttribute('data-stands', p > 0.62);
  };
  const read = (): void => {
    const span = document.documentElement.scrollHeight - innerHeight;
    goal = span > 0 ? Math.min(1, Math.max(0, scrollY / span)) : 0;
    if (!opening) mark(goal);
  };

  let opening: Opening | null = null;
  let raf = 0;
  let last = 0;
  /** Frames in a row slower than 45 a second. */
  let slow = 0;
  let relief = true;
  const tick = (now: number): void => {
    raf = 0;
    if (!opening) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    slow = dt > 0.022 ? slow + 1 : Math.max(0, slow - 2);
    if (relief && slow > 45) {
      relief = opening.lighter();
      slow = 0;
    }
    shown += (goal - shown) * (1 - Math.exp(-dt * 5));
    if (Math.abs(goal - shown) < 1e-4) shown = goal;
    opening.setProgress(shown);
    mark(shown);
    opening.frame(dt);
    root.setAttribute('data-live', '');
    run();
  };
  const run = (): void => {
    if (!raf && opening && !document.hidden && !reduced.matches) raf = requestAnimationFrame(tick);
  };

  const SIGNS = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'] as const;
  let asked = false;
  const develop = (): void => {
    if (asked || reduced.matches) return;
    asked = true;
    for (const s of SIGNS) window.removeEventListener(s, develop);
    import('./scene')
      .then(({ createOpening }) => {
        opening = createOpening({ canvas, mobile, manual });
        read();
        shown = goal;
        if (manual) {
          const o = opening;
          (window as unknown as Record<string, unknown>)['__opening'] = o;
          root.setAttribute('data-live', '');
          return;
        }
        last = performance.now();
        run();
      })
      // No WebGL: the stills stay.
      .catch(() => showStills());
  };
  if (manual) develop();
  else for (const s of SIGNS) window.addEventListener(s, develop, { passive: true });

  addEventListener('scroll', read, { passive: true });
  addEventListener('resize', () => {
    opening?.resize();
    read();
  });
  addEventListener('pointermove', (e) => opening?.pointer(e.clientX, e.clientY, false), {
    passive: true,
  });
  addEventListener('pointerdown', (e) => opening?.pointer(e.clientX, e.clientY, true), {
    passive: true,
  });
  for (const t of ['pointerup', 'pointercancel'] as const) {
    addEventListener(t, (e) => e.pointerType !== 'mouse' && opening?.leave(), { passive: true });
  }
  document.documentElement.addEventListener('pointerleave', () => opening?.leave());
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    run();
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) showStills();
    last = performance.now();
    run();
  });
  read();
}
