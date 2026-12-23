/**
 * The load's way from the keyboard: L walks it through a few fixed starts, one press at a time, in
 * the church (stages/structures.ts) and on the bridge (stages/rebuild.ts), wherever the pointer or
 * a finger can pick one. Each stage says when its key applies (never both at once: the church and
 * the bridge are far apart on the trip); a pick by the pointer clears the key's choice.
 *
 * Owner: Opus.
 */

export interface LoadKeys {
  /** Which fixed start the key has chosen, or -1 (none: the stage's own path, or the pointer's). */
  readonly choice: number;
  /** Set every frame by the stage: the key only works while its load's way can be read. */
  active: boolean;
  /** Back to no choice (the pointer has picked a piece). */
  clear(): void;
  dispose(): void;
}

export function createLoadKeys(count: number): LoadKeys {
  let choice = -1;
  let active = false;
  const onKey = (e: KeyboardEvent): void => {
    if (!active || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key !== 'l' && e.key !== 'L') return;
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('input, textarea, select, [contenteditable]')
    )
      return;
    e.preventDefault();
    choice = (choice + 1) % count;
  };
  window.addEventListener('keydown', onKey);
  return {
    get choice() {
      return choice;
    },
    get active() {
      return active;
    },
    set active(on: boolean) {
      active = on;
      if (!on) choice = -1;
    },
    clear() {
      choice = -1;
    },
    dispose() {
      window.removeEventListener('keydown', onKey);
    },
  };
}
