/**
 * A scene's place for its WebGL canvas, so the renderer can come and go (the engine gives the
 * one live context to one scene at a time, src/engine/renderers.ts). Freeing copies the last
 * frame into a plain 2D canvas on top, loses the context and puts a fresh canvas underneath
 * (a canvas whose context was lost can never get another). Coming back, the still covers the
 * rebuild and goes away once the new renderer has drawn.
 *
 * The canvas must be positioned on its own (absolute, inset 0): the still is a copy of it,
 * same class and same box, right after it in the DOM.
 */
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
    copy.className = canvas.className;
    copy.setAttribute('aria-hidden', 'true');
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
