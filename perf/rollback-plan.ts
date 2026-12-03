// What to do after the live landing missed its budget: roll production back, or leave it.
// Pure, so the rules are tested (rollback-plan.test.ts); perf/rollback.ts does the API calls.
//
// The history comes from the checks this workflow records on GitHub: every time the landing
// is measured on production, the deployment serving it gets a commit status saying whether
// it was within budget. So "verified within budget" also means "was really live in
// production", and a deployment that was ever over budget is known bad.

export interface Deployment {
  id: string;
  url: string;
  /** Creation time, ms since the epoch. */
  created: number;
  state?: string;
  sha?: string;
}

/** One recorded measurement of a deployment while it served production. */
export interface Verification {
  deploymentId: string;
  ok: boolean;
  /** When it was recorded, ms since the epoch. */
  at: number;
}

export type Plan =
  { action: 'rollback'; from: Deployment; to: Deployment } | { action: 'skip'; reason: string };

/** The last recorded verdict of each deployment, and when. */
export function latestVerdicts(history: readonly Verification[]): Map<string, Verification> {
  const latest = new Map<string, Verification>();
  for (const v of history) {
    const seen = latest.get(v.deploymentId);
    if (!seen || v.at > seen.at) latest.set(v.deploymentId, v);
  }
  return latest;
}

/**
 * @param live       the deployment serving the production domain right now
 * @param measuredId the deployment that was live when the landing was measured
 * @param production recent production deployments, any order
 * @param history    recorded measurements (commit statuses), any order
 */
export function planRollback(
  live: Deployment,
  measuredId: string,
  production: readonly Deployment[],
  history: readonly Verification[],
): Plan {
  // Another deployment went live while we measured: its own run decides about it.
  if (live.id !== measuredId) {
    return { action: 'skip', reason: `production moved on to ${live.id} during the measurement` };
  }
  // A deployment that was within budget on production before did not bring the regression:
  // something else did (Vercel, the network). Rolling it back would only walk production back.
  // This also keeps a rollback from cascading: the deployment it goes back to is known good.
  if (history.some((v) => v.deploymentId === live.id && v.ok)) {
    return {
      action: 'skip',
      reason: `${live.id} was within budget on production before, so this deploy is not the cause`,
    };
  }
  // The target is the deployment most recently verified within budget on production, whose
  // last verdict is still good. Never one that was over budget, and never one that was not
  // live (built during a rollback but never promoted, so never measured).
  const latest = latestVerdicts(history);
  const ready = new Map(
    production.filter((d) => (d.state ?? 'READY') === 'READY').map((d) => [d.id, d]),
  );
  const target = [...latest.values()]
    .filter((v) => v.ok && v.deploymentId !== live.id && ready.has(v.deploymentId))
    .sort((a, b) => b.at - a.at)[0];
  const to = target && ready.get(target.deploymentId);
  if (!to) {
    return {
      action: 'skip',
      reason:
        'no other recent production deployment was verified within budget, so there is nothing safe to go back to',
    };
  }
  return { action: 'rollback', from: live, to };
}
