/**
 * The gate: black, two buttons, the film developing underneath (three.js and the suit load while
 * the visitor decides). Sound has to start inside the click, so it is made here.
 *
 * The language switch (src/i18n/switch.ts) is answered here too, in place: the words change and
 * the URL with them, but the flight, the sound and the photograph go on where they are.
 */
import { LANG_TAG, localePath, type Locale } from '../../../i18n/locales';
import type { LangSwitchDetail } from '../../../i18n/switch';
import { copy, ui, type UiKey } from './copy';
import { lang, onLang, setLang } from './lang';
import { createSound } from './sound';

/** Every word on the page that is not drawn by the flight, in `locale`. */
function retell(root: HTMLElement, locale: Locale): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) {
    const w = ui[el.dataset['t'] as UiKey] as Record<Locale, string> | undefined;
    if (w) el.textContent = w[locale];
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-aria]')) {
    const w = ui[el.dataset['tAria'] as UiKey] as Record<Locale, string> | undefined;
    if (w) el.setAttribute('aria-label', w[locale]);
  }
  for (const el of root.querySelectorAll<HTMLAnchorElement>('[data-t-href]')) {
    el.href = localePath(locale, el.dataset['tHref'] ?? '/');
  }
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
  const html = document.documentElement;
  html.lang = LANG_TAG[locale];
  document.title = ui.title[locale];
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute('content', ui.description[locale]);
}

export function boot(): void {
  const root = document.querySelector<HTMLElement>('[data-lx]');
  if (!root) return;
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound = createSound();
  const loadP = root.querySelector<HTMLElement>('[data-load]');
  let progress = 0;
  let failed = false;
  /** The line under the buttons: how far the film has developed, ready, or why it cannot. */
  const showLoad = (): void => {
    if (!loadP) return;
    const l = lang();
    if (failed) loadP.textContent = ui.noWebgl[l];
    else if (progress >= 1) loadP.textContent = ui.ready[l];
    else loadP.textContent = `${ui.developing[l]} ${Math.round(progress * 100)}%`;
  };
  const setProgress = (p: number): void => {
    progress = Math.max(progress, p);
    showLoad();
  };

  // The switch's event (src/i18n/switch.ts, LANG_SWITCH_EVENT), named here rather than imported:
  // a shared module would split the switch's script out of the landing's HTML.
  window.addEventListener('langswitch', (e) => {
    const { locale, path } = (e as CustomEvent<LangSwitchDetail>).detail;
    e.preventDefault();
    retell(root, locale);
    // The new words develop like the film: a short fade from a blur (Unified.astro, retell).
    root.removeAttribute('data-retell');
    void root.offsetWidth;
    root.setAttribute('data-retell', '');
    window.setTimeout(() => root.removeAttribute('data-retell'), 700);
    history.replaceState(history.state, '', path + location.search + location.hash);
    setLang(locale);
  });
  onLang(showLoad);

  let entered: boolean | null = null;
  let start: ((withSound: boolean) => void) | null = null;

  /**
   * The film develops from the visitor's first sign (a move, a touch, a key, the wheel, focus on a
   * button), not on load: the home paints its words and buttons first, with nothing heavy on the
   * main thread, and three.js, the suit and the shaders come once someone is there. Captures
   * (?shot, ?rec) and a visitor who already chose to enter start at once.
   */
  const SIGNS = [
    'pointermove',
    'pointerdown',
    'touchstart',
    'keydown',
    'wheel',
    'focusin',
  ] as const;
  let developing = false;
  const develop = (): void => {
    if (developing) return;
    developing = true;
    for (const type of SIGNS) window.removeEventListener(type, develop);
    load();
  };
  const load = (): void => {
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
        failed = true;
        showLoad();
      });
  };
  if (shot !== null || params.has('rec')) develop();
  else for (const type of SIGNS) window.addEventListener(type, develop, { passive: true });

  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-enter]')) {
    b.addEventListener('click', () => {
      const withSound = b.dataset['enter'] === 'sound';
      entered = withSound;
      sound.start(withSound);
      if (start) start(withSound);
      else showLoad();
    });
  }
}
