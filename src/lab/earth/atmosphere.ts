/**
 * What makes the air visible: dust drifting in the wind, lit when it is between the eye and
 * the Sun, and a low mist that crawls over the sand.
 */
import * as THREE from 'three';

const DUST_VERTEX = `
attribute float aSeed;
uniform float uTime, uPx;
uniform vec3 uSun;
varying float vA;
void main() {
  vec3 p = position;
  // Wind towards +x with a slow swirl; wrap inside the box.
  p.x += uTime * (0.35 + aSeed * 0.4) + sin(uTime * 0.3 + aSeed * 40.0) * 0.4;
  p.y += sin(uTime * 0.5 + aSeed * 90.0) * 0.12;
  p.z += cos(uTime * 0.23 + aSeed * 70.0) * 0.3;
  p.x = mod(p.x + 14.0, 28.0) - 14.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  gl_PointSize = uPx * (1.0 + aSeed * 2.2) * 14.0 / max(dist, 0.5);
  vec3 toP = normalize((modelMatrix * vec4(p, 1.0)).xyz - cameraPosition);
  float forward = pow(max(dot(toP, uSun), 0.0), 3.0);
  vA = (0.18 + 1.8 * forward) * smoothstep(0.3, 1.5, dist) * smoothstep(26.0, 8.0, dist);
}`;

const DUST_FRAGMENT = `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.0, 1.0, d)) * vA;
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.72) * a * 0.35, 1.0);
}`;

export function createDust(sun: THREE.Vector3, pixelRatio: number, count = 1400) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 28;
    pos[i * 3 + 1] = Math.pow(Math.random(), 1.8) * 4;
    pos[i * 3 + 2] = 5 - Math.random() * 24;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERTEX,
    fragmentShader: DUST_FRAGMENT,
    uniforms: { uTime: { value: 0 }, uPx: { value: pixelRatio }, uSun: { value: sun } },
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return {
    object: points,
    update(t: number) {
      const u = mat.uniforms['uTime'];
      if (u) u.value = t;
    },
  };
}

const MIST_VERTEX = `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const MIST_FRAGMENT = `
uniform float uTime;
uniform vec3 uColor;
varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.07; a *= 0.5; } return s; }
void main() {
  vec2 p = vWorld.xz * 0.09 + vec2(-uTime * 0.05, uTime * 0.01);
  float n = fbm(p + fbm(p * 1.7 + uTime * 0.02) * 1.5);
  float dist = length(vWorld.xz - cameraPosition.xz);
  float a = smoothstep(0.35, 0.85, n) * 0.38 * smoothstep(2.0, 9.0, dist) * smoothstep(160.0, 60.0, dist);
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

export function createMist(color: THREE.Color, heights = [0.35, 0.9]) {
  const group = new THREE.Group();
  const mats: THREE.ShaderMaterial[] = [];
  for (const [i, h] of heights.entries()) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: MIST_VERTEX,
      fragmentShader: MIST_FRAGMENT,
      uniforms: { uTime: { value: i * 40 }, uColor: { value: color } },
      transparent: true,
      depthWrite: false,
    });
    mats.push(mat);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(0, h, -100);
    group.add(plane);
  }
  return {
    object: group,
    update(t: number) {
      for (const [i, m] of mats.entries()) {
        const u = m.uniforms['uTime'];
        if (u) u.value = t * (1 + i * 0.4) + i * 40;
      }
    },
  };
}
