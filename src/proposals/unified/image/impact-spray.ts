import * as THREE from 'three';

/** Two fans of droplets share a draw call. Each launch samples the impact
 * at its birth, so a falling drop never accelerates with the next burst. */
export function impactSpray(mobile: boolean) {
  const count = mobile ? 1350 : 2600;
  const seeds = new Float32Array(count * 3);
  let seed = 78132;
  for (let i = 0; i < seeds.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    seeds[i] = seed / 4294967296;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const uniforms = {
    clock: { value: 0 },
    ring: { value: new THREE.Vector4() },
    axis: { value: new THREE.Vector2() },
    pixels: { value: 0 },
  };
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
uniform float clock, pixels;
uniform vec4 ring;
uniform vec2 axis;
varying float opacity;
void main() {
  float side = float(gl_VertexID % 2) * 2. - 1.;
  float cycle = 1.24 + .18 * position.z;
  float age = mod(clock + cycle * position.x, cycle);
  float birth = clock - age;
  float surge = .5 + .5 * cos(3.73 * birth + side * 1.8 + .65 * sin(birth));
  float angle = 6.283185 * position.y;
  vec2 radial = vec2(cos(angle), sin(angle));
  float speed = 1.65 + 3.95 * position.z * (.56 + .44 * surge);
  float reach = .12 + .45 * (1. - position.z) + age * (1.35 + 1.6 * (1. - position.z));
  vec2 offset = side * axis * (ring.z + .19 + age * .72) + radial * reach;
  float y = .08 + age * (speed - 4.905 * age);
  vec4 eye = modelViewMatrix * vec4(ring.x + offset.x, y, ring.y + offset.y, 1.);
  gl_Position = projectionMatrix * eye;
  float diameter = mix(.053, .014, position.z) * mix(.58, 1.35, position.x);
  gl_PointSize = clamp(pixels * diameter * projectionMatrix[1][1] / max(.1, -eye.z), 1.2, 8.);
  opacity = ring.w * smoothstep(0., .16, y) * (.37 + .52 * surge);
}`,
      fragmentShader: /* glsl */ `
varying float opacity;
void main() {
  vec2 q = gl_PointCoord - .5;
  float coverage = 1. - smoothstep(.035, .25, dot(q,q));
  gl_FragColor = vec4(1., .92, .78, coverage * opacity);
}`,
    }),
  );
  points.frustumCulled = false;
  return { points, uniforms };
}
