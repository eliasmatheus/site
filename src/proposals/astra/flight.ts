import { createScroll } from '../unified/core/input';
import { LANG_TAG, isLocale } from '../../i18n/locales';
import { setLang } from '../unified/core/lang';

const stage = document.querySelector<HTMLElement>('#flight');
if (!stage) throw new Error('Missing opening');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scroll = createScroll({ reduced });
scroll.enabled = true;
const params = new URLSearchParams(location.search);
const events = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'keydown', 'focusin'];
async function develop() {
  if (!stage) return;
  for (const event of events) window.removeEventListener(event, develop);
  const progress = stage.querySelector('progress');
  try {
    const [{ createApp }, { createSound }] = await Promise.all([
      import('./app'),
      import('../unified/core/sound'),
    ]);
    const sound = createSound();
    const app = await createApp({
      root: stage,
      sound,
      reduced,
      scroll,
      shot: params.has('shot') ? Number(params.get('shot')) : null,
      onProgress(p) {
        if (progress) progress.value = p;
      },
    });
    app.start(false);
    progress?.remove();
  } catch (error) {
    console.error(error);
    if (progress) progress.remove();
    for (const btn of stage.querySelectorAll<HTMLButtonElement>('.go'))
      btn.onclick = () =>
        location.assign(
          stage
            .querySelector<HTMLAnchorElement>('a:not([hidden])')
            ?.pathname.replace('work/', '') ?? '/',
        );
  }
}
for (const event of events) window.addEventListener(event, develop, { passive: true });
if (params.has('rec') || params.has('shot')) void develop();
for (const btn of stage.querySelectorAll<HTMLButtonElement>('.go'))
  btn.onclick = () => scroll.fly(0.15, 4);
for (const btn of stage.querySelectorAll<HTMLButtonElement>('[data-choice]')) {
  btn.onclick = () => {
    const locale = btn.dataset['choice'];
    if (!isLocale(locale)) return;
    setLang(locale);
    document.documentElement.lang = LANG_TAG[locale];
    for (const el of stage.querySelectorAll<HTMLElement>('[data-version]'))
      el.hidden = el.dataset['version'] !== locale;
    for (const el of stage.querySelectorAll('[data-choice]'))
      el.setAttribute('aria-pressed', String(el === btn));
  };
}
