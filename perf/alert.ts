// Decides whether a run of .github/workflows/production-perf.yml raises the production alert,
// with the rules in perf/alert-rules.ts.
//
//   node perf/alert.ts --out alert-lines.md
//
// Reads LIVE_RESULT, MEASURE_RESULT, VERDICT, RECORD, ROLLBACK, ACTION, MISSED and FORCE from
// the environment. Writes `alert=true|false` to GITHUB_OUTPUT and, when true, the alert's
// lines as a Markdown list to --out. Needs no token and writes nothing else, so it runs the
// same way on a laptop: set the variables and read what it prints.
import { appendFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { alertLines } from './alert-rules.ts';

const { values } = parseArgs({ options: { out: { type: 'string', default: 'alert-lines.md' } } });
const env = (name: string): string => process.env[name] ?? '';

const lines = alertLines({
  live: env('LIVE_RESULT'),
  measure: env('MEASURE_RESULT'),
  verdict: env('VERDICT'),
  record: env('RECORD'),
  rollback: env('ROLLBACK'),
  action: env('ACTION'),
  missedTrigger: env('MISSED') === 'true',
  force: env('FORCE') === 'true',
});

const alert = lines.length > 0;
if (alert) writeFileSync(values.out, lines.map((l) => `- ${l}\n`).join(''));
if (process.env['GITHUB_OUTPUT']) appendFileSync(process.env['GITHUB_OUTPUT'], `alert=${alert}\n`);
console.log(alert ? `Alert:\n${lines.map((l) => `- ${l}`).join('\n')}` : 'No alert.');
