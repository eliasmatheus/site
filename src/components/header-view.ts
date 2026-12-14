/**
 * The header's bright view (Header.astro): light text with a shadow and a dark base under the
 * quests and Work, instead of the difference blend, while a scene has bright or mid tones or
 * busy lines behind it. More than one scene can ask at once (both are on screen through a
 * flight), so each asks under its own name and the view stays on while any of them wants it:
 * the order in which one lets go and the next takes over never shows.
 */
const owners = new Set<string>();

export function brightView(owner: string, on: boolean): void {
  if (on) owners.add(owner);
  else owners.delete(owner);
  document.documentElement.toggleAttribute('data-bright-view', owners.size > 0);
}
