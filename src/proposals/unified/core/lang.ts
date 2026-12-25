/**
 * The trip's language, in the browser. It starts as the page's (<html lang>, built per language)
 * and may change in flight, from the switch (core/boot.ts): whatever draws words subscribes and
 * redraws them, so the flight never stops or reloads.
 */
import { DEFAULT_LOCALE, LANG_TAG, LOCALES, type Locale } from '../../../i18n/locales';

const fromPage = (): Locale => {
  const tag = typeof document === 'undefined' ? '' : document.documentElement.lang;
  return LOCALES.find((l) => LANG_TAG[l] === tag) ?? DEFAULT_LOCALE;
};

let current: Locale = fromPage();
const listeners = new Set<(locale: Locale) => void>();

export function lang(): Locale {
  return current;
}

/** Calls `fn` with each new language; returns the way to stop. */
export function onLang(fn: (locale: Locale) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setLang(locale: Locale): void {
  if (locale === current) return;
  current = locale;
  for (const fn of listeners) fn(locale);
}
