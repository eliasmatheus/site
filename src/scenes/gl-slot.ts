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

  return {
    get canvas() {
      return canvas;
    },
    free(drew, gl) {
      if (drew) freeze();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
      canvas.replaceWith(fresh);
      canvas = fresh;
    },
    drawn() {
      still?.remove();
      still = null;
    },
  };
}
