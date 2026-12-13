/**
 * What tests accept from an autopilot gesture in the pacer's gesture log (src/engine/pacing.ts,
 * `Gesture`), in stop indices. Used by the Vitest harness and the E2E walks only.
 */
export interface Span {
  from: number;
  to: number;
}

/**
 * An autopilot gesture is one of three, and each starts inside its autopilot:
 * - set off: from its point (or a queued run's way there) to its end;
 * - rewound: from somewhere past its point, up to its point;
 * - called back before the point: a run queued towards the point goes back to a stop above it.
 */
export function autopilotGestureOk(
  g: { from: number; to: number },
  spans: readonly Span[],
): boolean {
  const eps = 0.01;
  return spans.some(
    (a) =>
      (g.to === a.to && g.from >= a.from - eps && g.from < a.to) ||
      (g.to === a.from && g.from > a.from && g.from <= a.to + eps) ||
      (g.from === a.to && g.to < a.from && g.to >= a.from - 1 - eps),
  );
}
