// What to do after the live landing missed its budget: roll production back, or leave it.
// Pure, so the rules are tested (rollback-plan.test.ts); perf/rollback.ts does the API calls.

export interface Deployment {
  id: string;
  url: string;
  /** Creation time, ms since the epoch. */
  created: number;
  state?: string;
  /** Vercel marks the production deployments an Instant Rollback can go back to. */
  isRollbackCandidate?: boolean;
  sha?: string;
}

export type Plan =
  { action: 'rollback'; from: Deployment; to: Deployment } | { action: 'skip'; reason: string };

/** Only a deployment that just went live is rolled back automatically. */
export const MAX_AGE_MS = 3 * 60 * 60 * 1000;

/**
 * @param live       the deployment serving the production domain right now
 * @param measuredId the deployment that was live when the landing was measured
 * @param production recent production deployments, any order
 */
export function planRollback(
  live: Deployment,
  measuredId: string,
  production: readonly Deployment[],
  now: number,
): Plan {
  // Another deployment went live while we measured: its own run decides about it.
  if (live.id !== measuredId) {
    return { action: 'skip', reason: `production moved on to ${live.id} during the measurement` };
  }
  // An old deployment that is live again was put there on purpose (a rollback or a promote).
  // Rolling it back too would walk production back one deployment at a time.
  if (now - live.created > MAX_AGE_MS) {
    return {
      action: 'skip',
      reason: `${live.id} was created more than ${MAX_AGE_MS / 3_600_000} h ago, so it is not a fresh deploy`,
    };
  }
  const ready = production.filter((d) => (d.state ?? 'READY') === 'READY');
  // A newer deployment exists but an older one is live: a rollback is already in place (maybe
  // ours, whose own promoted event started this run). Never roll back twice in a row.
  const newer = ready.find((d) => d.id !== live.id && d.created > live.created);
  if (newer) {
    return {
      action: 'skip',
      reason: `${newer.id} is newer than the live deployment, so a rollback is already in place`,
    };
  }
  // On the Hobby plan Instant Rollback only goes to the production deployment right before.
  const previous = ready
    .filter((d) => d.id !== live.id && d.created < live.created)
    .sort((a, b) => b.created - a.created)[0];
  if (!previous) return { action: 'skip', reason: 'there is no earlier production deployment' };
  if (previous.isRollbackCandidate === false) {
    return { action: 'skip', reason: `${previous.id} is not a rollback candidate` };
  }
  return { action: 'rollback', from: live, to: previous };
}
