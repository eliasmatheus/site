// Frame statistics for perf/scroll.ts. Pure, tested in stats.test.ts.

export interface FrameStats {
  frames: number;
  longFrames: number;
  longFramesPct: number;
  p95FrameMs: number;
  worstFrameMs: number;
}

/** The smallest value with at least `p` percent of the sorted values at or below it. */
export function percentile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i] ?? 0;
}

export function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

/** Stats from the times between animation frames, in ms. */
export function frameStats(deltas: readonly number[], longFrameMs: number): FrameStats {
  const sorted = [...deltas].sort((a, b) => a - b);
  const longFrames = deltas.filter((d) => d > longFrameMs).length;
  return {
    frames: deltas.length,
    longFrames,
    longFramesPct: deltas.length ? (100 * longFrames) / deltas.length : 0,
    p95FrameMs: percentile(sorted, 95),
    worstFrameMs: sorted.at(-1) ?? 0,
  };
}

/** Frames counted by how many 60 Hz vsyncs they took (16.7 ms = 1, 33.3 ms = 2, ...). */
export function vsyncHistogram(deltas: readonly number[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of deltas) {
    const n = String(Math.max(1, Math.round(d / (1000 / 60))));
    out[n] = (out[n] ?? 0) + 1;
  }
  return out;
}
