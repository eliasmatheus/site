import { describe, expect, it } from 'vitest';
import { alertLines, type AlertInput } from './alert-rules';

const run = (extra: Partial<AlertInput> = {}): AlertInput => ({
  live: 'success',
  measure: 'success',
  verdict: 'ok',
  record: 'success',
  rollback: 'skipped',
  action: '',
  missedTrigger: false,
  force: false,
  ...extra,
});

describe('alertLines', () => {
  it('stays quiet when the landing is within budget', () => {
    expect(alertLines(run())).toEqual([]);
  });

  it('stays quiet when the hourly check measured a deployment no deploy event did', () => {
    // Issue #102: Vercel's event never arrives, so this is every deploy.
    expect(alertLines(run({ missedTrigger: true }))).toEqual([]);
  });

  it('alerts on a miss, and says whether production was rolled back', () => {
    const lines = alertLines(
      run({ verdict: 'miss', rollback: 'success', action: 'would-roll-back' }),
    );
    expect(lines).toEqual([
      'Over budget twice in a row. **Not rolled back** (dry run: PERF_ROLLBACK is not on).',
    ]);
    expect(
      alertLines(run({ verdict: 'miss', rollback: 'success', action: 'rolled-back' })),
    ).toEqual(['Over budget twice in a row. **Production was rolled back.**']);
  });

  it('alerts on a miss whose rollback step failed', () => {
    expect(alertLines(run({ verdict: 'miss', rollback: 'failure' }))[0]).toContain(
      '**The rollback step failed**',
    );
  });

  it('alerts on a miss caught by the hourly check, with the missed event as context', () => {
    const lines = alertLines(
      run({ verdict: 'miss', rollback: 'success', action: 'skipped', missedTrigger: true }),
    );
    expect(lines).toEqual([
      'Over budget twice in a row. **Not rolled back** (see why below).',
      'No deploy event measured this deployment; the hourly check did.',
    ]);
  });

  it('alerts on a miss whose rollback was requested but not confirmed', () => {
    expect(
      alertLines(run({ verdict: 'miss', rollback: 'success', action: 'rollback-unconfirmed' })),
    ).toEqual(['Over budget twice in a row. A rollback was requested but not confirmed.']);
  });

  it('fails closed: a finished measurement without an ok verdict alerts', () => {
    for (const verdict of ['', 'garbage']) {
      const lines = alertLines(run({ verdict }));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain('**The measurement gave no usable verdict**');
    }
  });

  it('does not say nothing was rolled back when the measurement broke after a miss', () => {
    const lines = alertLines(
      run({ measure: 'failure', verdict: 'miss', rollback: 'success', action: 'rolled-back' }),
    );
    expect(lines).toEqual([
      '**The measurement job failed** after its verdict.',
      'Over budget twice in a row. **Production was rolled back.**',
    ]);
  });

  it('alerts when the landing could not be measured', () => {
    expect(alertLines(run({ verdict: 'inconclusive' }))[0]).toContain('**Could not measure**');
  });

  it('alerts when a job failed, was cancelled or timed out', () => {
    const noMeasure = { measure: 'skipped', verdict: '', record: '' };
    expect(alertLines(run({ live: 'failure', ...noMeasure }))[0]).toContain(
      '**The check failed before measuring**',
    );
    expect(alertLines(run({ live: 'cancelled', ...noMeasure }))[0]).toContain(
      '**The run was cancelled',
    );
    expect(alertLines(run({ measure: 'failure', verdict: '', record: '' }))[0]).toContain(
      '**The measurement job failed**. Nothing was rolled back.',
    );
    expect(alertLines(run({ measure: 'cancelled', verdict: '', record: '' }))[0]).toContain(
      '**The measurement was cancelled',
    );
  });

  it('alerts when recording a measurement within budget failed', () => {
    expect(alertLines(run({ record: 'failure' }))).toEqual([
      'Recording the measurement on the commit failed (GitHub statuses API), so the history misses this run.',
    ]);
  });

  it('never alerts on a forced test run', () => {
    expect(alertLines(run({ force: true, verdict: 'miss', rollback: 'success' }))).toEqual([]);
  });
});
