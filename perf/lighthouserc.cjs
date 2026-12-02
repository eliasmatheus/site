// Lighthouse CI for the pages in perf/budgets.json, the one place the budgets live.
// CI: serves dist/ (gzip, like production). Production: PERF_BASE_URL=https://eliasmatheus.com.br.
// Lighthouse runs its mobile preset (simulated slow 4G, 4x CPU) `runs` times per page, and
// LHCI asserts on the median run, so one noisy run does not fail the gate.
const budgets = require('./budgets.json');

const base = process.env.PERF_BASE_URL?.replace(/\/$/, '');
// PERF_PAGES=landing limits the run (production only measures what can trigger a rollback).
const only = process.env.PERF_PAGES?.split(',');
const pages = Object.entries(budgets.pages).filter(([name]) => !only || only.includes(name));
const runs = Number(process.env.PERF_RUNS ?? budgets.runs);

/** Lighthouse audit ids for each budget key. */
function assertionsFor(page) {
  const lh = page.lighthouse;
  const level = page.level;
  return {
    'categories:performance': [
      level,
      { minScore: lh.performance, aggregationMethod: 'median-run' },
    ],
    'largest-contentful-paint': [
      level,
      { maxNumericValue: lh['largest-contentful-paint'], aggregationMethod: 'median-run' },
    ],
    'total-blocking-time': [
      level,
      { maxNumericValue: lh['total-blocking-time'], aggregationMethod: 'median-run' },
    ],
    'cumulative-layout-shift': [
      level,
      { maxNumericValue: lh['cumulative-layout-shift'], aggregationMethod: 'median-run' },
    ],
    'total-byte-weight': [
      level,
      { maxNumericValue: lh['total-byte-weight'], aggregationMethod: 'median-run' },
    ],
    'resource-summary:script:size': [
      level,
      { maxNumericValue: lh['script-weight'], aggregationMethod: 'median-run' },
    ],
  };
}

/** The path as a regex anchored at the end of the URL, so `/` does not match `/journey/`. */
function pattern(path) {
  return `^https?://[^/]+${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
}

module.exports = {
  ci: {
    collect: {
      ...(base
        ? { url: pages.map(([, p]) => base + p.path) }
        : { staticDistDir: 'dist', url: pages.map(([, p]) => `http://localhost${p.path}`) }),
      numberOfRuns: runs,
      settings: {
        // The runner is a container: Chrome needs these, and they do not change the numbers.
        chromeFlags: '--no-sandbox --headless=new',
      },
    },
    assert: {
      assertMatrix: pages.map(([, p]) => ({
        matchingUrlPattern: pattern(p.path),
        assertions: assertionsFor(p),
      })),
    },
    upload: {
      target: 'filesystem',
      outputDir: '.lighthouseci/reports',
    },
  },
};
