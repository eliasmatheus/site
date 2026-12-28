/**
 * Half turn, the first paint: the words over a light picture of the prototype's own first frame.
 * three.js, the suit and the shaders come with the visitor's first sign, and the canvas fades in
 * over a picture of itself.
 */
import type { LangSwitchDetail } from '../../i18n/switch';
import { LANG_TAG, localePath, type Locale } from '../../i18n/locales';
import { copy, ui, type UiKey } from '../unified/core/copy';
import type { Sound } from '../unified/core/sound';

const SIGNS = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'focusin'] as const;

function retell(root: HTMLElement, locale: Locale): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) {
    const w = ui[el.dataset['t'] as UiKey] as Record<Locale, string> | undefined;
    if (w) el.textContent = w[locale];
  }
  for (const el of root.querySelectorAll<HTMLAnchorElement>('[data-t-href]'))
    el.href = localePath(locale, el.dataset['tHref'] ?? '/');
  const opening = copy[0];
  if (opening) {
    const label = root.querySelector('[data-w="label"]');
    if (label) label.textContent = opening.label[locale];
    // Trusted markup from core/copy.ts: only <em>.
    const title = root.querySelector('[data-w="title"]');
    if (title) title.innerHTML = opening.title[locale];
    root.querySelectorAll('[data-w="body"]').forEach((p, i) => {
      p.textContent = opening.body[i]?.[locale] ?? '';
    });
  }
  document.documentElement.lang = LANG_TAG[locale];
}

export function boot(): void {
  const root = document.querySelector<HTMLElement>('[data-mv]');
  const canvas = root?.querySelector<HTMLCanvasElement>('[data-gl]');
  if (!root || !canvas) return;
  const params = new URLSearchParams(location.search);
  const raw = params.get('shot');
  const shot = raw === null ? null : Math.min(1, Math.max(0, Number(raw) || 0));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The language changes in place: this proposal has one address.
  addEventListener('langswitch', (e) => {
    e.preventDefault();
    retell(root, (e as CustomEvent<LangSwitchDetail>).detail.locale);
  });

  let sound: Sound | null = null;
  const button = root.querySelector<HTMLButtonElement>('[data-sound]');
  button?.addEventListener('click', () => {
    void import('../unified/core/sound').then((m) => {
      sound ??= m.createSound();
      sound.start(!sound.on);
      button.setAttribute('aria-pressed', String(sound.on));
    });
  });

  const words = root.querySelector<HTMLElement>('[data-words]');
  let shown = '';
  const onFrame = (s: number, speed: number): void => {
    // The words go as he leaves the door; the trip's own interface wakes as the rock nears.
    const state = `${s > 0.05 ? 'away' : 'home'} ${s > 0.72 ? 'awake' : ''}`;
    if (state !== shown) {
      shown = state;
      root.toggleAttribute('data-away', s > 0.05);
      root.toggleAttribute('data-awake', s > 0.72);
      words?.setAttribute('aria-hidden', String(s > 0.05));
    }
    sound?.update({ sea: 0.7, speed, dark: s, colour: 0, height: 2 + 2 * s, half: 0, beat: 0 });
  };
  const onStep = (): void => {
    root.classList.remove('step');
    void root.offsetWidth;
    root.classList.add('step');
  };

  // A turn of the wheel or a swipe made while the shot loads is not lost: it leaves with it.
  let eager = 0;
  const count = (e: Event): void => {
    if (e instanceof WheelEvent) eager += e.deltaY;
    else eager += 60;
  };
  let loading = false;
  const develop = (): void => {
    if (loading) return;
    loading = true;
    for (const type of SIGNS) removeEventListener(type, develop);
    addEventListener('wheel', count, { passive: true });
    addEventListener('touchmove', count, { passive: true });
    root.setAttribute('data-loading', '');
    void import('./app')
      .then(async (m) => {
        const app = await m.createApp({ canvas, reduced, shot, onFrame, onStep });
        await app.start();
        root.removeAttribute('data-loading');
        root.setAttribute('data-live', '');
        app.scroll.enabled = shot === null;
        removeEventListener('wheel', count);
        removeEventListener('touchmove', count);
        if (eager > 200 && shot === null && !params.has('rec')) app.scroll.fly(0.12, 2.6);
      })
      .catch((e: unknown) => {
        // No WebGL, or the network gave up: the picture, the words and Work stay.
        console.warn('half turn', e);
        root.removeAttribute('data-loading');
        root.setAttribute('data-still', '');
      });
  };
  if (shot !== null || params.has('rec')) {
    if (shot !== null) root.setAttribute('data-shot', '');
    develop();
  } else for (const type of SIGNS) addEventListener(type, develop, { passive: true });
}
