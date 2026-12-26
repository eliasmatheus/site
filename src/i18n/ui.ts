// The switch's own words, in each language.
import type { Locale } from './locales';

export const switchCopy: Record<Locale, { label: string; current: string }> = {
  en: { label: 'Language', current: 'Language: English' },
  pt: { label: 'Idioma', current: 'Idioma: Português' },
  es: { label: 'Idioma', current: 'Idioma: Español' },
};
