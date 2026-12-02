// Production side of the landing's performance gate (.github/workflows/production-perf.yml).
//
//   node perf/rollback.ts live
//     Prints the deployment serving the production domain (and writes `id` to GITHUB_OUTPUT).
//   node perf/rollback.ts rollback --measured <deployment id> --report report.md [--dry-run]
//     The landing missed its budget while <deployment id> was live: roll production back to
//     the deployment right before it with Instant Rollback, wait until the domain serves it,
//     and write a Markdown report. --dry-run does every read and prints the call it would make.
//
// Env: VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID, PERF_DOMAIN.
// PERF_FIXTURE=<file.json> replaces the Vercel API with recorded answers ({ live, production }),
// for a dry run without a token.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { planRollback, type Deployment } from './rollback-plan.ts';

const API = 'https://api.vercel.com';
const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

interface Fixture {
  live: Deployment;
  production: Deployment[];
}
const fixture: Fixture | null = process.env['PERF_FIXTURE']
  ? (JSON.parse(readFileSync(process.env['PERF_FIXTURE'], 'utf8')) as Fixture)
  : null;

async function vercel(path: string, init: RequestInit = {}): Promise<unknown> {
  const url = new URL(path, API);
  url.searchParams.set('teamId', env('VERCEL_TEAM_ID'));
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${env('VERCEL_TOKEN')}`, 'Content-Type': 'application/json' },
  });
  const text = await res.text();
  if (!res.ok)
    throw new Error(`${init.method ?? 'GET'} ${url.pathname} failed: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

interface ApiDeployment {
  id?: string;
  uid?: string;
  url: string;
  createdAt?: number;
  created?: number;
  state?: string;
  readyState?: string;
  isRollbackCandidate?: boolean;
  meta?: { githubCommitSha?: string };
}

function toDeployment(d: ApiDeployment): Deployment {
  const sha = d.meta?.githubCommitSha;
  const state = d.readyState ?? d.state;
  return {
    id: d.id ?? d.uid ?? '',
    url: d.url,
    created: d.createdAt ?? d.created ?? 0,
    ...(state ? { state } : {}),
    ...(d.isRollbackCandidate === undefined ? {} : { isRollbackCandidate: d.isRollbackCandidate }),
    ...(sha ? { sha } : {}),
  };
}

/** The deployment the production domain serves right now. */
async function live(): Promise<Deployment> {
  if (fixture) return fixture.live;
  const domain = env('PERF_DOMAIN');
  return toDeployment((await vercel(`/v13/deployments/${domain}`)) as ApiDeployment);
}

async function production(): Promise<Deployment[]> {
  if (fixture) return fixture.production;
  const q = new URLSearchParams({
    projectId: env('VERCEL_PROJECT_ID'),
    target: 'production',
    limit: '10',
  });
  const body = (await vercel(`/v6/deployments?${q}`)) as { deployments: ApiDeployment[] };
  return body.deployments.map(toDeployment);
}

function output(key: string, value: string): void {
  if (process.env['GITHUB_OUTPUT'])
    appendFileSync(process.env['GITHUB_OUTPUT'], `${key}=${value}\n`);
}

async function waitUntilLive(id: string): Promise<boolean> {
  for (let i = 0; i < 24; i++) {
    if ((await live()).id === id) return true;
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}

const describe = (d: Deployment): string =>
  `\`${d.id}\` (${d.sha ? `commit ${d.sha.slice(0, 7)}, ` : ''}${new Date(d.created).toISOString()})`;

async function rollback(measured: string, report: string, dryRun: boolean): Promise<void> {
  const [now, all] = [await live(), await production()];
  const plan = planRollback(now, measured, all, Date.now());
  const lines: string[] = [];
  let action: string;

  if (plan.action === 'skip') {
    action = 'skipped';
    lines.push(`Production was **not** rolled back: ${plan.reason}.`);
  } else {
    const path = `/v1/projects/${env('VERCEL_PROJECT_ID')}/rollback/${plan.to.id}`;
    if (dryRun) {
      action = 'would-roll-back';
      lines.push(
        `Dry run: production would roll back from ${describe(plan.from)} to ${describe(plan.to)}.`,
        '',
        `Call it would make: \`POST ${API}${path}\``,
      );
    } else {
      await vercel(path, { method: 'POST' });
      const ok = await waitUntilLive(plan.to.id);
      action = ok ? 'rolled-back' : 'rollback-unconfirmed';
      lines.push(
        `Production was rolled back from ${describe(plan.from)} to ${describe(plan.to)}.`,
        ok
          ? 'The domain serves the earlier deployment again.'
          : 'The rollback was requested, but the domain did not serve the earlier deployment within 2 minutes. Check the Vercel dashboard.',
        '',
        'While a rollback is in place, Vercel does not put new production deployments live on its own. ' +
          'Fix the regression, then promote the fixed deployment (Vercel dashboard, "Promote", or `vercel promote <url>`), ' +
          'which also turns automatic production deploys back on.',
      );
    }
  }
  writeFileSync(report, lines.join('\n') + '\n');
  output('action', action);
  console.log(lines.join('\n'));
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      measured: { type: 'string' },
      report: { type: 'string', default: 'rollback.md' },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  const command = positionals[0];
  if (command === 'live') {
    const d = await live();
    output('id', d.id);
    output('url', d.url);
    console.log(`Live on ${process.env['PERF_DOMAIN'] ?? 'production'}: ${describe(d)}`);
  } else if (command === 'rollback') {
    if (!values.measured) throw new Error('--measured <deployment id> is required');
    await rollback(values.measured, values.report, values['dry-run']);
  } else {
    throw new Error(
      'usage: node perf/rollback.ts live | rollback --measured <id> [--report f] [--dry-run]',
    );
  }
}

await main();
