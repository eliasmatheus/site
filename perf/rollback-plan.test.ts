import { describe, expect, it } from 'vitest';
import { MAX_AGE_MS, planRollback, type Deployment } from './rollback-plan';

const now = Date.UTC(2026, 11, 2, 12);
const minutesAgo = (m: number): number => now - m * 60_000;
const dpl = (id: string, created: number, extra: Partial<Deployment> = {}): Deployment => ({
  id,
  url: `${id}.vercel.app`,
  created,
  state: 'READY',
  isRollbackCandidate: true,
  ...extra,
});

describe('planRollback', () => {
  const live = dpl('new', minutesAgo(5));
  const before = dpl('before', minutesAgo(60));
  const older = dpl('older', minutesAgo(600));

  it('rolls a fresh deploy back to the production deployment right before it', () => {
    expect(planRollback(live, 'new', [older, live, before], now)).toEqual({
      action: 'rollback',
      from: live,
      to: before,
    });
  });

  it('leaves production alone when another deploy went live during the measurement', () => {
    const plan = planRollback(dpl('newer', minutesAgo(1)), 'new', [live, before], now);
    expect(plan.action).toBe('skip');
  });

  it('does not roll back an old deployment that is live again (after a rollback or a promote)', () => {
    const oldLive = dpl('before', now - MAX_AGE_MS - 1);
    expect(planRollback(oldLive, 'before', [older, oldLive], now).action).toBe('skip');
  });

  it('does not roll back again while an earlier rollback is in place', () => {
    // Our rollback put 'before' live; its promoted event measures it while 'new' still exists.
    const plan = planRollback(before, 'before', [live, before, older], now);
    expect(plan).toMatchObject({
      action: 'skip',
      reason: 'new is newer than the live deployment, so a rollback is already in place',
    });
  });

  it('skips failed and unfinished builds when looking for the target', () => {
    const failed = dpl('failed', minutesAgo(30), { state: 'ERROR' });
    const building = dpl('building', minutesAgo(1), { state: 'BUILDING' });
    const plan = planRollback(live, 'new', [building, failed, before], now);
    expect(plan).toMatchObject({ action: 'rollback', to: { id: 'before' } });
  });

  it('does nothing when there is no earlier deployment, or it cannot be a rollback target', () => {
    expect(planRollback(live, 'new', [live], now).action).toBe('skip');
    const stale = dpl('before', minutesAgo(60), { isRollbackCandidate: false });
    expect(planRollback(live, 'new', [stale], now).action).toBe('skip');
  });
});
