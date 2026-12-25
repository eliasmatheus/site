/**
 * The language of the page being built, from Astro's i18n routing (astro.config.mjs): every
 * component asks this instead of reading the URL itself.
 */
import { DEFAULT_LOCALE, isLocale, type Locale } from './locales';

export function pageLocale(astro: { currentLocale?: string | undefined }): Locale {
  const l = astro.currentLocale;
  return isLocale(l) ? l : DEFAULT_LOCALE;
}
