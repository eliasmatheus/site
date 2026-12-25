/**
 * The language switch in the browser (src/components/LangSwitch.astro). A choice is kept in a
 * cookie, which the edge reads on the next visit (vercel.json), and wins over the browser's
 * language. The page may take the new language in place (the trip does, so the flight goes on
 * where it is): it cancels the `langswitch` event. Otherwise the page in the other language
 * loads, and the visitor lands where they were (src/layouts/Base.astro).
 *
 * No runtime imports but its own words: sharing a module with another page's script would split
 * it into a file of its own, one more request on the landing. Small enough to ride inline.
 */
import type { Locale } from './locales';
import { switchCopy } from './ui';

export interface LangSwitchDetail {
  locale: Locale;
  path: string;
}

/** The event a page cancels when it takes the language in place (core/boot.ts listens). */
export const LANG_SWITCH_EVENT = 'langswitch';

/** A year: the choice stays across visits. Language only, nothing about the visitor. */
function remember(locale: Locale): void {
  document.cookie = `lang=${locale}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}

/** Shows `locale` as the current one in every switch on the page. */
function markCurrent(locale: Locale): void {
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-lang-switch] a')) {
    if (a.dataset['locale'] === locale) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  }
  for (const s of document.querySelectorAll<HTMLElement>('[data-lang-switch] summary')) {
    s.setAttribute('aria-label', switchCopy[locale].current);
    const code = s.querySelector('[data-code]');
    if (code) code.textContent = locale.toUpperCase();
  }
  for (const n of document.querySelectorAll<HTMLElement>('[data-lang-switch] [data-label]')) {
    n.setAttribute('aria-label', switchCopy[locale].label);
  }
}

function close(except?: Element): void {
  for (const d of document.querySelectorAll<HTMLDetailsElement>(
    '[data-lang-switch] details[open]',
  )) {
    if (d !== except) d.open = false;
  }
}

export function initLangSwitch(): void {
  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target?.closest('[data-lang-switch] details')) close();
    const a = target?.closest<HTMLAnchorElement>('[data-lang-switch] a[data-locale]');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const locale = a.dataset['locale'] as Locale | undefined;
    if (!locale || !(locale in switchCopy)) return;
    e.preventDefault();
    close();
    remember(locale);
    if (a.getAttribute('aria-current') === 'true') return;
    const detail: LangSwitchDetail = { locale, path: a.pathname };
    const ev = new CustomEvent<LangSwitchDetail>(LANG_SWITCH_EVENT, { detail, cancelable: true });
    if (!window.dispatchEvent(ev)) {
      markCurrent(locale);
      return;
    }
    try {
      sessionStorage.setItem('lang:scroll', JSON.stringify({ path: a.pathname, y: scrollY }));
    } catch {
      // Private mode: the page opens at its top.
    }
    location.assign(a.href);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector<HTMLDetailsElement>('[data-lang-switch] details[open]');
    if (!open) return;
    open.open = false;
    open.querySelector('summary')?.focus();
  });
  document.addEventListener(
    'toggle',
    (e) => {
      const d = e.target;
      if (d instanceof HTMLDetailsElement && d.open && d.closest('[data-lang-switch]')) close(d);
    },
    true,
  );
}
