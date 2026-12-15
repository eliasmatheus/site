/**
 * The fall's still views, for machines with no real WebGL (src/scenes/the-fall/controller.ts):
 * one picture of the shaft per stop, in a tall or a wide cut (public/images/the-fall/).
 *
 * A picture shows only once it is decoded: until then the last one stays, so a slow network
 * never leaves the copy over a bare gradient. A picture that arrives after the visitor has
 * moved on is kept for later, not shown. A failed one leaves the cache and is asked for again,
 * after a pause. The cut follows the screen: crossing the 4:5 aspect (a phone turned, a window
 * narrowed) asks for the other one, and only the cut in use is fetched.
 */
export type Shape = 'tall' | 'wide';

export const stillSrc = (i: number, shape: Shape): string =>
  `/images/the-fall/stop-${i}-${shape}.webp`;

/** How long a failed picture waits before it is asked for again (ms). */
export const RETRY_MS = 2000;

export interface Stills {
  /** Show the view of stop i in this cut, once it is ready. */
  show(i: number | string, shape: Shape): void;
}

/**
 * `again` is called once a failed picture may be asked for again: the scene shows its view
 * anew, whether or not the visitor scrolled meanwhile. `src` names a picture by its key (the
 * passage's letters live in public/images/passage/).
 */
/**
 * The last picture shown by any scene's stills: across the seam from the Horizon to The fall
 * it is carried over (the element itself, already decoded) and stays until the next one is
 * ready, so the picture never drops to the bare gradient in between.
 */
let lastShown: HTMLImageElement | null = null;

export function createStills(
  host: HTMLElement,
  again: () => void,
  src: (i: number | string, shape: Shape) => string = (i, shape) => stillSrc(Number(i), shape),
): Stills {
  const now = (): number => performance.now();
  const ready = new Map<string, Promise<HTMLImageElement>>();
  const failed = new Map<string, number>();
  let wanted = '';
  let shown: HTMLImageElement | null = null;
  /** The pictures this one asked for (a carried one is not). */
  const owned = new Set<HTMLImageElement>();

  const load = (key: string, src: string): Promise<HTMLImageElement> | null => {
    const hit = ready.get(key);
    if (hit) return hit;
    if (now() - (failed.get(key) ?? -Infinity) < RETRY_MS) return null;
    const img = new Image();
    owned.add(img);
    img.alt = '';
    img.decoding = 'async';
    img.src = src;
    const decoded = img.decode().then(() => img);
    ready.set(key, decoded);
    decoded.catch(() => {
      ready.delete(key);
      failed.set(key, now());
    });
    return decoded;
  };

  return {
    show(i, shape) {
      const key = `${i}-${shape}`;
      // Already on (or on its way), and still here: a picture carried off by another scene is not.
      if (key === wanted && (!shown || shown.parentElement === host)) return;
      const decoded = load(key, src(i, shape));
      // Failed a moment ago: the last picture stays, and a later call asks again.
      if (!decoded) return;
      wanted = key;
      // Nothing of ours on yet: carry over the last picture any scene showed.
      if (!shown && lastShown && lastShown.parentElement !== host) {
        host.append(lastShown);
        lastShown.setAttribute('data-on', '');
        shown = lastShown;
      }
      decoded.then(
        (img) => {
          // The visitor moved on (or turned the screen) while it loaded.
          if (wanted !== key) return;
          if (img.parentElement !== host) host.append(img);
          img.setAttribute('data-on', '');
          if (shown && shown !== img) {
            shown.removeAttribute('data-on');
            // A carried picture goes back to nowhere once ours is on.
            if (shown.parentElement === host && !owned.has(shown)) shown.remove();
          }
          shown = img;
          lastShown = img;
        },
        () => {
          if (wanted !== key) return;
          wanted = '';
          window.setTimeout(again, RETRY_MS);
        },
      );
    },
  };
}
