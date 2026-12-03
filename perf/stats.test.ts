import { describe, expect, it } from 'vitest';
import { frameStats, median, percentile, vsyncHistogram } from './stats';

describe('frame stats', () => {
  it('takes the median of odd and even counts', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  it('takes a nearest-rank percentile', () => {
    const sorted = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(percentile(sorted, 95)).toBe(19);
    expect(percentile(sorted, 100)).toBe(20);
    expect(percentile([], 95)).toBe(0);
  });

  it('counts the frames over the limit', () => {
    const stats = frameStats([17, 17, 33, 67, 17, 500, 17, 17, 17, 17], 50);
    expect(stats).toMatchObject({
      frames: 10,
      longFrames: 2,
      longFramesPct: 20,
      worstFrameMs: 500,
    });
  });

  it('groups frames by vsyncs', () => {
    expect(vsyncHistogram([16.7, 16.6, 33.4, 50.0, 50.1, 66.7, 8])).toEqual({
      '1': 3,
      '2': 1,
      '3': 2,
      '4': 1,
    });
  });
});
