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

/**
 * How long one picture takes to dissolve into the next (ms): the new one fades in on top and
 * the one under it stays whole until it is covered, so the screen never dips in between.
 * Nothing moves with reduced motion: the cut is immediate.
 */
export const FADE_MS = 600;
export const fadeMs = (): number =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FADE_MS;

export interface Stills {
  /**
   * Show the view of stop i in this cut, once it is ready. `standIn`: with nothing of ours on
   * yet, the last picture any scene showed may stand in meanwhile (only next to the seam, where
   * that picture is this view's neighbour).
   */
  show(i: number | string, shape: Shape, standIn?: boolean): void;
  /** A picture is on (decoded and shown, ours or a stand-in). */
  has(): boolean;
}

/**
 * `again` is called once a failed picture may be asked for again: the scene shows its view
 * anew, whether or not the visitor scrolled meanwhile. `src` names a picture by its key (the
 * passage's letters live in public/images/passage/).
 */
/**
 * The last picture shown by any scene's stills: across the seam from the Horizon to The fall
 * a copy of it (same address, already decoded, so it paints at once) stands in until the next
 * one is ready, so the picture never drops to the bare gradient in between.
 */
let lastShown: HTMLImageElement | null = null;

export function createStills(
  host: HTMLElement,
  again: () => void,
  src: (i: number | string, shape: Shape) => string = (i, shape) => stillSrc(Number(i), shape),
  /** Called each time a picture is put on (the first one tells the scene it may cover). */
  onShown?: () => void,
): Stills {
  const now = (): number => performance.now();
  const ready = new Map<string, Promise<HTMLImageElement>>();
  const failed = new Map<string, number>();
  let wanted = '';
  let shown: HTMLImageElement | null = null;
  /** The pictures this one asked for (a carried one is not). */
  const owned = new Set<HTMLImageElement>();
  /** Pictures covered by a newer one, waiting for its fade to end before they go off. */
  const leaving = new Map<HTMLImageElement, number>();

  /** Put `img` on top of the others and fade it in; the one under it goes off once covered. */
  const put = (img: HTMLImageElement): void => {
    const ms = fadeMs();
    const under = shown;
    if (leaving.has(img)) {
      // Turned back mid-fade: it is still whole under the newer ones, which fade out again.
      window.clearTimeout(leaving.get(img));
      leaving.delete(img);
      shown = img;
      lastShown = img;
      for (let next = img.nextElementSibling; next; next = next.nextElementSibling) {
        const over = next as HTMLImageElement;
        window.clearTimeout(leaving.get(over));
        leaving.delete(over);
        over.removeAttribute('data-on');
        if (!owned.has(over)) window.setTimeout(() => over.remove(), ms);
      }
      return;
    }
    img.style.transition = ms ? `opacity ${ms}ms ease` : 'none';
    if (img.parentElement !== host || host.lastElementChild !== img) {
      host.append(img);
      // Read layout once, so the moved or new picture starts its fade from transparent.
      if (ms && !img.hasAttribute('data-on')) void img.offsetWidth;
    }
    img.setAttribute('data-on', '');
    shown = img;
    lastShown = img;
    if (!under || under === img) return;
    leaving.set(
      under,
      window.setTimeout(() => {
        leaving.delete(under);
        if (shown === under) return;
        under.removeAttribute('data-on');
        // The stand-in goes once ours is on.
        if (!owned.has(under)) under.remove();
      }, ms),
    );
  };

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
    has: () => shown !== null,
    show(i, shape, standIn = true) {
      const key = `${i}-${shape}`;
      if (key === wanted) return;
      const decoded = load(key, src(i, shape));
      // Failed a moment ago: the last picture stays, and a later call asks again.
      if (!decoded) return;
      wanted = key;
      // Nothing of ours on yet: a copy of the last picture any scene showed stands in.
      if (standIn && !shown && lastShown && lastShown.parentElement !== host) {
        const copy = lastShown.cloneNode() as HTMLImageElement;
        copy.setAttribute('data-on', '');
        host.append(copy);
        shown = copy;
      }
      decoded.then(
        (img) => {
          // The visitor moved on (or turned the screen) while it loaded.
          if (wanted !== key) return;
          if (shown !== img) put(img);
          onShown?.();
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
