// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { createHash } from 'node:crypto';
import { MARK_JS, PICK_404, RESTORE_SCROLL } from './src/i18n/inline.mjs';

/**
 * The CSP hash of an inline script (src/i18n/inline.mjs): Astro hashes the scripts it bundles,
 * not the ones written inline, so these are listed here from the very strings the pages render.
 * @param {string} code
 * @returns {`sha256-${string}`}
 */
const inlineHash = (code) => `sha256-${createHash('sha256').update(code).digest('base64')}`;

/**
 * The lab (src/lab) holds experiments for future scenes. Its pages exist only on the dev
 * server: `astro build` never sees them, so nothing from the lab reaches production.
 * @returns {import('astro').AstroIntegration}
 */
function labPages() {
  return {
    name: 'lab-pages',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command !== 'dev') return;
        for (const name of ['alcantara', 'earth', 'model', 'ship']) {
          injectRoute({ pattern: `/lab/${name}`, entrypoint: `./src/lab/pages/${name}.astro` });
        }
      },
    },
  };
}

/**
 * Test hooks (src/testing/hooks.ts): compiled in on the dev server and in a build with
 * TEST_HOOKS=1 (the E2E tests' build), left out of the production build.
 * @returns {import('vite').Plugin}
 */
function testHooks() {
  return {
    name: 'test-hooks',
    config: (_, { command }) => ({
      define: {
        __TEST_HOOKS__: JSON.stringify(command === 'serve' || process.env['TEST_HOOKS'] === '1'),
      },
    }),
  };
}

export default defineConfig({
  site: 'https://eliasmatheus.com.br',
  output: 'static',
  integrations: [react(), labPages()],
  // One URL per language (src/i18n/locales.ts): English at the root, Portuguese and Spanish under
  // /pt/ and /es/, each page built to static HTML in its own language (src/pages/pt, src/pages/es,
  // one shared view each in src/views). The browser's language is picked at the edge
  // (vercel.json), so no page is swapped after paint.
  i18n: {
    locales: ['en', 'pt', 'es'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false, redirectToDefaultLocale: false },
  },
  vite: { plugins: [testHooks()] },
  // The trip was a proposal at /proposals/unified/ before it became the home. Vercel answers
  // with a 308 (vercel.json); these static redirects cover local previews.
  // The first frame was its own page (/start) before it opened the journey.
  redirects: {
    '/proposals/unified': '/',
    '/pt/proposals/unified': '/pt/',
    '/es/proposals/unified': '/es/',
    '/start': '/journey',
  },
  // Content Security Policy as a <meta> on every page: Astro hashes the scripts it emits, so
  // only those run. Everything else comes from the site itself; three.js decodes textures and
  // models through blob: URLs. frame-ancestors cannot live in a <meta>: it is a header
  // (vercel.json), with the other security headers.
  // No Markdown here; Shiki's inline styles would also clash with the CSP.
  markdown: { syntaxHighlight: false },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "connect-src 'self' data: blob:",
        "worker-src 'self' blob:",
        "font-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      scriptDirective: { hashes: [MARK_JS, RESTORE_SCROLL, PICK_404].map(inlineHash) },
      // Inline style attributes (custom properties on the stage) stay allowed.
      styleDirective: { resources: ["'self'", "'unsafe-inline'"] },
    },
  },
});
