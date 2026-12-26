/**
 * Tiny client boot for the Neon Lab first-screen proposal (/proposals/primeira-tela-neon/).
 * Keeps initial transfer well under the 172 KB landing budget by deferring three.js, the suit,
 * shaders, and audio until the visitor's first sign (or ?shot / ?rec / ?live capture flags).
 */
import { LANG_TAG, localePath, type Locale } from '../../i18n/locales';
import type { LangSwitchDetail } from '../../i18n/switch';
import { copy, ui, type UiKey } from '../unified/core/copy';

const SIGNS = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'focusin'] as const;

export interface NeonAppHandle {
  setSound(on: boolean): void;
  readonly soundOn: boolean;
  setProgress(s: number): void;
}

function applyLocale(root: HTMLElement, locale: Locale): void {
  const opening = copy[0];
  const stands = copy[1];

  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) {
    const key = el.dataset['t'] as UiKey | undefined;
    const words = key ? (ui[key] as Record<Locale, string> | undefined) : undefined;
    if (words) el.textContent = words[locale];
  }
  for (const el of root.querySelectorAll<HTMLAnchorElement>('[data-t-href]')) {
    el.href = localePath(locale, el.dataset['tHref'] ?? '/work/');
  }

  if (opening) {
    const titleEl = root.querySelector<HTMLElement>('[data-w="title"]');
    if (titleEl) titleEl.innerHTML = opening.title[locale];
    const body0 = root.querySelector<HTMLElement>('[data-w="body0"]');
    if (body0) body0.textContent = opening.body[0]?.[locale] ?? '';
    const body1 = root.querySelector<HTMLElement>('[data-w="body1"]');
    if (body1) body1.textContent = opening.body[1]?.[locale] ?? '';
  }

  if (stands) {
    const labelEl = root.querySelector<HTMLElement>('[data-w="standsLabel"]');
    if (labelEl) labelEl.textContent = stands.label[locale];
    const titleEl = root.querySelector<HTMLElement>('[data-w="standsTitle"]');
    if (titleEl) titleEl.innerHTML = stands.title[locale];
  }

  document.documentElement.lang = LANG_TAG[locale];
  document.title = `${opening?.kicker[locale] ?? 'Elias Matheus'} · Neon Proposal`;

  const main = root.querySelector<HTMLElement>('[data-opening]');
  if (main) {
    main.classList.remove('retell');
    void main.offsetWidth;
    main.classList.add('retell');
  }
}

export function bootNeon(): void {
  const root = document.querySelector<HTMLElement>('[data-neon-stage]');
  if (!root) return;

  const params = new URLSearchParams(location.search);
  const shotParam = params.get('shot');
  const shot = shotParam !== null && shotParam !== '' ? Number(shotParam) : null;
  const macro = params.has('macro');
  const immediate = shot !== null || params.has('rec') || params.has('live') || macro;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let currentLocale: Locale = 'en';
  let wantSound = false;
  let app: NeonAppHandle | null = null;
  let loading = false;

  const soundBtn = root.querySelector<HTMLButtonElement>('[data-sound]');
  const soundState = root.querySelector<HTMLElement>('[data-sound-state]');
  const syncSoundUi = (on: boolean): void => {
    soundBtn?.setAttribute('aria-pressed', String(on));
    if (soundState) soundState.textContent = (on ? ui.on : ui.off)[currentLocale];
  };

  window.addEventListener('langswitch', (event) => {
    const detail = (event as CustomEvent<LangSwitchDetail>).detail;
    event.preventDefault();
    currentLocale = detail.locale;
    applyLocale(root, currentLocale);
    syncSoundUi(app ? app.soundOn : wantSound);
  });

  const langParam = params.get('lang');
  if (langParam === 'pt' || langParam === 'es') {
    currentLocale = langParam;
    applyLocale(root, currentLocale);
    for (const a of root.querySelectorAll<HTMLAnchorElement>('[data-lang-switch] a')) {
      if (a.dataset['locale'] === currentLocale) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    for (const code of root.querySelectorAll<HTMLElement>('[data-lang-switch] [data-code]')) {
      code.textContent = currentLocale.toUpperCase();
    }
  }

  const startWebGL = (): void => {
    if (loading) return;
    loading = true;
    for (const ev of SIGNS) window.removeEventListener(ev, startWebGL);
    void import('./app')
      .then(async (mod) => {
        const instance = await mod.createNeonApp({
          root,
          reduced,
          shot,
          macro,
          record: params.has('rec'),
        });
        app = instance;
        if (wantSound) {
          instance.setSound(true);
          syncSoundUi(instance.soundOn);
        }
        root.dataset['ready'] = 'true';
      })
      .catch(() => {
        // Keep the pure CSS twilight backdrop intact if WebGL is unavailable.
      });
  };

  soundBtn?.addEventListener('click', () => {
    wantSound = !wantSound;
    if (app) {
      app.setSound(wantSound);
      syncSoundUi(app.soundOn);
    } else {
      syncSoundUi(wantSound);
      startWebGL();
    }
  });

  if (immediate) {
    startWebGL();
  } else {
    for (const ev of SIGNS) window.addEventListener(ev, startWebGL, { passive: true });
  }
}
