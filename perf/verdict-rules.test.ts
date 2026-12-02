import { describe, expect, it } from 'vitest';
import { classify, type LhrLike } from './verdict-rules';

const good = (url = 'https://www.example.com/'): LhrLike => ({
  requestedUrl: url,
  finalDisplayedUrl: url,
  categories: { performance: { score: 1 } },
  audits: { 'http-status-code': { score: 1 } },
});
const runs = (lhr: LhrLike, n = 5): LhrLike[] => Array.from({ length: n }, () => lhr);
const passed = [{ level: 'error', passed: true, auditId: 'largest-contentful-paint' }];

describe('classify', () => {
  it('is ok when every run loaded and every budget passed', () => {
    const r = classify({
      lhrs: runs(good()),
      expectedRuns: 5,
      assertions: passed,
      scroll: { failures: [] },
    });
    expect(r).toEqual({ verdict: 'ok', reasons: [] });
  });

  it('is a miss only when the landing loaded and a landing budget failed', () => {
    const r = classify({
      lhrs: runs(good()),
      expectedRuns: 5,
      assertions: [
        {
          level: 'error',
          passed: false,
          auditId: 'total-blocking-time',
          url: '/',
          actual: 255,
          expected: 150,
        },
        { level: 'warn', passed: false, auditId: 'largest-contentful-paint', url: '/journey/' },
      ],
      scroll: { failures: ['long frames 84.0% > 10%'] },
    });
    expect(r.verdict).toBe('miss');
    expect(r.reasons).toHaveLength(2);
  });

  it('is inconclusive when the edge answers with an error page (5xx, bot challenge)', () => {
    const challenge: LhrLike = { ...good(), audits: { 'http-status-code': { score: 0 } } };
    const r = classify({
      lhrs: runs(challenge),
      expectedRuns: 5,
      // The error page "fails" budgets too, but that must not count.
      assertions: [{ level: 'error', passed: false, auditId: 'categories:performance' }],
      scroll: { failures: [] },
    });
    expect(r.verdict).toBe('inconclusive');
  });

  it('is inconclusive when Lighthouse could not load the page or did not finish', () => {
    const failed: LhrLike = { ...good(), runtimeError: { code: 'ERRORED_DOCUMENT_REQUEST' } };
    expect(
      classify({ lhrs: runs(failed), expectedRuns: 5, assertions: passed, scroll: {} }).verdict,
    ).toBe('inconclusive');
    expect(classify({ lhrs: null, expectedRuns: 5, assertions: null, scroll: {} }).verdict).toBe(
      'inconclusive',
    );
    expect(
      classify({ lhrs: runs(good(), 3), expectedRuns: 5, assertions: passed, scroll: {} }).verdict,
    ).toBe('inconclusive');
  });

  it('is inconclusive when the page ended on another host', () => {
    const moved: LhrLike = { ...good(), finalDisplayedUrl: 'https://vercel.com/challenge' };
    expect(
      classify({ lhrs: runs(moved), expectedRuns: 5, assertions: passed, scroll: {} }).verdict,
    ).toBe('inconclusive');
  });

  it('is inconclusive when the scroll check could not measure', () => {
    const r = classify({
      lhrs: runs(good()),
      expectedRuns: 5,
      assertions: passed,
      scroll: { error: 'The landing has no #door' },
    });
    expect(r.verdict).toBe('inconclusive');
    expect(
      classify({ lhrs: runs(good()), expectedRuns: 5, assertions: passed, scroll: null }).verdict,
    ).toBe('inconclusive');
  });
});
