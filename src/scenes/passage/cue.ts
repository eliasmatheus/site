/**
 * The scroll cue at the passage's stops (handoff of 16/12/2026): the journey never stops
 * without going on by itself or saying how to go on. At rest on a stop, A to G, the cue is
 * back within 600 ms (a tenth of a second, then half a second of fade); it goes as soon as
 * the scroll moves on. The scene says, from its own progress, whether it sits on a stop.
 */
const WAIT_MS = 100;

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
    // Inline, as the Horizon's hint always was: no new rule in the stylesheet the landing loads.
    el.style.opacity = v ? '1' : '0';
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

/**
 * A cue made by the scene's controller, not in the page's markup: the journey's markup also
 * rides the landing, which must not get a byte of the passage. Styled like the Horizon's hint,
 * over a dark shade of its own (the lattice behind it is bright).
 */
export function cueElement(parent: HTMLElement, text: string): HTMLElement {
  const p = document.createElement('p');
  p.textContent = text;
  p.setAttribute('aria-hidden', 'true');
  p.dataset['cue'] = '';
  p.style.cssText =
    'position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 20px);left:50%;margin:0;' +
    'font-family:var(--font-mono);font-size:11px;letter-spacing:2px;text-transform:uppercase;' +
    'color:#b4afa4;opacity:0;transform:translateX(-50%);transition:opacity .5s ease;' +
    // A local shade under the letters: over the lit beams of F and G they stay whole.
    'padding:3px 10px;border-radius:12px;background:rgb(7 6 10/.62);' +
    'box-shadow:0 0 14px 8px rgb(7 6 10/.62);pointer-events:none;z-index:2';
  parent.append(p);
  return p;
}

/** The progress sits on one of these stops (within a hair of the engine's rounding). */
export const onStop = (p: number, stops: readonly number[]): boolean =>
  stops.some((s) => Math.abs(p - s) < 0.0015);
