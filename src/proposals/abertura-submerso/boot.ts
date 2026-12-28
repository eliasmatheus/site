/**
 * The page before the 3D: a still of the opening's own first frame, his words and the menu. The 3D
 * comes with the visitor's first sign (a move, a touch, a key, the wheel) and takes the still's
 * place once its first frame is ready, at the same point of the climb.
 */
import { LANG_TAG, localePath, type Locale } from '../../i18n/locales';
import type { LangSwitchDetail } from '../../i18n/switch';
import { copy, ui, type UiKey } from '../unified/core/copy';
import { createSound } from '../unified/core/sound';

export function boot(): void {
  const root = document.querySelector<HTMLElement>('[data-lx]');
  if (!root) return;
  const params = new URLSearchParams(location.search);
  const value = params.get('shot');
  const shot = value === null ? null : Math.min(1, Math.max(0, Number(value) || 0));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound = createSound();
  let locale = document.documentElement.lang.slice(0, 2) as Locale;

  const state = root.querySelector('[data-sound-state]');
  const button = root.querySelector('[data-sound]');
  const showSound = (): void => {
    button?.setAttribute('aria-pressed', String(sound.on));
    if (state) state.textContent = (sound.on ? ui.on : ui.off)[locale];
  };
  button?.addEventListener('click', () => {
    sound.start(!sound.on);
    showSound();
  });

  window.addEventListener('langswitch', (e) => {
    const { locale: to, path } = (e as CustomEvent<LangSwitchDetail>).detail;
    e.preventDefault();
    locale = to;
    for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) {
      const words = ui[el.dataset['t'] as UiKey] as Record<Locale, string> | undefined;
      if (words) el.textContent = words[to];
    }
    for (const el of root.querySelectorAll<HTMLAnchorElement>('[data-t-href]')) {
      el.href = localePath(to, el.dataset['tHref'] ?? '/');
    }
    const c = copy[0];
    const title = root.querySelector('[data-w="title"]');
    // Trusted markup from the journey's copy: only <em>.
    if (c && title) title.innerHTML = c.title[to];
    root.querySelectorAll('[data-w="body"]').forEach((p, i) => {
      p.textContent = c?.body[i]?.[to] ?? '';
    });
    document.documentElement.lang = LANG_TAG[to];
    history.replaceState(history.state, '', path + location.search);
    showSound();
  });

  const SIGNS = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'] as const;
  let asked = false;
  const load = (): void => {
    if (asked) return;
    asked = true;
    for (const s of SIGNS) window.removeEventListener(s, load);
    void import('./app')
      .then((m) => m.createApp({ root, sound, reduced, shot }))
      .catch((e: unknown) => {
        // The still, the words and Work stay: the page is whole without the 3D.
        root.dataset['state'] = 'still';
        console.error(e);
      });
  };
  if (shot !== null || params.has('rec')) load();
  else for (const s of SIGNS) window.addEventListener(s, load, { passive: true });
}
