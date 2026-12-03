import { describe, expect, it } from 'vitest';
import { latestVerdicts, planRollback, type Deployment, type Verification } from './rollback-plan';

const t = (minutes: number): number => Date.UTC(2026, 11, 2, 12) + minutes * 60_000;
const dpl = (id: string, created: number, extra: Partial<Deployment> = {}): Deployment => ({
  id,
  url: `${id}.vercel.app`,
  created,
  state: 'READY',
  ...extra,
});
const ok = (id: string, at: number): Verification => ({ deploymentId: id, ok: true, at });
const miss = (id: string, at: number): Verification => ({ deploymentId: id, ok: false, at });

describe('planRollback', () => {
  const g = dpl('good', t(0));
  const b = dpl('bad', t(60));

  it('rolls a fresh bad deploy back to the deployment verified within budget before it', () => {
    const plan = planRollback(b, 'bad', [g, b], [ok('good', t(5)), miss('bad', t(65))]);
    expect(plan).toEqual({ action: 'rollback', from: b, to: g });
  });

  it('after a rollback, skips deploys that were never live and the known bad one', () => {
    // good live -> bad goes live, misses, production rolls back to good (auto-assign is off).
    // f1 is built but never goes live. Elias promotes f2, which also misses.
    const f1 = dpl('f1', t(120));
    const f2 = dpl('f2', t(130));
    const history = [ok('good', t(5)), miss('bad', t(65)), miss('f2', t(140))];
    const plan = planRollback(f2, 'f2', [f2, f1, b, g], history);
    expect(plan).toMatchObject({ action: 'rollback', to: { id: 'good' } });
  });

  it('goes back to the most recently verified deployment, not the newest by creation', () => {
    const h = dpl('h', t(30));
    const plan = planRollback(
      b,
      'bad',
      [g, h, b],
      [ok('h', t(10)), ok('good', t(50)), miss('bad', t(65))],
    );
    expect(plan).toMatchObject({ action: 'rollback', to: { id: 'good' } });
  });

  it('never goes back to a deployment whose last verdict was over budget', () => {
    const plan = planRollback(
      b,
      'bad',
      [g, b],
      [ok('good', t(5)), miss('good', t(30)), miss('bad', t(65))],
    );
    expect(plan.action).toBe('skip');
  });

  it('leaves production alone when another deploy went live during the measurement', () => {
    const plan = planRollback(dpl('newer', t(70)), 'bad', [g, b], [ok('good', t(5))]);
    expect(plan.action).toBe('skip');
  });

  it('does not roll back a deployment that was within budget on production before', () => {
    // After our rollback, good is live again. If it misses now, the cause is not this deploy,
    // and rolling it back too would cascade.
    const plan = planRollback(
      g,
      'good',
      [g, b],
      [ok('good', t(5)), miss('bad', t(65)), miss('good', t(90))],
    );
    expect(plan).toMatchObject({
      action: 'skip',
      reason: expect.stringContaining('within budget'),
    });
  });

  it('protects a fix promoted late, even when newer builds exist and it is hours old', () => {
    const fix = dpl('fix', t(100));
    const later = dpl('later', t(200));
    const plan = planRollback(
      fix,
      'fix',
      [later, fix, b, g],
      [ok('good', t(5)), miss('bad', t(65)), miss('fix', t(900))],
    );
    expect(plan).toMatchObject({ action: 'rollback', to: { id: 'good' } });
  });

  it('does nothing without a verified deployment to go back to, or when it is not ready', () => {
    expect(planRollback(b, 'bad', [g, b], [miss('bad', t(65))]).action).toBe('skip');
    const gone = dpl('good', t(0), { state: 'ERROR' });
    expect(planRollback(b, 'bad', [gone, b], [ok('good', t(5))]).action).toBe('skip');
  });
});

describe('latestVerdicts', () => {
  it('keeps the newest verdict of each deployment', () => {
    const latest = latestVerdicts([ok('a', t(1)), miss('a', t(3)), ok('a', t(2)), ok('b', t(1))]);
    expect(latest.get('a')).toEqual(miss('a', t(3)));
    expect(latest.get('b')?.ok).toBe(true);
  });
});
