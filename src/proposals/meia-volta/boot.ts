/**
 * Half turn, the first paint: the words over a light picture of the opening's own first frame.
 * three.js, the suit, the shaders and the whole trip come with the visitor's first sign, and the
 * canvas fades in over a picture of itself. From there on the page is the trip's app
 * (unified/core/app.ts), with this opening as its prologue.
 */
import type { LangSwitchDetail } from '../../i18n/switch';
import { LANG_TAG, localePath, type Locale } from '../../i18n/locales';
import { copy, ui, type UiKey } from '../unified/core/copy';
import { setLang } from '../unified/core/lang';

const SIGNS = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'focusin'] as const;

/** Every word on the page that is not drawn by the flight, in `locale` (unified/core/boot.ts). */
function retell(root: HTMLElement, locale: Locale): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) {
    const w = ui[el.dataset['t'] as UiKey] as Record<Locale, string> | undefined;
    if (w) el.textContent = w[locale];
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-aria]')) {
    const w = ui[el.dataset['tAria'] as UiKey] as Record<Locale, string> | undefined;
    if (w) el.setAttribute('aria-label', w[locale]);
  }
  for (const el of root.querySelectorAll<HTMLAnchorElement>('[data-t-href]'))
    el.href = localePath(locale, el.dataset['tHref'] ?? '/');
  const role = root.querySelector('[data-role]');
  if (role && copy[0]) role.textContent = copy[0].label[locale];
  for (const a of root.querySelectorAll<HTMLElement>('[data-stop]')) {
    const c = copy.find((x) => x.id === a.dataset['stop']);
    if (!c) continue;
    const label = a.querySelector('[data-w="label"]');
    if (label) label.textContent = c.label[locale];
    // Trusted markup from core/copy.ts: only <em>.
    const title = a.querySelector('[data-w="title"]');
    if (title) title.innerHTML = c.title[locale];
    a.querySelectorAll('[data-w="body"]').forEach((p, i) => {
      p.textContent = c.body[i]?.[locale] ?? '';
    });
    const quest = a.querySelector('[data-w="quest"]');
    if (quest && c.quest) quest.textContent = c.quest[locale];
  }
  for (const b of root.querySelectorAll<HTMLElement>('[data-chapter]')) {
    const c = copy.find((x) => x.id === b.dataset['chapter']);
    const name = b.querySelector('[data-w="chapter"]');
    if (c && name) name.textContent = (c.chapter ?? c.label)[locale];
  }
  document.documentElement.lang = LANG_TAG[locale];
}

export function boot(): void {
  const root = document.querySelector<HTMLElement>('[data-lx]');
  if (!root) return;
  const params = new URLSearchParams(location.search);
  /** Capture: a place on this page's own scroll (span.ts), from the door to the end of the trip. */
  const raw = params.get('shot');
  const shot = raw === null ? null : Number(raw) || 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The language changes in place: this proposal has one address.
  addEventListener('langswitch', (e) => {
    e.preventDefault();
    const { locale } = (e as CustomEvent<LangSwitchDetail>).detail;
    retell(root, locale);
    setLang(locale);
  });

  // What the visitor does while the film develops is not lost: the wheel leaves with the shot, and
  // Sound, pressed early, is on when it starts.
  const button = root.querySelector<HTMLButtonElement>('[data-sound]');
  let live = false;
  let wantsSound = false;
  button?.addEventListener('click', () => {
    if (live) return;
    wantsSound = !wantsSound;
    button.setAttribute('aria-pressed', String(wantsSound));
  });
  let eager = 0;
  const count = (e: Event): void => {
    eager += e instanceof WheelEvent ? e.deltaY : 60;
  };

  let loading = false;
  const develop = (): void => {
    if (loading) return;
    loading = true;
    for (const type of SIGNS) removeEventListener(type, develop);
    addEventListener('wheel', count, { passive: true });
    addEventListener('touchmove', count, { passive: true });
    root.setAttribute('data-loading', '');
    void Promise.all([
      import('../unified/core/app'),
      import('../unified/core/sound'),
      import('./prologue'),
      import('./span'),
    ])
      .then(async ([{ createApp }, { createSound }, { halfTurn }, { sAt }]) => {
        const sound = createSound();
        if (shot === null) sound.prepare();
        const app = await createApp({
          root,
          sound,
          reduced,
          shot,
          prologue: halfTurn,
          onProgress: () => undefined,
        });
        live = true;
        if (wantsSound) sound.start(true);
        app.start(wantsSound);
        // One whole frame under the picture before it goes.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            root.removeAttribute('data-loading');
            root.setAttribute('data-live', '');
          }),
        );
        removeEventListener('wheel', count);
        removeEventListener('touchmove', count);
        if (eager > 200 && shot === null && !params.has('rec') && !reduced) app.fly(sAt(0.12), 1.5);
      })
      .catch((e: unknown) => {
        // No WebGL, or the network gave up: the picture, the words and Work stay.
        console.warn('half turn', e);
        root.removeAttribute('data-loading');
        root.setAttribute('data-still', '');
      });
  };
  if (shot !== null || params.has('rec')) develop();
  else for (const type of SIGNS) addEventListener(type, develop, { passive: true });
}
