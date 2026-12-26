// Scripts that must run before the first paint, so they are inline in the page. The CSP only lets
// a script run when its hash is listed: astro.config.mjs hashes these same strings, so a change
// here can never leave a script blocked. Plain JavaScript (the config imports it as it is).

/**
 * Marks the page as running JavaScript before the first paint: the journey (/journey/) stages its
 * scenes under html.js and leaves them in flow without it (src/components/Stage.astro and the
 * scenes). Only the journey page carries it (src/views/JourneyPage.astro); nothing else reads it.
 */
export const MARK_JS = `document.documentElement.classList.add('js')`;

/**
 * After the language switch reloads the page in another language (src/i18n/switch.ts), back to
 * where the visitor was, before the first paint. End of <body> (src/layouts/Base.astro).
 */
export const RESTORE_SCROLL = `try{var k='lang:scroll',v=JSON.parse(sessionStorage.getItem(k)||'null');sessionStorage.removeItem(k);if(v&&v.path===location.pathname){history.scrollRestoration='manual';scrollTo(0,v.y)}}catch(e){}`;

/**
 * The 404 carries the three languages and shows one (src/pages/404.astro): the address's prefix,
 * else the switch's choice (the lang cookie), else the browser's first supported language. In
 * the <head>, before anything is painted.
 */
export const PICK_404 = `(function(){var l=location.pathname.split('/')[1];if(l!=='pt'&&l!=='es'){var m=document.cookie.match(/(?:^|; )lang=(en|pt|es)/);l=m?m[1]:'en';if(!m){var t=navigator.languages||[navigator.language||''];for(var i=0;i<t.length;i++){var p=String(t[i]).toLowerCase().slice(0,2);if(p==='pt'||p==='es'||p==='en'){l=p;break}}}}var h=document.documentElement;h.dataset.l=l;h.lang={en:'en',pt:'pt-BR',es:'es'}[l]||'en'})()`;
