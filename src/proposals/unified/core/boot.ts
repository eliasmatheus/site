/**
 * The gate: black, two buttons, the film developing underneath (three.js and the suit load while
 * the visitor decides). Sound has to start inside the click, so it is made here.
 */
import { createSound } from './sound';

export function boot(): void {
  const root = document.querySelector<HTMLElement>('[data-lx]');
  if (!root) return;
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound = createSound();
  const loadN = root.querySelector<HTMLElement>('[data-load-n]');
  const loadP = root.querySelector<HTMLElement>('[data-load]');
  let progress = 0;
  const setProgress = (p: number): void => {
    progress = Math.max(progress, p);
    if (loadN) loadN.textContent = String(Math.round(progress * 100));
    if (loadP && progress >= 1) loadP.textContent = 'Ready';
  };

  let entered: boolean | null = null;
  let start: ((withSound: boolean) => void) | null = null;

  void import('./app')
    .then(async (m) => {
      setProgress(0.35);
      const app = await m.createApp({
        root,
        sound,
        reduced,
        shot: shot === null ? null : Number(shot),
        onProgress: (p) => setProgress(0.35 + p * 0.65),
      });
      setProgress(1);
      // The audio graph, made while the visitor reads the gate, not in the click's frame.
      if (shot === null) {
        const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200));
        idle(() => {
          if (entered === null) sound.prepare();
        });
      }
      start = (withSound) => app.start(withSound);
      if (shot !== null) app.start(false);
      else if (entered !== null) app.start(entered);
    })
    .catch(() => {
      if (loadP) loadP.textContent = 'This needs WebGL. The work is one click away.';
    });

  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-enter]')) {
    b.addEventListener('click', () => {
      const withSound = b.dataset['enter'] === 'sound';
      entered = withSound;
      sound.start(withSound);
      if (start) start(withSound);
      else if (loadP) loadP.textContent = `Developing ${Math.round(progress * 100)}%`;
    });
  }
}
