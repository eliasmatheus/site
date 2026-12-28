/**
 * The journey's sea, with two things added to its own shader for this opening: the rings the
 * pointer leaves, and the ones he leaves as he comes out. At rest it is the journey's sea exactly.
 */
import * as THREE from 'three';
import { DROPS } from './split';

export function patchSea(group: THREE.Object3D): {
  update(drops: readonly THREE.Vector4[], body: THREE.Vector3, out: number, time: number): void;
} {
  let sea: THREE.ShaderMaterial | null = null;
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) {
      if ('uRipple' in o.material.uniforms) sea = o.material;
    }
  });
  const material = sea as THREE.ShaderMaterial | null;
  if (!material) throw new Error('sea');
  const uniforms = {
    uDrops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) },
    uOut: { value: new THREE.Vector4() },
  };
  Object.assign(material.uniforms, uniforms);
  const mark = '  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));';
  if (!material.fragmentShader.includes(mark)) throw new Error('sea shader');
  material.fragmentShader = material.fragmentShader
    .replace(
      'void main() {',
      /* glsl */ `
uniform vec4 uDrops[${DROPS}];
uniform vec4 uOut;
vec2 openingRings(vec2 p) {
  vec2 s = vec2(0.);
  for (int i = 0; i < ${DROPS}; i++) {
    vec4 d = uDrops[i];
    if (d.w <= 0.) continue;
    vec2 q = p - d.xy;
    float r = length(q) + 1e-3, front = r - d.z * 1.15;
    s += q / r * cos(front * 9.) * exp(-front * front * 3.4) * d.w / (1. + r * .5);
  }
  if (uOut.w > .001) {
    vec2 q = p - uOut.xy;
    float r = length(q) + 1e-3;
    s += q / r * cos(r * 7.5 - uOut.z) * exp(-r * .42) * smoothstep(.05, .5, r) * uOut.w;
  }
  return s;
}
void main() {`,
    )
    .replace(mark, `  fine += openingRings(p) * .3;\n  slope += openingRings(p) * .3;\n${mark}`);
  material.needsUpdate = true;
  return {
    update(drops, body, out, time) {
      drops.forEach((d, i) => uniforms.uDrops.value[i]?.copy(d));
      const up = THREE.MathUtils.smoothstep(out, 0, 0.12);
      const gone = 1 - THREE.MathUtils.smoothstep(out, 0.55, 1);
      uniforms.uOut.value.set(body.x, body.z, time * 3 + out * 16, up * gone);
    },
  };
}
