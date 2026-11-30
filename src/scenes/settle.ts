/**
 * Rebuilding a renderer is a long task (a new context, shaders, textures). Done in the middle
 * of a flight it would stall the scroll, so a scene coming back waits for the flight to
 * settle: the camera lands on it (onRest), or the scroll goes quiet for a moment (a visitor
 * who stops mid-flight). Until then the still covers it.
 */
const QUIET = 300;
const EVENTS = ['scroll', 'wheel', 'touchmove'] as const;

export interface Settle {
  /** Run `fn` once settled. A newer call replaces a pending one. */
  wait(fn: () => void): void;
  /** The camera landed on the scene: run what waits, now. */
  rest(): void;
  /** Drop what waits (the scene gave its context back). */
  cancel(): void;
}

export function createSettle(): Settle {
  let pending: (() => void) | null = null;
  let timer = 0;
  const run = (): void => {
    const fn = pending;
    stop();
    fn?.();
  };
  const restart = (): void => {
    clearTimeout(timer);
    timer = window.setTimeout(run, QUIET);
  };
  const stop = (): void => {
    pending = null;
    clearTimeout(timer);
    EVENTS.forEach((e) => window.removeEventListener(e, restart));
  };
  return {
    wait(fn) {
      if (!pending) EVENTS.forEach((e) => window.addEventListener(e, restart, { passive: true }));
      pending = fn;
      restart();
    },
    rest() {
      if (pending) run();
    },
    cancel: stop,
  };
}
