// When the production check opens (or comments on) the issue "Production performance alert",
// and what it says. Used by perf/alert.ts in .github/workflows/production-perf.yml.
//
// Only a problem raises the alarm: a miss, an inconclusive measurement, a failed, cancelled or
// timed out job, a failed record or rollback step. A measurement within budget never does,
// whatever triggered it: Vercel's deploy event may never arrive, and then the hourly check is
// the normal way a deployment gets measured, not news.

export interface AlertInput {
  /** Result of the `live` job: success | failure | cancelled | skipped. */
  live: string;
  /** Result of the `measure` job: success | failure | cancelled | skipped. */
  measure: string;
  /** The measurement's verdict: ok | miss | inconclusive, or '' when there is none. */
  verdict: string;
  /** Outcome of the record step: success | failure | skipped, or ''. */
  record: string;
  /** Outcome of the rollback step: success | failure | skipped, or ''. */
  rollback: string;
  /** What the rollback step did: rolled-back | rollback-unconfirmed | would-roll-back | skipped. */
  action: string;
  /** No deploy event measured the live deployment; the hourly check did. Context only. */
  missedTrigger: boolean;
  /** A forced test run (workflow_dispatch with force): never alerts. */
  force: boolean;
}

/** The lines of the alert, or none when nothing went wrong. */
export function alertLines(input: AlertInput): string[] {
  const { live, measure, verdict, record, rollback, action } = input;
  if (input.force) return [];
  // Fails closed: a measurement that finished without saying `ok` (no verdict, or one this
  // file does not know) alerts too.
  const measuredOk = measure === 'success' && verdict === 'ok';
  const broken =
    live === 'failure' ||
    live === 'cancelled' ||
    measure === 'failure' ||
    measure === 'cancelled' ||
    (measure === 'success' && !measuredOk) ||
    verdict === 'miss' ||
    verdict === 'inconclusive' ||
    record === 'failure' ||
    rollback === 'failure';
  if (!broken) return [];

  const lines: string[] = [];
  if (live === 'cancelled') {
    lines.push('**The run was cancelled or timed out** before it knew what is live.');
  } else if (live !== 'success') {
    lines.push(
      '**The check failed before measuring** (VERCEL_TOKEN missing or expired? Vercel API down?).',
    );
  }
  // The measurement can break after it gave its verdict (a miss still goes to the rollback
  // step), so "nothing was rolled back" is only said when there was no miss.
  const after = verdict === 'miss' ? ' after its verdict.' : '. Nothing was rolled back.';
  if (measure === 'cancelled') {
    lines.push(`**The measurement was cancelled or timed out**${after}`);
  } else if (measure === 'failure') {
    lines.push(`**The measurement job failed**${after}`);
  }
  if (verdict === 'miss') {
    const twice = 'Over budget twice in a row.';
    if (rollback !== 'success') {
      lines.push(`${twice} **The rollback step failed**, production was not rolled back.`);
    } else if (action === 'rolled-back') {
      lines.push(`${twice} **Production was rolled back.**`);
    } else if (action === 'rollback-unconfirmed') {
      lines.push(`${twice} A rollback was requested but not confirmed.`);
    } else if (action === 'would-roll-back') {
      lines.push(`${twice} **Not rolled back** (dry run: PERF_ROLLBACK is not on).`);
    } else {
      lines.push(`${twice} **Not rolled back** (see why below).`);
    }
  } else if (verdict === 'inconclusive') {
    lines.push(
      '**Could not measure** the landing after 4 tries. Nothing was rolled back; the next try is in 6 h.',
    );
  } else if (measure === 'success' && !measuredOk) {
    lines.push(
      `**The measurement gave no usable verdict** (\`${verdict || 'empty'}\`). Nothing was rolled back.`,
    );
  } else if (rollback === 'failure') {
    lines.push('**The rollback step failed** without a miss; see the run log.');
  }
  if (record === 'failure') {
    lines.push(
      'Recording the measurement on the commit failed (GitHub statuses API), so the history misses this run.',
    );
  }
  if (input.missedTrigger) {
    lines.push('No deploy event measured this deployment; the hourly check did.');
  }
  return lines;
}
