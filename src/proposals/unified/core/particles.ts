/**
 * Loose elements: dust, sparks, motes, filling a stop or a stretch of flight. One shader for all
 * of them (one program, compiled once at the gate), points that drift, twinkle, take their colour
 * from a list, fade in the fog, and move aside and glow under the pointer (core/pointer.ts).
 *
 * The budget: every system asks for a count; a phone gets 45% of it; nobody gets past the
 * device's total (60 000 points on a computer, 18 000 on a phone). With prefers-reduced-motion
 * they stay, a third as many, and do not move. What a stage made is given back when the stage is
 * freed (core/dispose.ts calls `userData.release`).
 *
 * Use, in a stage's create():
 *   const dust = createParticles(ctx, { count: 4000, center, size: new THREE.Vector3(30, 12, 30),
 *     colors: [PALETTE.amber, PALETTE.coral] });
 *   group.add(dust.points);
 * and in update(f): `dust.update(f, opacity)`.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';
import { POINTER_GLSL, pointerUniforms } from './pointer';
import type { Frame, StageContext } from './stage';

export interface ParticleSpec {
  /** How many on a computer; a phone gets 45%, and the budget may give fewer. */
  count: number;
  /** The box they live in, in world units: its centre and size. */
  center: THREE.Vector3;
  size: THREE.Vector3;
  /** One colour or a few; each point takes one. */
  colors: THREE.ColorRepresentation | THREE.ColorRepresentation[];
  /** Size in pixels at 10 m. Default 3. */
  px?: number;
  /** How far each one wanders, in world units. Default 0.4. */
  drift?: number;
  /** 0 to 1: how much they twinkle. Default 0.5. */
  twinkle?: number;
  /** How much the pointer pushes them aside and lights them. Default 1. */
  pointer?: number;
  /** The box travels with the camera (flight dust that never runs out). Default false. */
  follow?: boolean;
  /** Brightness (HDR). Default 1.2. */
  gain?: number;
}

export interface Particles {
  points: THREE.Points;
  /** How many it got. */
  count: number;
  /** Each frame: `opacity` 0 hides them (and skips drawing). */
  update(f: Frame, opacity: number): void;
}

const BUDGET = { desktop: 60000, mobile: 18000 };
let used = 0;

const VERTEX = /* glsl */ `
attribute vec3 aColor;
attribute float aSeed;
uniform float uTime, uDrift, uPx, uPx2, uPointerAmt, uFollow, uFogDensity, uTwinkle, uGain;
uniform vec3 uCenter, uSize, uCam;
varying vec3 vColor;
varying float vAlpha;
${POINTER_GLSL}
void main() {
  float s = aSeed * 6.2831;
  vec3 p = position;
  p += vec3(sin(uTime * 0.31 + s), sin(uTime * 0.23 + s * 1.7), cos(uTime * 0.27 + s * 2.3)) * uDrift;
  vec3 w;
  if (uFollow > 0.5) {
    vec3 rel = p + uCenter - uCam;
    rel = mod(rel + uSize * 0.5, uSize) - uSize * 0.5;
    w = uCam + rel;
  } else {
    w = uCenter + p;
  }
  float near = pointerFalloff(w) * uPointerAmt;
  w += pointerPush(w) * uPointerAmt;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(-mv.z, 0.3);
  gl_PointSize = uPx * uPx2 * (10.0 / d) * (0.55 + 0.9 * fract(aSeed * 13.7)) * (1.0 + near);
  float fd = uFogDensity * d;
  float tw = 1.0 - uTwinkle * 0.5 * (1.0 + sin(uTime * (1.3 + 2.0 * fract(aSeed * 7.1)) + s * 5.0));
  // Points that ride with the camera fade in from far and out before they touch the lens.
  float edge = uFollow > 0.5 ? smoothstep(0.5, 0.2, length((w - uCam) / uSize)) * smoothstep(0.6, 2.0, d) : 1.0;
  vAlpha = exp(-fd * fd) * tw * edge;
  vColor = aColor * uGain * (1.0 + 2.5 * near);
}`;

const FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, r);
  gl_FragColor = vec4(vColor * a * vAlpha * uOpacity, 1.0);
}`;

export function createParticles(ctx: StageContext, spec: ParticleSpec): Particles {
  const total = ctx.mobile ? BUDGET.mobile : BUDGET.desktop;
  const want = Math.round(spec.count * (ctx.mobile ? 0.45 : 1) * (ctx.reduced ? 0.35 : 1));
  const count = Math.max(0, Math.min(want, total - used));
  used += count;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const list = (Array.isArray(spec.colors) ? spec.colors : [spec.colors]).map(
    (c) => new THREE.Color(c),
  );
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spec.size.x;
    pos[i * 3 + 1] = (Math.random() - 0.5) * spec.size.y;
    pos[i * 3 + 2] = (Math.random() - 0.5) * spec.size.z;
    const c = list[i % list.length] ?? new THREE.Color(1, 1, 1);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = {
    ...pointerUniforms,
    uTime: { value: 0 },
    uDrift: { value: ctx.reduced ? 0 : (spec.drift ?? 0.4) },
    uPx: { value: spec.px ?? 3 },
    uPx2: { value: ctx.renderer.getPixelRatio() },
    uPointerAmt: { value: ctx.reduced ? 0 : (spec.pointer ?? 1) },
    uFollow: { value: spec.follow ? 1 : 0 },
    uFogDensity: { value: 0 },
    uTwinkle: { value: ctx.reduced ? 0 : (spec.twinkle ?? 0.5) },
    uGain: { value: spec.gain ?? 1.2 },
    uCenter: { value: spec.center.clone() },
    uSize: { value: spec.size.clone() },
    uCam: { value: new THREE.Vector3() },
    uOpacity: { value: 0 },
  };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 3;
  let given = false;
  points.userData['release'] = (): void => {
    if (given) return;
    given = true;
    used -= count;
  };
  return {
    points,
    count,
    update(f, opacity) {
      points.visible = opacity > 0.002 && count > 0;
      if (!points.visible) return;
      uniforms.uOpacity.value = opacity;
      uniforms.uTime.value = ctx.reduced ? 0 : f.time;
      uniforms.uFogDensity.value = f.fog;
      uniforms.uCam.value.copy(f.camera.position);
      uniforms.uPx2.value = ctx.renderer.getPixelRatio();
    },
  };
}
