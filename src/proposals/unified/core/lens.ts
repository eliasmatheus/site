/**
 * Lens distortion: the picture bends, refracts and splits its colours, in some moments only (the
 * pass is off, and costs nothing, while nobody asks for it). Two sources, mixed each frame:
 *
 * - moments on the trip, by knot (image/lens-moments.ts, Astra's): where and how strong;
 * - stages, each frame, through the frame: `f.lens.add({ amount: 0.4, center: [0.5, 0.5] })`.
 *
 * And a third, always there while the pointer moves: a small refraction under it (core/pointer.ts).
 * The shader is written here from scratch (a radial warp with a soft edge, and per channel
 * offsets); glsl-studies was only read for ideas.
 *
 * Owner: Opus (the pass and the mixing). Where and how much: Astra (image/lens-moments.ts).
 * Astra's own bevel lens lives in the grade (image/lens.ts); the two can work side by side.
 */
import * as THREE from 'three';
import { knotIndex } from './journey';
import { LENS_MOMENTS, type LensMoment } from '../image/lens-moments';

/** One request for this frame. */
export interface LensRequest {
  /** Barrel (positive, the middle swells) or pinch (negative). About -1 to 1; 0.3 is strong. */
  amount: number;
  /** Colour split towards the edge of the effect, 0 to 1. */
  chroma?: number;
  /** Centre on screen, 0 to 1 from the bottom left. Default: the middle. */
  center?: readonly [number, number];
  /** Reach, in screen heights from the centre. Default 1 (the whole picture). */
  radius?: number;
}

export interface Lens {
  add(r: LensRequest): void;
}

/** The mixed lens for this frame, read by core/post.ts. */
export interface LensState {
  amount: number;
  chroma: number;
  center: THREE.Vector2;
  radius: number;
}

const smooth = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);

interface Resolved extends Omit<LensMoment, 'from' | 'to'> {
  from: number;
  to: number;
}

export function createLens(): Lens & {
  /** Starts a frame: the moments at knot `k`, projected `body` for centres that follow him. */
  begin(k: number, body: THREE.Vector2): void;
  /** The mix of everything asked for this frame. */
  readonly state: LensState;
} {
  const moments: Resolved[] = LENS_MOMENTS.map((m) => ({
    ...m,
    from: knotIndex(m.from[0]) + m.from[1],
    to: knotIndex(m.to[0]) + m.to[1],
  }));
  const state: LensState = { amount: 0, chroma: 0, center: new THREE.Vector2(0.5, 0.5), radius: 1 };
  let best = 0;
  const add = (r: LensRequest): void => {
    const w = Math.abs(r.amount);
    state.chroma = Math.max(state.chroma, r.chroma ?? 0);
    if (w <= best) return;
    best = w;
    state.amount = r.amount;
    state.radius = r.radius ?? 1;
    if (r.center) state.center.set(r.center[0], r.center[1]);
    else state.center.set(0.5, 0.5);
  };
  const at: [number, number] = [0.5, 0.5];
  return {
    state,
    add,
    begin(k, body) {
      best = 0;
      state.amount = 0;
      state.chroma = 0;
      state.radius = 1;
      state.center.set(0.5, 0.5);
      for (const m of moments) {
        const ease = m.ease ?? 0.25;
        const w = smooth(m.from - ease, m.from, k) * (1 - smooth(m.to, m.to + ease, k));
        if (w <= 0) continue;
        let center: readonly [number, number] | undefined;
        if (m.center === 'body') {
          at[0] = body.x;
          at[1] = body.y;
          center = at;
        } else if (Array.isArray(m.center)) center = m.center as readonly [number, number];
        add({
          amount: m.amount * w,
          chroma: (m.chroma ?? 0) * w,
          radius: m.radius ?? 1,
          ...(center ? { center } : {}),
        });
      }
    },
  };
}

/** The pass itself: after the bloom, before tone mapping (core/post.ts). */
export const LENS_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uAmount: { value: 0 },
    uChroma: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uRadius: { value: 1 },
    uAspect: { value: 1 },
    // The pointer's own small lens (core/pointer.ts).
    uPtr: { value: new THREE.Vector2(0.5, 0.5) },
    uPtrVel: { value: new THREE.Vector2() },
    uPtrAmt: { value: 0 },
    uPtrRadius: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uAmount, uChroma, uRadius, uAspect, uPtrAmt, uPtrRadius;
uniform vec2 uCenter, uPtr, uPtrVel;
varying vec2 vUv;

// Where to read for this pixel: the big lens, then the pointer's small one, for a scale of the
// big lens' strength (per colour channel).
vec2 warp(vec2 uv, float scale) {
  vec2 a = vec2(uAspect, 1.0);
  vec2 d = (uv - uCenter) * a;
  float r = length(d) / uRadius;
  // Swells (or pinches) towards the edge of its reach, then lets go softly.
  float edge = 1.0 - smoothstep(0.75, 1.0, r);
  vec2 o = d * (uAmount * scale) * r * r * edge;
  // The pointer: a drop of glass that pushes the picture out from under it, trailing its motion.
  vec2 p = (uv - uPtr) * a;
  float q = dot(p, p) / (uPtrRadius * uPtrRadius);
  float drop = exp(-q) * uPtrAmt * scale;
  o += -p * drop * 0.6 - uPtrVel * a * drop * 0.04;
  // The colours part where the glass bends most (scale is 1 for green).
  o += d * (scale - 1.0) * r * r * edge * 0.6;
  return uv - o / a;
}

void main() {
  float split = uChroma * 0.08;
  vec3 c;
  c.r = texture2D(tDiffuse, warp(vUv, 1.0 + split)).r;
  c.g = texture2D(tDiffuse, warp(vUv, 1.0)).g;
  c.b = texture2D(tDiffuse, warp(vUv, 1.0 - split)).b;
  gl_FragColor = vec4(c, 1.0);
}`,
};
