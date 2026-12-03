// Production side of the landing's performance gate (.github/workflows/production-perf.yml).
//
//   node perf/rollback.ts live [--payload-url <url>] [--refresh]
//     The deployment serving the production domain, and what is known about it. Writes to
//     GITHUB_OUTPUT: id, url, sha, verdict (ok | miss | none: its last recorded measurement)
//     and payload (match | other | none: whether the triggering event was about it).
//     --refresh records "still within budget" again when a deployment verified before is
//     live again (after a rollback or a promote), so the history knows it was the last one live.
//   node perf/rollback.ts record --id <deployment id> --sha <sha> --verdict ok|miss|inconclusive
//     Records a measurement as a commit status ("Production performance") on the deployed commit.
//   node perf/rollback.ts rollback --measured <deployment id> --report rollback.md [--dry-run]
//     The landing missed its budget while <deployment id> was live: plan with
//     perf/rollback-plan.ts, roll production back with Instant Rollback, wait until the domain
//     serves the target, and write a Markdown report. --dry-run does every read, no write.
//
// Env: VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID, PERF_DOMAIN, GITHUB_TOKEN,
// GITHUB_REPOSITORY. PERF_FIXTURE=<file.json> replaces both APIs with recorded answers
// ({ live, production, history }) and never writes, for a dry run without tokens.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  latestVerdicts,
  planRollback,
  type Deployment,
  type Verification,
} from './rollback-plan.ts';

const VERCEL = 'https://api.vercel.com';
const CONTEXT = 'Production performance';
const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

interface Fixture {
  live: Deployment;
  production: Deployment[];
  history: Verification[];
}
const fixture: Fixture | null = process.env['PERF_FIXTURE']
  ? (JSON.parse(readFileSync(process.env['PERF_FIXTURE'], 'utf8')) as Fixture)
  : null;

async function call(url: URL, token: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });
  const text = await res.text();
  // The body, never the headers: the token stays out of the log.
  if (!res.ok) {
    throw new Error(
      `${init.method ?? 'GET'} ${url.host}${url.pathname} failed: ${res.status} ${text}`,
    );
  }
  return text ? JSON.parse(text) : null;
}

const vercel = (path: string, init?: RequestInit): Promise<unknown> => {
  const url = new URL(path, VERCEL);
  url.searchParams.set('teamId', env('VERCEL_TEAM_ID'));
  return call(url, env('VERCEL_TOKEN'), init);
};
const github = (path: string, init?: RequestInit): Promise<unknown> =>
  call(
    new URL(`/repos/${env('GITHUB_REPOSITORY')}${path}`, 'https://api.github.com'),
    env('GITHUB_TOKEN'),
    init,
  );

interface ApiDeployment {
  id?: string;
  uid?: string;
  url: string;
  createdAt?: number;
  created?: number;
  state?: string;
  readyState?: string;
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
    ...(sha ? { sha } : {}),
  };
}

/** The deployment the production domain serves right now. */
async function live(): Promise<Deployment> {
  if (fixture) return fixture.live;
  return toDeployment((await vercel(`/v13/deployments/${env('PERF_DOMAIN')}`)) as ApiDeployment);
}

async function production(): Promise<Deployment[]> {
  if (fixture) return fixture.production;
  const q = new URLSearchParams({
    projectId: env('VERCEL_PROJECT_ID'),
    target: 'production',
    limit: '20',
  });
  const body = (await vercel(`/v6/deployments?${q}`)) as { deployments: ApiDeployment[] };
  return body.deployments.map(toDeployment);
}

type Recorded = 'ok' | 'miss' | 'inconclusive';
const STATE: Record<Recorded, string> = { ok: 'success', miss: 'failure', inconclusive: 'error' };
const WORDS: Record<Recorded, string> = {
  ok: 'within budget',
  miss: 'over budget',
  inconclusive: 'inconclusive (could not measure)',
};

/** Every measurement recorded on these commits, inconclusive ones included. */
async function recorded(
  deployments: readonly Deployment[],
): Promise<{ deploymentId: string; verdict: Recorded; at: number }[]> {
  const ids = new Set(deployments.map((d) => d.id));
  const shas = [...new Set(deployments.map((d) => d.sha).filter((s): s is string => !!s))];
  const out: { deploymentId: string; verdict: Recorded; at: number }[] = [];
  for (const sha of shas) {
    const statuses = (await github(`/commits/${sha}/statuses?per_page=100`)) as {
      context: string;
      state: string;
      description: string | null;
      created_at: string;
    }[];
    for (const s of statuses) {
      const id = s.description?.split(' ')[0] ?? '';
      const verdict = (Object.keys(STATE) as Recorded[]).find((v) => STATE[v] === s.state);
      if (s.context !== CONTEXT || !ids.has(id) || !verdict) continue;
      out.push({ deploymentId: id, verdict, at: Date.parse(s.created_at) });
    }
  }
  return out;
}

/** Conclusive measurements only: the rollback history. Inconclusive ones say nothing. */
async function history(deployments: readonly Deployment[]): Promise<Verification[]> {
  if (fixture) return fixture.history;
  return (await recorded(deployments))
    .filter((r) => r.verdict !== 'inconclusive')
    .map((r) => ({ deploymentId: r.deploymentId, ok: r.verdict === 'ok', at: r.at }));
}

async function record(id: string, sha: string, verdict: Recorded, note = ''): Promise<void> {
  // The event goes in too, so the history shows whether the deploy event or the hourly check measured it.
  const via = process.env['GITHUB_EVENT_NAME'] ? ` (${process.env['GITHUB_EVENT_NAME']})` : '';
  const description = `${id} ${WORDS[verdict]}${note}${via}`;
  if (fixture) {
    console.log(`(fixture) would record "${description}" on ${sha}`);
    return;
  }
  const run = process.env['GITHUB_RUN_ID']
    ? `${process.env['GITHUB_SERVER_URL']}/${env('GITHUB_REPOSITORY')}/actions/runs/${process.env['GITHUB_RUN_ID']}`
    : undefined;
  await github(`/statuses/${sha}`, {
    method: 'POST',
    body: JSON.stringify({
      state: STATE[verdict],
      context: CONTEXT,
      description: description.slice(0, 140),
      ...(run ? { target_url: run } : {}),
    }),
  });
  console.log(`Recorded "${description}" on ${sha.slice(0, 7)}.`);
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
  `\`${d.id}\` (${d.sha ? `commit ${d.sha.slice(0, 7)}, ` : ''}created ${new Date(d.created).toISOString()})`;

const hostOf = (url: string): string => url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');

async function showLive(payloadUrl: string | undefined, refresh: boolean): Promise<void> {
  const d = await live();
  const all = await production();
  const known = all.some((p) => p.id === d.id) ? all : [d, ...all];
  const latest = latestVerdicts(await history(known));
  const own = latest.get(d.id);
  // The newest record of the live deployment, inconclusive included: an inconclusive one
  // means an event did run, and the next try waits (see production-perf.yml).
  const mine = fixture
    ? own && { verdict: own.ok ? 'ok' : 'miss', at: own.at }
    : (await recorded([d])).sort((a, b) => b.at - a.at)[0];
  const verdict = mine?.verdict ?? 'none';
  const payload = !payloadUrl ? 'none' : hostOf(payloadUrl) === hostOf(d.url) ? 'match' : 'other';
  output('id', d.id);
  output('url', d.url);
  output('sha', d.sha ?? '');
  output('created', String(d.created));
  output('verdict', verdict);
  output('verdict_at', String(mine?.at ?? 0));
  output('payload', payload);
  output('history', String(latest.size));
  console.log(`Live on ${process.env['PERF_DOMAIN'] ?? 'production'}: ${describe(d)}.`);
  console.log(`Last recorded measurement: ${verdict}. Triggering event: ${payload}.`);

  // Live again after a rollback or a promote: refresh its record so it counts as the last
  // deployment that was live (the rollback target), without measuring it again.
  const newestOk = [...latest.values()].filter((v) => v.ok).sort((a, b) => b.at - a.at)[0];
  if (refresh && own?.ok && newestOk && newestOk.deploymentId !== d.id && d.sha) {
    await record(d.id, d.sha, 'ok', ', live again');
  }
}

async function rollback(measured: string, report: string, dryRun: boolean): Promise<void> {
  const now = await live();
  const all = await production();
  const plan = planRollback(now, measured, all, await history(all));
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
        `Dry run, production was **not** rolled back. It would go from ${describe(plan.from)} to ${describe(plan.to)}, ` +
          'the deployment most recently measured within budget on production.',
        '',
        `Call it would make: \`POST ${VERCEL}${path}\``,
      );
    } else {
      await vercel(path, { method: 'POST' });
      const ok = await waitUntilLive(plan.to.id);
      action = ok ? 'rolled-back' : 'rollback-unconfirmed';
      lines.push(
        `Production was rolled back from ${describe(plan.from)} to ${describe(plan.to)}.`,
        ok
          ? 'The domain serves that deployment again.'
          : 'The rollback was requested, but the domain did not serve that deployment within 2 minutes. Check the Vercel dashboard.',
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
      'payload-url': { type: 'string' },
      refresh: { type: 'boolean', default: false },
      id: { type: 'string' },
      sha: { type: 'string' },
      verdict: { type: 'string' },
    },
  });
  const command = positionals[0];
  if (command === 'live') {
    await showLive(values['payload-url'] || undefined, values.refresh);
  } else if (command === 'record') {
    const { id, sha, verdict } = values;
    if (!id || !sha || (verdict !== 'ok' && verdict !== 'miss' && verdict !== 'inconclusive')) {
      throw new Error('record needs --id, --sha and --verdict ok|miss|inconclusive');
    }
    await record(id, sha, verdict);
  } else if (command === 'rollback') {
    if (!values.measured) throw new Error('--measured <deployment id> is required');
    await rollback(values.measured, values.report, values['dry-run']);
  } else {
    throw new Error(
      'usage: node perf/rollback.ts live | record | rollback (see the top of the file)',
    );
  }
}

await main();
