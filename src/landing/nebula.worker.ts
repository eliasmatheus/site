// Paints the nebula off the main thread: the context, the shader and the wait for the GPU
// would otherwise freeze the landing for a frame or several. The painting goes back as an
// ImageBitmap. Its pixels live in the context's GPU memory, so the context is lost only once
// the page says it has copied them (NebulaDrawn). The worker is never terminated: ending a worker
// that held a WebGL context blocks the page's main thread while the context is torn down
// (measured at 480 to 630 ms in Chrome, issue #91).
import { NEBULA_CONTEXT, renderNebula, type NebulaSize } from './nebula';

export interface NebulaRequest {
  id: number;
  size: NebulaSize;
}
export type NebulaReply = { id: number } & (
  | { bitmap: ImageBitmap }
  | { failed: 'no-webgl' | 'shader' }
);

/** The page copied painting `drawn`: its context can go. */
export interface NebulaDrawn {
  drawn: number;
}

let gl: WebGLRenderingContext | null = null;
let painting = 0;
const lose = (): void => {
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  gl = null;
};

self.onmessage = (e: MessageEvent<NebulaRequest | NebulaDrawn>): void => {
  if ('drawn' in e.data) {
    if (e.data.drawn === painting) lose();
    return;
  }
  lose();
  const { id, size } = e.data;
  painting = id;
  const canvas = new OffscreenCanvas(size.width, size.height);
  gl = canvas.getContext('webgl', NEBULA_CONTEXT);
  if (!gl) {
    self.postMessage({ id, failed: 'no-webgl' } satisfies NebulaReply);
    return;
  }
  if (!renderNebula(gl, size)) {
    lose();
    self.postMessage({ id, failed: 'shader' } satisfies NebulaReply);
    return;
  }
  const bitmap = canvas.transferToImageBitmap();
  self.postMessage({ id, bitmap } satisfies NebulaReply, { transfer: [bitmap] });
};
