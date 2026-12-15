/**
 * Earth departure controller. The renderer (one full-screen program, the star catalogue and
 * the planet's map) lives only while the scene owns the page's one WebGL context (onBuild,
 * onFree); a rebuild waits for the flight to settle, under the still. The planet's map loads
 * with the renderer, never on the landing, and goes to the GPU only while the picture holds
 * still; until it is there the still stays over the canvas. Everything shown comes from the
 * engine's progress (frame.ts); only the ring's turn, the drive's breath and a slow drift of
 * the Earth run on the clock, and with reduced motion they stand still.
 */
import type { SceneController } from '../registry';
import { createGlSlot } from '../gl-slot';
import { createSettle } from '../settle';
import { softwareGl } from '../software-gl';
import { drawShip, ringPhase } from '../ship';
import { createQualityControl, type Quality } from '../horizon/quality';
import { createStarfield, type Starfield } from '../horizon/starfield';
import { lineAt } from './beats';
import { earthFrame, type EarthFrame } from './frame';
import { FRAGMENT, UNIFORMS, VERTEX, type Uniform } from './shader';
import { loadEarthMap, mapFor, MAPS, type EarthMap, type MapName } from './texture';

const DEG = Math.PI / 180;
/** The picture held still this long (s): the page is at rest, uploads can't be felt. */
const IDLE_S = 0.3;
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/**
 * The Earth drifts under the camera, barely (at most 0.08° a second): back and forth over
 * 2° each way, so a visitor who stays never drifts off the map (texture.ts crops the world).
 */
const DRIFT_DEG = 2;
const DRIFT_PERIOD_S = 150;

interface CssSize {
  w: number;
  h: number;
}

interface Renderer {
  gl: WebGLRenderingContext;
  /**
   * Draw a frame with the map for `want` (mapFor). False while no map is on the GPU: the still
   * stays. A screen that changes shape (a tablet turned) gets the other map, swapped in once
   * it is up; until then the old one draws.
   */
  draw(f: EarthFrame, spin: number, idle: boolean, want: MapName): boolean;
  dispose(): void;
}

function createRenderer(
  canvas: HTMLCanvasElement,
  quality: Quality,
  css: CssSize,
): Renderer | null {
  const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const compile = (type: number, src: string): WebGLShader | null => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  const u = Object.fromEntries(
    UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)]),
  ) as Record<Uniform, WebGLUniformLocation | null>;
  const loc = gl.getAttribLocation(program, 'p');
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.useProgram(program);
  gl.uniform1i(u.uMap, 0);
  // The map on the GPU, and one on its way. Loaded only once the visitor is on the journey
  // (the renderer is built then), never on the landing.
  let map: EarthMap | null = null;
  let next: EarthMap | null = null;
  // The real sky, the same catalogue as the ringed planet's.
  const stars: Starfield | null = createStarfield(gl, '/data/bright-stars.bin');

  return {
    gl,
    draw(f, spin, idle, want) {
      if (map?.name !== want && next?.name !== want) {
        next?.dispose();
        next = loadEarthMap(gl, want);
      }
      // At rest, out of any gesture: the upload (a long task with the mipmaps) can't be felt.
      if (next && idle) next.upload();
      if (next?.ready) {
        map?.dispose();
        map = next;
        next = null;
      }
      if (!map?.ready) return false;
      const spec = MAPS[map.name];
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(css.w * dpr * quality.scale));
      const h = Math.max(1, Math.round(css.h * dpr * quality.scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const v = f.view;
      gl.uniform2f(u.uRes, w, h);
      gl.uniform3f(u.uCam, ...v.cam);
      gl.uniform3f(u.uFw, ...v.fw);
      gl.uniform3f(u.uRt, ...v.rt);
      gl.uniform3f(u.uUp, ...v.up);
      gl.uniform1f(u.uFov, v.fov);
      gl.uniform3f(u.uSun, ...f.sun);
      gl.uniform3f(u.uGlow, ...f.glow);
      gl.uniform1f(u.uSpin, spin);
      gl.uniform2f(u.uLon, spec.lon[0] * DEG, spec.lon[1] * DEG);
      gl.uniform2f(u.uLat, spec.lat[0] * DEG, spec.lat[1] * DEG);
      map.bind(0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(loc);
      // Faint, as a camera exposed for a sunlit planet sees them.
      if (stars?.ready())
        stars.draw(v, w / h, (w / Math.max(1, css.w)) * 1.1, 0.55, undefined, false);
      return true;
    },
    dispose() {
      map?.dispose();
      next?.dispose();
      stars?.dispose();
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}

const earthScene: SceneController = ({ el, mode }) => {
  const glCanvas = el.querySelector<HTMLCanvasElement>('[data-gl]');
  const fxCanvas = el.querySelector<HTMLCanvasElement>('[data-fx]');
  const beats = [...el.querySelectorAll<HTMLElement>('[data-beat]')];
  if (!glCanvas || !fxCanvas) return {};
  // The scene is one away (the controller loads then): its still image may load now, not
  // before (Earth.astro holds it back until this attribute, so a waking stage fetches nothing).
  el.setAttribute('data-near', '');
  const fx = fxCanvas.getContext('2d');
  const reduce = mode === 'fade';
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const size: CssSize = { w: el.clientWidth, h: el.clientHeight };
  new ResizeObserver((entries) => {
    const box = entries[0]?.contentRect;
    if (box) {
      size.w = box.width;
      size.h = box.height;
    }
  }).observe(el);
  const slot = createGlSlot(glCanvas);
  /** Turns resolution down under 50 fps and back up once frames have room (../horizon/quality.ts). */
  const control = createQualityControl(
    coarse ? { scale: 0.85, steps: 0, bonus: 0 } : { scale: 1, steps: 0, bonus: 0 },
  );
  document.addEventListener('visibilitychange', () => control.pause());
  const settle = createSettle();

  let p = 0;
  let drawn = -1;
  let held = 0;
  let line = 0;
  let renderer: Renderer | null = null;
  let live = false;
  let visible = false;
  let built = false;
  let raf = 0;
  let redraw: (() => boolean) | null = null;
  /** The clock the ring and the drift run on; frozen with reduced motion. */
  let clock = 0;
  let last = performance.now();

  const drawFx = (f: EarthFrame, now: number): void => {
    if (!fx) return;
    const { w, h } = size;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (fxCanvas.width !== Math.round(w * dpr) || fxCanvas.height !== Math.round(h * dpr)) {
      fxCanvas.width = Math.round(w * dpr);
      fxCanvas.height = Math.round(h * dpr);
    }
    fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.clearRect(0, 0, w, h);
    const s = f.ship;
    // The drive breathes, a little.
    const breath = reduce ? 1 : 0.85 + 0.15 * Math.sin(clock * 1.7);
    drawShip(fx, w / 2 + s.x * h, h / 2 - s.y * h, s.r * h, f.light.x, f.light.y, {
      spin: ringPhase(now, reduce),
      tilt: s.tilt,
      roll: s.roll,
      drive: { rgb: [240, 200, 140], glow: 0.85 * breath },
      detail: true,
    });
  };

  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    const dt = Math.min(0.1, raw);
    last = now;
    held = p === drawn ? held + dt : 0;
    const idle = held > IDLE_S;
    // Reduced motion: nothing runs on the clock, so a picture that has not moved is not redrawn.
    if (reduce && p === drawn && el.hasAttribute('data-ready') && idle) return;
    if (!reduce) clock += dt;
    drawn = p;
    if (!renderer) return;
    const aspect = size.w / Math.max(1, size.h);
    const f = earthFrame(p, aspect);
    const want = mapFor(aspect);
    const spin = DRIFT_DEG * DEG * Math.sin((clock / DRIFT_PERIOD_S) * Math.PI * 2);
    const r = renderer;
    if (r.draw(f, spin, idle, want)) {
      // This renderer's first frame: the still over the canvas goes.
      if (!redraw) slot.drawn();
      redraw = () => r.draw(f, spin, false, want);
      el.setAttribute('data-ready', '');
      control.frame(raw, false);
      // Only with a frame of this renderer under it: after a rebuild, until the map is back up,
      // the still from before stays alone, and its ship with it (the last fx frame).
      drawFx(f, now);
    }
  };

  const run = (): void => {
    if (!raf && visible && renderer) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const stop = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const start = (): void => {
    if (renderer || !live || !visible) return;
    // WebGL drawn by the CPU would stall the page: the still stays for good there.
    if (softwareGl()) {
      el.setAttribute('data-still', '');
      return;
    }
    renderer = createRenderer(slot.canvas, control.quality, size);
    if (!renderer) {
      // A fresh canvas for a later try (memory pressure right after another scene let go).
      slot.free(false);
      return;
    }
    built = true;
    redraw = null;
    // Building stalls a frame or two; that is not the device being slow.
    control.pause();
    run();
  };

  /** Give the context back, its last frame left as a still over the canvas. */
  const free = (): void => {
    stop();
    if (!renderer) return;
    const drew = redraw?.() ?? false;
    renderer.dispose();
    slot.free(drew, renderer.gl);
    renderer = null;
    redraw = null;
  };

  return {
    onBuild() {
      live = true;
      if (built) settle.wait(start);
      else start();
    },
    onRest() {
      settle.rest();
    },
    onFree() {
      live = false;
      settle.cancel();
      free();
    },
    onShow() {
      visible = true;
      control.pause();
      start();
      run();
    },
    onHide() {
      visible = false;
      stop();
    },
    onProgress(progress, offset) {
      p = progress;
      // Leaving, the ringed planet's ship (the same one, the same ring phase) is up behind this
      // picture through the dissolve: this one gives way so the two never show together. On the
      // canvas's style, as the last frame stays on it once the ringed planet has the context.
      // Coming in, it waits under the launch until the flame, far off, reaches its drive (the
      // stage's ember, Earth.astro's still does the same).
      fxCanvas.style.opacity = String(
        (1 - smooth(0.92, 0.97, p)) * smooth(-0.6, -0.5, Math.min(0, offset)),
      );
      const l = lineAt(p);
      if (l !== line) {
        line = l;
        beats.forEach((node, i) => node.toggleAttribute('data-on', i === l));
      }
    },
  };
};

export default earthScene;
