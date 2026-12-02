// Paints the nebula into its canvas, off the main thread where the browser can (a worker with
// an OffscreenCanvas, src/landing/nebula.worker.ts). Painting on the main thread is one long
// task (a new WebGL context, a shader compiled, a wait for the GPU): it stays only as the
// fallback.
import { nebulaSize, paintNebula } from './nebula';
import type { NebulaDrawn, NebulaReply, NebulaRequest } from './nebula.worker';

export interface NebulaPainter {
  /** Paints at the canvas's current size. True when painted, false when it failed, null when dropped. */
  paint(): Promise<boolean | null>;
  /**
   * Drops a painting in flight. The worker finishes it and loses its context as soon as it
   * comes back; it is not terminated, since that blocks the main thread (see the worker).
   */
  cancel(): void;
  /** A painting is in flight. */
  readonly busy: boolean;
}

const canUseWorker = (): boolean =>
  typeof Worker !== 'undefined' &&
  typeof OffscreenCanvas !== 'undefined' &&
  'transferToImageBitmap' in OffscreenCanvas.prototype;

export function nebulaPainter(canvas: HTMLCanvasElement, scale: number): NebulaPainter {
  let offThread = canUseWorker();
  let worker: Worker | null = null;
  let next = 0;
  /** The painting the page still wants, and who waits for it. */
  let wanted: { id: number; done: (painted: boolean | null) => void } | null = null;

  const finish = (result: boolean | null): void => {
    const w = wanted;
    wanted = null;
    w?.done(result);
  };
  const onMainThread = (): boolean => paintNebula(canvas, scale);
  // A worker that cannot load or has no WebGL: paint here from now on.
  const fallBack = (): void => {
    offThread = false;
    worker = null;
    if (wanted) finish(onMainThread());
  };

  const onReply = (e: MessageEvent<NebulaReply>): void => {
    const reply = e.data;
    const current = wanted?.id === reply.id;
    if ('bitmap' in reply) {
      if (current) {
        const out = canvas.getContext('2d');
        const { width, height } = reply.bitmap;
        if (out) {
          canvas.width = width;
          canvas.height = height;
          out.drawImage(reply.bitmap, 0, 0);
        }
        reply.bitmap.close();
        worker?.postMessage({ drawn: reply.id } satisfies NebulaDrawn);
        finish(!!out);
      } else {
        // Dropped: give the context back right away.
        reply.bitmap.close();
        worker?.postMessage({ drawn: reply.id } satisfies NebulaDrawn);
      }
      return;
    }
    if (reply.failed === 'no-webgl') fallBack();
    else if (current) finish(false);
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    const w = new Worker(new URL('./nebula.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = onReply;
    w.onerror = fallBack;
    worker = w;
    return w;
  };

  return {
    get busy() {
      return wanted !== null;
    },
    cancel: () => finish(null),
    paint() {
      finish(null);
      if (!offThread) return Promise.resolve(onMainThread());
      return new Promise((done) => {
        const id = ++next;
        wanted = { id, done };
        const request: NebulaRequest = { id, size: nebulaSize(canvas, scale) };
        ensureWorker().postMessage(request);
      });
    },
  };
}
