// Prints the CI matrix for E2E (GitHub Actions JSON) from playwright.config.ts.
//
// - E2E_FAST=true: one lane per project, without the journey-wide tests (tagged @slow).
// - E2E_SLOW=true: the @slow tests, split by project and then into shards that run one test at
//   a time (two software WebGL pages on one runner starve each other). A test tagged
//   `@on:<project>` (tests/e2e/projects.ts) only goes into that project's shards, so no shard
//   is made of tests that skip.
//
// A project added to the config gets its own lanes with no change to the workflow.
// Needs Node 22.18 or later, which loads the TypeScript config without a build step.
const { default: config } = await import('../playwright.config.ts');

/**
 * Shards per project for the @slow tests. Playwright cuts a project's tests into contiguous
 * runs of the same count, the extra ones going to the first shards, so these follow where the
 * walks are (two to five minutes each on a slow runner): chromium-desktop has six, the two
 * shortest first (tests/e2e/pacing.spec.ts), so five shards run one walk each and the first
 * two short ones; webkit-mobile has three, one each. A wrong number only costs balance.
 */
const SLOW_SHARDS = { 'chromium-desktop': 5, 'webkit-mobile': 3 };

const projects = (config.projects ?? []).map((p) => ({
  name: p.name,
  browser: p.use?.browserName ?? p.use?.defaultBrowserType ?? 'chromium',
}));
if (!projects.length || projects.some((p) => !p.name)) {
  throw new Error('Every Playwright project needs a name to get its own CI lane.');
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Tests tagged for some projects, none of them this one. */
const offProject = (name) => `^(?!.*@on:${escape(name)}(?:\\s|$))(?=.*@on:)`;

const fast = process.env['E2E_FAST'] === 'true';
const slow = process.env['E2E_SLOW'] === 'true';

const include = [];
if (fast) {
  for (const p of projects) {
    include.push({
      lane: p.name,
      project: p.name,
      grep: '',
      invert: '@slow',
      shard: '',
      workers: '',
      browsers: p.browser,
    });
  }
}
if (slow) {
  for (const p of projects) {
    const n = SLOW_SHARDS[p.name] ?? 1;
    for (let i = 1; i <= n; i++) {
      include.push({
        lane: n > 1 ? `slow, ${p.name} ${i}/${n}` : `slow, ${p.name}`,
        project: p.name,
        grep: '@slow',
        invert: offProject(p.name),
        shard: n > 1 ? `${i}/${n}` : '',
        workers: '1',
        browsers: p.browser,
      });
    }
  }
}

console.log(JSON.stringify({ include }));
