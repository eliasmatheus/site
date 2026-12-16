/**
 * The scroll cue at the passage's stops (handoff of 16/12/2026): the journey never stops
 * without going on by itself or saying how to go on. At rest on a stop, A to G, the cue comes
 * back within 600 ms (a quarter of a second, then its fade); it goes as soon as the scroll
 * moves on. The scene says, from its own progress, whether it sits on a stop.
 */
const WAIT_MS = 250;

export interface Cue {
  /** On a stop and at rest (true), or on the move (false). Cheap to call every frame. */
  set(rest: boolean): void;
}

export function createCue(el: HTMLElement | null): Cue {
  let timer = 0;
  let on = false;
  let waiting = false;
  const show = (v: boolean): void => {
    if (!el) return;
    el.toggleAttribute('data-on', v);
  };
  return {
    set(rest) {
      if (!rest) {
        if (waiting) window.clearTimeout(timer);
        waiting = false;
        if (on) show((on = false));
        return;
      }
      if (on || waiting) return;
      waiting = true;
      timer = window.setTimeout(() => {
        waiting = false;
        show((on = true));
      }, WAIT_MS);
    },
  };
}

/** The progress sits on one of these stops (within a hair of the engine's rounding). */
export const onStop = (p: number, stops: readonly number[]): boolean =>
  stops.some((s) => Math.abs(p - s) < 0.0015);
