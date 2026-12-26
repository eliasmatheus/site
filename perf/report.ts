// Markdown table of the last Lighthouse CI and scroll runs against perf/budgets.json, for the
// job summary and the production issue.
//
//   node perf/report.ts [--scroll scroll.json] >> "$GITHUB_STEP_SUMMARY"
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import budgets from './budgets.json' with { type: 'json' };

interface ManifestEntry {
  url: string;
  isRepresentativeRun: boolean;
  jsonPath: string;
}
interface Lhr {
  categories: { performance: { score: number } };
  audits: Record<
    string,
    {
      numericValue?: number;
      details?: { items?: { resourceType?: string; transferSize?: number }[] };
    }
  >;
}

const { values: args } = parseArgs({ options: { scroll: { type: 'string' } } });
const manifestPath = '.lighthouseci/reports/manifest.json';
const manifest: ManifestEntry[] = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestEntry[])
  : [];

const ms = (v: number): string => `${Math.round(v)} ms`;
const kb = (v: number): string => `${Math.round(v / 1000)} KB`;
const rows: string[] = [];

for (const [name, page] of Object.entries(budgets.pages)) {
  // LHCI asserts on the representative (median) run, so the table shows that run.
  const entry = manifest.find(
    (e) => e.isRepresentativeRun && new URL(e.url).pathname === page.path,
  );
  if (!entry) continue;
  const lhr = JSON.parse(readFileSync(entry.jsonPath, 'utf8')) as Lhr;
  const value = (id: string): number => lhr.audits[id]?.numericValue ?? 0;
  const script =
    lhr.audits['resource-summary']?.details?.items?.find((i) => i.resourceType === 'script')
      ?.transferSize ?? 0;
  const b = page.lighthouse;
  const check = (ok: boolean): string => (ok ? 'ok' : page.level === 'error' ? '**FAIL**' : 'warn');
  const metrics: [string, string, string, boolean][] = [
    [
      'Performance score',
      String(Math.round(lhr.categories.performance.score * 100)),
      `≥ ${b.performance * 100}`,
      lhr.categories.performance.score >= b.performance,
    ],
    [
      'LCP',
      ms(value('largest-contentful-paint')),
      `≤ ${ms(b['largest-contentful-paint'])}`,
      value('largest-contentful-paint') <= b['largest-contentful-paint'],
    ],
    [
      'TBT',
      ms(value('total-blocking-time')),
      `≤ ${ms(b['total-blocking-time'])}`,
      value('total-blocking-time') <= b['total-blocking-time'],
    ],
    [
      'CLS',
      value('cumulative-layout-shift').toFixed(3),
      `≤ ${b['cumulative-layout-shift']}`,
      value('cumulative-layout-shift') <= b['cumulative-layout-shift'],
    ],
    [
      'Total weight',
      kb(value('total-byte-weight')),
      `≤ ${kb(b['total-byte-weight'])}`,
      value('total-byte-weight') <= b['total-byte-weight'],
    ],
    ['JS weight', kb(script), `≤ ${kb(b['script-weight'])}`, script <= b['script-weight']],
  ];
  for (const [metric, v, limit, ok] of metrics)
    rows.push(`| ${name} (\`${page.path}\`) | ${metric} | ${v} | ${limit} | ${check(ok)} |`);
}

if (args.scroll && existsSync(args.scroll)) {
  // The home's flight (perf/scroll.ts): a warning, never a fail; only "could not run" (the page
  // was not the home) makes the measurement inconclusive.
  const s = JSON.parse(readFileSync(args.scroll, 'utf8')) as {
    longFramesPct: number;
    p95FrameMs: number;
    p95ScriptMs?: number;
    cpuSlowdown: number;
    budget: { longFrameMs: number; maxLongFramesPct: number; maxP95FrameMs: number };
    warnings?: string[];
    error?: string;
  };
  const label = `home flight, warning only (CPU ${s.cpuSlowdown ?? '?'}x slower)`;
  const warn = (ok: boolean): string => (ok ? 'ok' : 'warning');
  if (s.error) rows.push(`| ${label} | Could not run | ${s.error} | | **INCONCLUSIVE** |`);
  else {
    rows.push(
      `| ${label} | Frames over ${s.budget.longFrameMs} ms | ${s.longFramesPct.toFixed(1)}% | ≤ ${s.budget.maxLongFramesPct}% | ${warn(s.longFramesPct <= s.budget.maxLongFramesPct)} |`,
      `| ${label} | p95 frame | ${ms(s.p95FrameMs)} | ≤ ${ms(s.budget.maxP95FrameMs)} | ${warn(s.p95FrameMs <= s.budget.maxP95FrameMs)} |`,
      `| ${label} | p95 script per frame | ${ms(s.p95ScriptMs ?? 0)} | (no limit yet) | info |`,
    );
    for (const w of s.warnings ?? [])
      if (/could not be measured/.test(w)) rows.push(`| ${label} | Note | ${w} | | warning |`);
  }
}

// The verdict of perf/verdict.ts, when there is one: a broken measurement says why.
const verdict = existsSync('verdict.json')
  ? (JSON.parse(readFileSync('verdict.json', 'utf8')) as { verdict: string; reasons: string[] })
  : null;
const verdictLines = verdict
  ? [`**Verdict: ${verdict.verdict}**`, ...verdict.reasons.map((r) => `- ${r}`), '']
  : [];

console.log(
  [
    ...verdictLines,
    `Median of ${budgets.runs} runs. Budgets: \`perf/budgets.json\`. The landing fails on a miss; the journey only warns.`,
    '',
    '| Page | Metric | Median | Budget | |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
  ].join('\n'),
);
