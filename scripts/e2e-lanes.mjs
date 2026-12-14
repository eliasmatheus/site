// Prints the CI matrix for E2E (GitHub Actions JSON) from playwright.config.ts.
//
// - E2E_FAST=true: one lane per project, without the journey-wide tests (tagged @slow), the
//   GPU path (@gpu) and the stills against their saved pictures (@stills), which run apart.
// - E2E_GPU=true: one lane, the tests tagged @gpu on chromium-desktop with the GPU's name masked
//   (tests/e2e/gpu.spec.ts), one test at a time. Only on a manual run.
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
 * walks are (two to five minutes each on a slow runner): one test per shard on chromium-desktop,
 * and on webkit-mobile the first shard takes the two short stop-by-stop checks
 * (tests/e2e/journey-stops.spec.ts). With the fast lanes, check and perf, a pull request runs 20
 * jobs, GitHub's limit at once for this account: one more shard would queue. A wrong number only
 * costs balance.
 */
const SLOW_SHARDS = { 'chromium-desktop': 8, 'webkit-mobile': 4 };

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
const gpu = process.env['E2E_GPU'] === 'true';

const include = [];
if (fast) {
  for (const p of projects) {
    include.push({
      lane: p.name,
      project: p.name,
      grep: '',
      // The GPU path and the stills' baselines run on their own (ci.yml).
      invert: '@slow|@gpu|@stills',
      shard: '',
      workers: '',
      gpu: '',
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
        gpu: '',
        browsers: p.browser,
      });
    }
  }
}
if (gpu) {
  include.push({
    lane: 'GPU path, chromium-desktop',
    project: 'chromium-desktop',
    grep: '@gpu',
    invert: '',
    shard: '',
    workers: '1',
    gpu: '1',
    browsers: 'chromium',
  });
}

console.log(JSON.stringify({ include }));
