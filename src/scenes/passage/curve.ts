/**
 * Monotone cubic interpolation (Fritsch and Carlson): a smooth curve through the keys that
 * never overshoots them. Between two equal keys it stays flat, and at a peak or a valley the
 * curve turns on the key itself. Pure.
 */
export type Key = readonly [x: number, y: number];

/** `flat`: the curve starts and ends at rest (a zero slope at its first and last key). */
export function monotone(keys: readonly Key[], flat = false): (x: number) => number {
  const n = keys.length;
  const xs = keys.map((k) => k[0]);
  const ys = keys.map((k) => k[1]);
  if (n === 0) return () => 0;
  if (n === 1) return () => ys[0] ?? 0;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
    d.push(h > 0 ? ((ys[i + 1] ?? 0) - (ys[i] ?? 0)) / h : 0);
  }
  const m: number[] = new Array<number>(n).fill(0);
  m[0] = flat ? 0 : (d[0] ?? 0);
  m[n - 1] = flat ? 0 : (d[n - 2] ?? 0);
  for (let i = 1; i < n - 1; i++) {
    const a = d[i - 1] ?? 0;
    const b = d[i] ?? 0;
    m[i] = a * b <= 0 ? 0 : (a + b) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    const di = d[i] ?? 0;
    if (di === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = (m[i] ?? 0) / di;
    const b = (m[i + 1] ?? 0) / di;
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * di;
      m[i + 1] = t * b * di;
    }
  }
  return (x: number): number => {
    if (x <= (xs[0] ?? 0)) return ys[0] ?? 0;
    if (x >= (xs[n - 1] ?? 0)) return ys[n - 1] ?? 0;
    let i = 0;
    while (i < n - 2 && x > (xs[i + 1] ?? 0)) i++;
    const x0 = xs[i] ?? 0;
    const h = (xs[i + 1] ?? 0) - x0;
    if (h <= 0) return ys[i + 1] ?? 0;
    const t = (x - x0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * (ys[i] ?? 0) +
      (t3 - 2 * t2 + t) * h * (m[i] ?? 0) +
      (-2 * t3 + 3 * t2) * (ys[i + 1] ?? 0) +
      (t3 - t2) * h * (m[i + 1] ?? 0)
    );
  };
}
