/**
 * A scene's place for its WebGL canvas, so the renderer can come and go (the engine gives the
 * one live context to one scene at a time, src/engine/renderers.ts). Freeing copies the last
 * frame into a plain 2D canvas on top, loses the context and puts a fresh canvas underneath
 * (a canvas whose context was lost can never get another). Coming back, the still covers the
 * rebuild and goes away once the new renderer has drawn.
 *
 * The still is a copy of the canvas element: every attribute (class, Astro's scoped-style
 * attribute, inline style) except the ones that name the live canvas, so the scene's CSS
 * applies to it as well. On top of that it is pinned inline to fill the canvas's positioned
 * parent: a WebGL canvas here must fill its layer (absolute, inset 0, 100% by 100%).
 */

/** Attributes that belong to the live canvas only. */
const LIVE_ONLY = new Set(['id', 'role', 'aria-label', 'width', 'height']);
const isLiveOnly = (name: string): boolean =>
  LIVE_ONLY.has(name) || name === 'data-gl' || name === 'data-painted';
export interface GlSlot {
  /** The canvas to build the next renderer on. */
  readonly canvas: HTMLCanvasElement;
  /**
   * Give the context back. Call right after a draw, in the same task, so the still copies
   * a real frame (without preserveDrawingBuffer the browser clears the canvas after it
   * shows it). Without a fresh frame (`drew` false) the still from before stays. Pass the
   * context if the renderer will not lose it itself.
   */
  free(drew: boolean, gl?: WebGLRenderingContext | WebGL2RenderingContext | null): void;
  /** The new renderer has drawn its first frame: the still goes. */
  drawn(): void;
}

/** How each slot puts a canvas in its place (DOM and its own reference). */
const setters = new WeakMap<GlSlot, (c: HTMLCanvasElement) => void>();

/** Attributes that stay with a canvas element when it changes scenes. */
const OWN = new Set(['style', 'width', 'height']);

/** The scene's attributes (class, scoped style, label) as a list. */
const sceneAttributes = (c: HTMLCanvasElement): [string, string][] =>
  [...c.attributes].filter((a) => !OWN.has(a.name)).map((a) => [a.name, a.value]);

const setAttributes = (c: HTMLCanvasElement, list: [string, string][]): void => {
  for (const a of [...c.attributes]) if (!OWN.has(a.name)) c.removeAttribute(a.name);
  for (const [name, value] of list) c.setAttribute(name, value);
};

/**
 * Two scenes trade canvases, live context and all (src/scenes/passage/session.ts): a moved
 * canvas keeps its WebGL context and its last frame, so a renderer goes on drawing in the
 * other scene's layer without a rebuild. Each canvas takes the attributes of the place it goes
 * to (the scene's class, scoped style and label), so each scene's CSS still applies to it, and
 * each slot then holds the other's canvas. A scene that takes a canvas marks itself ready
 * first: its CSS shows a ready canvas at once, with no fade.
 */
export function exchange(a: GlSlot, b: GlSlot): void {
  const ca = a.canvas;
  const cb = b.canvas;
  if (ca === cb) return;
  const attrsA = sceneAttributes(ca);
  const attrsB = sceneAttributes(cb);
  const mark = document.createComment('');
  ca.replaceWith(mark);
  cb.replaceWith(ca);
  mark.replaceWith(cb);
  setAttributes(ca, attrsB);
  setAttributes(cb, attrsA);
  setters.get(a)?.(cb);
  setters.get(b)?.(ca);
}

/** Lose a context once the page has shown two frames without its canvas. */
export const loseLater = (gl: WebGLRenderingContext | WebGL2RenderingContext): void => {
  const lose = (): void => void gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (typeof requestAnimationFrame === 'undefined') return lose();
  requestAnimationFrame(() => requestAnimationFrame(lose));
};

export function createGlSlot(first: HTMLCanvasElement): GlSlot {
  let canvas = first;
  let still: HTMLCanvasElement | null = null;

  const freeze = (): void => {
    if (!canvas.width || !canvas.height) return;
    const copy = document.createElement('canvas');
    for (const a of canvas.attributes) {
      if (!isLiveOnly(a.name)) copy.setAttribute(a.name, a.value);
    }
    copy.setAttribute('aria-hidden', 'true');
    // Over the canvas's box whatever the scene's CSS says (scene canvases fill their layer).
    Object.assign(copy.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      margin: '0',
      pointerEvents: 'none',
    });
    copy.dataset['still'] = '';
    copy.width = canvas.width;
    copy.height = canvas.height;
    try {
      copy.getContext('2d')?.drawImage(canvas, 0, 0);
    } catch {
      return;
    }
    // Only the newest still counts: an older one under it is out of date.
    still?.remove();
    still = copy;
    canvas.after(copy);
  };

  const slot: GlSlot = {
    get canvas() {
      return canvas;
    },
    free(drew, gl) {
      if (drew) freeze();
      const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
      canvas.replaceWith(fresh);
      canvas = fresh;
      // Off the page first, and the context goes two frames later: lost in the same frame,
      // Chromium composited one frame of the whole page without its layers (a white sheet,
      // review of #137). The canvas is already gone from the page by then.
      if (gl) loseLater(gl);
    },
    drawn() {
      still?.remove();
      still = null;
    },
  };
  setters.set(slot, (c) => (canvas = c));
  return slot;
}
