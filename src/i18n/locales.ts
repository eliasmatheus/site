/**
 * The site's languages. English is the source and lives at the root (/, /journey/); Brazilian
 * Portuguese and Spanish live under their own prefix (/pt/, /es/). Shared by the pages (build
 * time) and the language switch (in the browser), so it stays small and has no imports.
 *
 * The first visit lands in the browser's language at the edge (vercel.json, from
 * Accept-Language): the page arrives already in that language, nothing is swapped after paint.
 * A choice made with the switch is kept in the `lang` cookie and wins over the browser.
 */
export const LOCALES = ['en', 'pt', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** For <html lang> and hreflang. */
export const LANG_TAG: Record<Locale, string> = { en: 'en', pt: 'pt-BR', es: 'es' };
/** For og:locale. */
export const OG_LOCALE: Record<Locale, string> = { en: 'en_US', pt: 'pt_BR', es: 'es_LA' };
/** Each language in its own words, for the switch. */
export const NATIVE_NAME: Record<Locale, string> = {
  en: 'English',
  pt: 'Português',
  es: 'Español',
};

/** The cookie that keeps a choice made with the switch (read at the edge, vercel.json). */
export const LANG_COOKIE = 'lang';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** The language of a path: its prefix, or English at the root. */
export function localeOfPath(path: string): Locale {
  const first = path.split('/')[1] ?? '';
  return isLocale(first) && first !== DEFAULT_LOCALE ? first : DEFAULT_LOCALE;
}

/** The path without its language prefix: '/pt/journey/' becomes '/journey/'. */
export function basePath(path: string): string {
  const locale = localeOfPath(path);
  if (locale === DEFAULT_LOCALE) return path || '/';
  const rest = path.slice(locale.length + 1);
  return rest.startsWith('/') ? rest : `/${rest}`;
}

/** The same page in another language: ('pt', '/journey/') gives '/pt/journey/'. */
export function localePath(locale: Locale, path = '/'): string {
  const base = basePath(path.startsWith('/') ? path : `/${path}`);
  return locale === DEFAULT_LOCALE ? base : `/${locale}${base}`;
}

/** The first supported language in a list of tags (navigator.languages): pt-*, es-*, else English. */
export function pickLocale(tags: readonly string[]): Locale {
  for (const tag of tags) {
    const primary = tag.trim().toLowerCase().split(/[-_;]/)[0];
    if (primary === 'pt' || primary === 'es' || primary === 'en') return primary;
  }
  return DEFAULT_LOCALE;
}
