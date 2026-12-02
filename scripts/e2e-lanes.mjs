// Prints the CI matrix for E2E (GitHub Actions JSON) from playwright.config.ts: one lane per
// project without the @slow tests, and one lane for the @slow tests on every project.
// A project added to the config gets its own lane with no change to the workflow.
// Needs Node 22.18 or later, which loads the TypeScript config without a build step.
const { default: config } = await import('../playwright.config.ts');

const projects = (config.projects ?? []).map((p) => ({
  name: p.name,
  browser: p.use?.browserName ?? p.use?.defaultBrowserType ?? 'chromium',
}));
if (!projects.length || projects.some((p) => !p.name)) {
  throw new Error('Every Playwright project needs a name to get its own CI lane.');
}

const all = [...new Set(projects.map((p) => p.browser))].sort();
const include = [
  ...projects.map((p) => ({
    lane: p.name,
    project: p.name,
    grep: '--grep-invert',
    browsers: p.browser,
    cache: p.browser,
  })),
  { lane: 'slow', project: '', grep: '--grep', browsers: all.join(' '), cache: all.join('-') },
];

console.log(JSON.stringify({ include }));
