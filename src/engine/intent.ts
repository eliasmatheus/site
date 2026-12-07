/**
 * The first sign that a visitor on the landing may go on into the journey (issue #98): a
 * scroll, a wheel turned down, a touch, a key that moves down the page, or the pointer or the
 * focus on the door. Until then the landing downloads nothing of the journey.
 */

/** Keys that move down the page, towards the journey. */
export const INTENT_KEYS: ReadonlySet<string> = new Set([
  'ArrowDown',
  'PageDown',
  'End',
  ' ',
  'Spacebar',
]);

/**
 * Calls `go` once, on the first sign of intent, and stops listening. `doors` are the elements
 * that lead into the journey: hovering or focusing one counts. Returns a function that stops
 * listening without calling `go`.
 */
export function onIntent(
  win: EventTarget,
  doors: readonly EventTarget[],
  go: () => void,
): () => void {
  const opts = { passive: true, capture: true } as const;
  const listeners: [EventTarget, string, (e: Event) => void][] = [];
  let done = false;
  const stop = (): void => {
    done = true;
    for (const [target, type, fn] of listeners) target.removeEventListener(type, fn, opts);
    listeners.length = 0;
  };
  const fire = (): void => {
    if (done) return;
    stop();
    go();
  };
  const on = (target: EventTarget, type: string, when?: (e: Event) => boolean): void => {
    const fn = (e: Event): void => {
      if (!when || when(e)) fire();
    };
    listeners.push([target, type, fn]);
    target.addEventListener(type, fn, opts);
  };
  on(win, 'scroll');
  on(win, 'touchstart');
  on(win, 'wheel', (e) => ((e as WheelEvent).deltaY ?? 0) > 0);
  on(win, 'keydown', (e) => {
    const k = e as KeyboardEvent;
    return INTENT_KEYS.has(k.key) && !k.shiftKey;
  });
  for (const door of doors) {
    on(door, 'pointerenter');
    on(door, 'focusin');
  }
  return stop;
}
