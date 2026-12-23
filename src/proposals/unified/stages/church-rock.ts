/**
 * The rock the church stands on: a dark bearing surface just above the water with a broken
 * shoreline, the raking light of the night on its grain, and the glow where the first footing
 * (S1) is traced before the frame is cast. No second water or sky pass: the sea around it is the
 * scene's own, and it takes the same fog as the church.
 *
 * Owner: Astra.
 */
import * as THREE from 'three';
import { HALF, ROCK, Z1, Z7 } from './church-plan';

export interface Rock {
  island: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  uniforms: {
    uOpacity: { value: number };
    uTrace: { value: number };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
  };
}

export function createRock(): Rock {
  const uniforms: Rock['uniforms'] = {
    uOpacity: { value: 0 },
    uTrace: { value: 0 },
    // The scene's FogExp2, as the church's own shaders take it (church-build.ts, churchFog).
    uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vWorld = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: /* glsl */ `
uniform float uOpacity, uTrace, uFogDensity;
uniform vec3 uFogColor;
varying vec3 vWorld;
float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float stone(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
void main() {
  vec2 p = vWorld.xz;
  // The shoreline: a rounded box around the church, broken by two octaves of noise.
  vec2 edge = abs(p - vec2(0.0, ${((Z1 + Z7) / 2).toFixed(1)})) - vec2(8.0, 19.0);
  float coast = length(max(edge, vec2(0.0))) - 2.0 - stone(p * 0.45) * 3.0 - stone(p * 2.0);
  if (coast > 0.0) discard;
  // Grain along one direction, and the facets it makes under the raking light.
  vec2 r = mat2(0.82, 0.57, -0.57, 0.82) * p * vec2(1.0, 2.3);
  float h = abs(stone(r) - 0.45) + 0.24 * stone(r * 3.7) + 0.09 * stone(r * 12.0);
  vec3 rock = vec3(p.x, h * 0.33, p.y);
  vec3 n = normalize(cross(dFdx(rock), dFdy(rock)));
  float sheen = pow(max(0.0, dot(n, normalize(vec3(-0.38, 0.68, -0.6)))), 6.0);
  vec3 col = vec3(0.011, 0.018, 0.026) * (0.4 + h) + vec3(0.048, 0.065, 0.085) * sheen;
  // The glow around the first footing while it is traced.
  float dist = length(p - vec2(${(-HALF).toFixed(1)}, ${Z1.toFixed(1)}));
  col += vec3(1.0, 0.24, 0.035) * uTrace * exp(-dist * 1.25) * (0.3 + sheen * 2.0);
  float fog = length(cameraPosition - vWorld) * uFogDensity;
  col = mix(col, uFogColor, 1.0 - exp(-fog * fog));
  gl_FragColor = vec4(col, uOpacity * smoothstep(0.0, 0.35, -coast));
}`,
  });
  const island = new THREE.Mesh(new THREE.PlaneGeometry(32, 52), material);
  island.rotation.x = -Math.PI / 2;
  island.position.set(0, ROCK, (Z1 + Z7) / 2);
  return { island, uniforms };
}
