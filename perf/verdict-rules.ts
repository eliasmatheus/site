// Turns one measurement into a verdict. A measurement that did not really see the landing
// (the page failed to load, an error or bot-challenge page came back, the scroll did not move)
// is inconclusive, never a miss: only a miss can lead to a rollback.
// Pure, tested in verdict-rules.test.ts; perf/verdict.ts reads the files.

export type Verdict = 'ok' | 'miss' | 'inconclusive';

/** The parts of a Lighthouse result this needs. */
export interface LhrLike {
  requestedUrl?: string;
  finalDisplayedUrl?: string;
  runtimeError?: { code?: string; message?: string };
  categories?: { performance?: { score: number | null } };
  audits?: Record<string, { score?: number | null } | undefined>;
}

export interface AssertionLike {
  level: string;
  passed: boolean;
  auditId?: string;
  url?: string;
  actual?: number;
  expected?: number;
}

export interface ScrollLike {
  error?: string;
  failures?: string[];
}

export interface Inputs {
  /** Every Lighthouse run, or null when collecting failed before writing any. */
  lhrs: LhrLike[] | null;
  /** How many runs were expected (pages x runs). */
  expectedRuns: number;
  /** LHCI's assertion results, or null when the assertions did not run. */
  assertions: AssertionLike[] | null;
  scroll: ScrollLike | null;
}

export interface Result {
  verdict: Verdict;
  reasons: string[];
}

const host = (url: string | undefined): string => {
  try {
    return url ? new URL(url).host : '';
  } catch {
    return '';
  }
};

export function classify({ lhrs, expectedRuns, assertions, scroll }: Inputs): Result {
  const broken: string[] = [];

  if (!lhrs || lhrs.length < expectedRuns) {
    broken.push(`Lighthouse finished ${lhrs?.length ?? 0} of ${expectedRuns} runs`);
  }
  for (const lhr of lhrs ?? []) {
    const url = lhr.requestedUrl ?? '?';
    if (lhr.runtimeError?.code) {
      broken.push(`Lighthouse could not load ${url}: ${lhr.runtimeError.code}`);
    } else if (lhr.audits?.['http-status-code']?.score === 0) {
      // A 4xx/5xx document: an edge error or a bot challenge, not the landing.
      broken.push(`${url} answered with an error status`);
    } else if (
      host(lhr.finalDisplayedUrl) &&
      host(lhr.finalDisplayedUrl) !== host(lhr.requestedUrl)
    ) {
      broken.push(`${url} ended on another host (${lhr.finalDisplayedUrl})`);
    } else if (lhr.categories?.performance?.score == null) {
      broken.push(`Lighthouse gave ${url} no performance score`);
    }
  }
  if (!assertions) broken.push('the Lighthouse assertions did not run');
  if (!scroll) broken.push('the scroll check wrote no result');
  else if (scroll.error) broken.push(`the scroll check could not measure: ${scroll.error}`);

  // Anything broken makes the whole measurement inconclusive, even if some budgets failed:
  // numbers from a page that did not load are not the landing's numbers.
  if (broken.length) return { verdict: 'inconclusive', reasons: [...new Set(broken)] };

  const misses = [
    ...(assertions ?? [])
      .filter((a) => a.level === 'error' && !a.passed)
      .map(
        (a) =>
          `${a.auditId ?? 'audit'} on ${a.url ?? '?'}: ${a.actual ?? '?'} (budget ${a.expected ?? '?'})`,
      ),
    ...(scroll?.failures ?? []).map((f) => `scroll: ${f}`),
  ];
  return misses.length ? { verdict: 'miss', reasons: misses } : { verdict: 'ok', reasons: [] };
}

/** measure.sh's exit code for each verdict. */
export const EXIT: Record<Verdict, number> = { ok: 0, miss: 1, inconclusive: 2 };
