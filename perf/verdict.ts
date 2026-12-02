// Reads the last measurement (.lighthouseci/, scroll.json), prints and writes the verdict
// (verdict.json) and exits 0 = within budget, 1 = over budget, 2 = inconclusive.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import budgets from './budgets.json' with { type: 'json' };
import {
  EXIT,
  classify,
  type AssertionLike,
  type LhrLike,
  type ScrollLike,
} from './verdict-rules.ts';

const read = <T>(path: string): T | null =>
  existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : null;

// Any crash here is inconclusive (exit 2), never a miss (exit 1): a broken verdict must not
// lead to a rollback.
try {
  // `lhci collect` keeps one lhr-*.json per run in .lighthouseci/.
  const lhrs = existsSync('.lighthouseci')
    ? readdirSync('.lighthouseci')
        .filter((f) => /^lhr-.*\.json$/.test(f))
        .map((f) => read<LhrLike>(`.lighthouseci/${f}`))
        .filter((l): l is LhrLike => l !== null)
    : null;
  const only = process.env['PERF_PAGES']?.split(',');
  const pages = Object.keys(budgets.pages).filter((p) => !only || only.includes(p)).length;
  const runs = Number(process.env['PERF_RUNS'] ?? budgets.runs);

  const result = classify({
    lhrs: lhrs?.length ? lhrs : null,
    expectedRuns: pages * runs,
    assertions: read<AssertionLike[]>('.lighthouseci/assertion-results.json'),
    scroll: read<ScrollLike>('scroll.json'),
  });
  writeFileSync('verdict.json', JSON.stringify(result, null, 2));
  const label = {
    ok: 'within budget',
    miss: 'OVER BUDGET',
    inconclusive: 'INCONCLUSIVE (could not measure)',
  };
  console.log(`Verdict: ${label[result.verdict]}`);
  for (const r of result.reasons) console.log(`- ${r}`);
  process.exitCode = EXIT[result.verdict];
} catch (error) {
  console.error(`Verdict: INCONCLUSIVE (the verdict itself failed: ${String(error)})`);
  process.exitCode = EXIT.inconclusive;
}
