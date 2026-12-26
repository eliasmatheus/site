// The WebGL2 stage: one full-screen triangle and the section shader. No library: the whole
// world is a few kilobytes of GLSL. The resolution adapts to keep phones at a steady frame rate.

import { fragment, vertex, MAX_POKES } from './shader';

export interface Poke {
  x: number;
  y: number;
  /** Start time, seconds, on the stage clock. */
  t: number;
  /** 1 sand, 2 hard band. */
  kind: 1 | 2;
}

export interface Frame {
  camX: number;
  camY: number;
  vh: number;
  time: number;
  lamp: [number, number, number];
  ambient: number;
  velocity: number;
  stake: number;
  click: number;
  crt: number;
  motion: number;
  pokes: Poke[];
}

const UNIFORMS = [
  'uRes',
  'uCam',
  'uVH',
  'uTime',
  'uLamp',
  'uAmb',
  'uVel',
  'uStake',
  'uClick',
  'uCrt',
  'uMotion',
  'uPoke',
] as const;
type UniformName = (typeof UNIFORMS)[number];

export class Stage {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private loc = {} as Record<UniformName, WebGLUniformLocation | null>;
  private pokeData = new Float32Array(MAX_POKES * 4);
  /** Fraction of the device pixel ratio actually rendered. Lowered when frames run slow. */
  private scale = 1;
  private slowFrames = 0;
  private fastFrames = 0;

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
  }

  /** Null when WebGL2 or the shader is not available: the page keeps its static fallback. */
  static create(canvas: HTMLCanvasElement): Stage | null {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) return null;
    const stage = new Stage(canvas, gl);
    return stage.init() ? stage : null;
  }

  private init(): boolean {
    const gl = this.gl;
    const compile = (type: number, src: string): WebGLShader | null => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('[ground-truth] shader', gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, fragment);
    if (!vs || !fs) return false;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[ground-truth] link', gl.getProgramInfoLog(prog));
      return false;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const name of UNIFORMS) this.loc[name] = gl.getUniformLocation(prog, name);
    return true;
  }

  /** Base pixel ratio: sharp on desktop, capped on phones where the shader is the cost. */
  private ratio(): number {
    const dpr = window.devicePixelRatio || 1;
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    return Math.min(dpr, small ? 1.3 : 1) * this.scale;
  }

  resize(): void {
    const r = this.ratio();
    const w = Math.max(1, Math.round(window.innerWidth * r));
    const h = Math.max(1, Math.round(window.innerHeight * r));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }

  /** Feeds the frame time back: two seconds of slow frames lower the resolution one step. */
  adapt(dt: number): void {
    if (dt > 1 / 45) {
      this.slowFrames++;
      this.fastFrames = 0;
    } else if (dt < 1 / 58) {
      this.fastFrames++;
      this.slowFrames = Math.max(0, this.slowFrames - 1);
    }
    if (this.slowFrames > 90 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale - 0.15);
      this.slowFrames = 0;
      this.resize();
    } else if (this.fastFrames > 600 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.1);
      this.fastFrames = 0;
      this.resize();
    }
  }

  draw(f: Frame): void {
    const gl = this.gl;
    const l = this.loc;
    gl.uniform2f(l.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(l.uCam, f.camX, f.camY);
    gl.uniform1f(l.uVH, f.vh);
    gl.uniform1f(l.uTime, f.time);
    gl.uniform3f(l.uLamp, f.lamp[0], f.lamp[1], f.lamp[2]);
    gl.uniform1f(l.uAmb, f.ambient);
    gl.uniform1f(l.uVel, f.velocity);
    gl.uniform1f(l.uStake, f.stake);
    gl.uniform1f(l.uClick, f.click);
    gl.uniform1f(l.uCrt, f.crt);
    gl.uniform1f(l.uMotion, f.motion);
    this.pokeData.fill(0);
    f.pokes.slice(-MAX_POKES).forEach((p, i) => {
      this.pokeData.set([p.x, p.y, p.t, p.kind], i * 4);
    });
    gl.uniform4fv(l.uPoke, this.pokeData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
