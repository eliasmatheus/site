/**
 * The water that runs off him once he is out: drops falling from his boots to the sea. Where each
 * one is depends on the clock, how many there are on the climb.
 */
export function createDrips(count: number): {
  points: THREE.Points;
  update(suit: THREE.Object3D, on: number, time: number, pixels: number): void;
} {
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const uniforms = {
    uFeet: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uTime: { value: 0 },
    uOn: { value: 0 },
    uPixels: { value: 900 },
  };
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
uniform vec3 uFeet[2];
uniform float uTime, uOn, uPixels;
varying float vA;
void main() {
  vec3 from = position.x < .5 ? uFeet[0] : uFeet[1];
  from += (vec3(fract(position.x * 7.), .4 * fract(position.x * 13.), fract(position.x * 29.)) - .5) * .34;
  float beat = fract(uTime * (.55 + .3 * position.y) + position.z);
  vec3 p = from - vec3(0., 4.9 * beat * beat * 1.4, 0.);
  vec4 m = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * m;
  float px = .016 * projectionMatrix[1][1] * uPixels / max(.3, -m.z);
  gl_PointSize = max(2., px * (1. + 1.6 * beat));
  vA = step(position.y, uOn) * step(0., p.y) * smoothstep(0., .06, beat);
}`,
      fragmentShader: /* glsl */ `
varying float vA;
void main() {
  vec2 q = gl_PointCoord - .5;
  float r = length(q * vec2(3.4, 1.));
  gl_FragColor = vec4(vec3(.5, .62, .74) * vA * (1. - smoothstep(.12, .5, r)), 1.);
}`,
    }),
  );
  points.frustumCulled = false;
  return {
    points,
    update(suit, on, time, pixels) {
      points.visible = on > 0.01;
      if (!points.visible) return;
      uniforms.uFeet.value[0]?.set(0.2, -0.95, -0.2);
      uniforms.uFeet.value[1]?.set(-0.2, -0.95, -0.2);
      for (const f of uniforms.uFeet.value) suit.localToWorld(f);
      uniforms.uTime.value = time;
      uniforms.uOn.value = on;
      uniforms.uPixels.value = pixels * 0.5;
    },
  };
}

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
    s += q / r * cos(r * 6.5 - uOut.z) * exp(-r * .62) * smoothstep(.05, .5, r) * uOut.w * .6;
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
      const gone = 1 - THREE.MathUtils.smoothstep(out, 0.3, 0.9);
      uniforms.uOut.value.set(body.x, body.z, time * 2.2 + out * 16, up * gone);
    },
  };
}
