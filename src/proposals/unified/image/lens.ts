import { MathUtils, Vector3 } from 'three';
import { knotIndex } from '../core/journey';
import type { Frame } from '../core/stage';

export const optics = new Float32Array(3);

/** A short focus pull. Parked frames stay sharp, and reversing the scroll
 * unwinds the same optical path without a time-dependent afterimage. */
export function exposureLens(f: Frame, out: Vector3) {
  const peak = (k: number, half: number) => 1 - MathUtils.smoothstep(Math.abs(f.k - k), 0, half);
  const gate = peak(knotIndex('lift'), 0.38) * 0.65;
  const flash = peak(knotIndex('burst') - 0.15, 0.61);
  const iris = peak(knotIndex('rigor') + 0.22, 0.19);
  const leap = peak(knotIndex('scale') + 0.56, 0.35);
  const gain = Math.max(gate, flash * 0.86, iris * 0.52, leap * 0.72);
  if (gain <= 0) return out.set(0.5, 0.5, 0);
  f.camera.updateMatrixWorld();
  out.copy(f.body).project(f.camera);
  return out.set(
    MathUtils.clamp(0.5 + 0.42 * out.x, 0.23, 0.77),
    MathUtils.clamp(0.5 + 0.42 * out.y, 0.26, 0.74),
    gain,
  );
}

export const lensGLSL = /* glsl */ `
// Bend a thin annulus around a clear centre, like a bevel on thick glass.
// Offset in viewport heights so portrait and landscape use circular caustics.
vec2 bend(vec2 uv,vec3 lens,float aspect,inout vec2 fringe) {
  if(lens.z < .001)return uv;
  vec2 scale=vec2(aspect,1.)/min(1.,aspect);
  vec2 q=(uv-lens.xy)*scale;
  float r=length(q);
  float bevel=(r-.34)*9.;
  float edge=exp(-bevel*bevel);
  float safe=smoothstep(.0,.07,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  float power=safe*lens.z;
  fringe+=power*edge*q/scale*.013;
  return uv+power*q/scale*(.245*bevel*edge-.125*exp(-r*r*6.));
}
`;
