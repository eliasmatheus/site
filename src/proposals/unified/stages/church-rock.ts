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
  // Grain along one direction, and the facets it makes under the raking light.
  vec2 r = mat2(0.82, 0.57, -0.57, 0.82) * p * vec2(1.4, 1.55);
  float h = abs(stone(r) - 0.45) + 0.24 * stone(r * 3.7) + 0.09 * stone(r * 12.0);
  vec3 rock = vec3(p.x, h * 0.33, p.y);
  vec3 n = normalize(cross(dFdx(rock), dFdy(rock)));
  float sheen = pow(max(0.0, dot(n, normalize(vec3(-0.38, 0.68, -0.6)))), 6.0);
  vec3 col = vec3(0.028, 0.034, 0.045) * (0.52 + h) + vec3(0.085, 0.105, 0.13) * sheen;
  float strata = stone(r * 0.7 + vec2(h, 0.0));
  col *= 0.48 + smoothstep(0.18, 0.64, strata);
  col += vec3(0.09, 0.054, 0.029) * max(0.0, n.x) * strata;
  // The glow around the first footing while it is traced.
  float dist = length(p - vec2(${(-HALF).toFixed(1)}, ${Z1.toFixed(1)}));
  col += vec3(1.0, 0.24, 0.035) * uTrace * exp(-dist * 1.25) * (0.3 + sheen * 2.0);
  float fog = length(cameraPosition - vWorld) * uFogDensity;
  col = mix(col, uFogColor, 1.0 - exp(-fog * fog));
  gl_FragColor = vec4(col, uOpacity);
}`,
  });
  // Keep the pad bed level. Outside it, break the silhouette into ridges
  // that actually run down into the water instead of cutting a flat mask.
  const geometry = new THREE.PlaneGeometry(36, 68, 36, 60);
  const positions = geometry.getAttribute('position');
  const mid = (Z1 + Z7) / 2;
  const noise = (i: number): number =>
    THREE.MathUtils.euclideanModulo(Math.sin(i * 71.31) * 4567.89, 1);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) + (noise(i) - 0.5) * 0.5;
    const z = mid - positions.getY(i) + (noise(i + 51) - 0.5) * 0.5;
    const side = Math.max(0, Math.abs(x) - HALF - 1);
    const end = Math.max(0, z - Z1 - 1, Z7 - z - 1);
    const d = Math.hypot(side, end * (z > Z1 ? 0.52 : 1));
    const rise = THREE.MathUtils.smoothstep(d, 0.8, 3.5);
    const edge = THREE.MathUtils.smoothstep(d + noise(i + 91) * 1.8, 5.5, 8);
    const h = rise * (0.03 + 0.33 * noise(i + 47)) - edge * 0.95;
    positions.setXYZ(i, x, mid - z, h);
  }
  const island = new THREE.Mesh(geometry, material);
  // Composite before the transparent drafting lines even when their bounding
  // centre sorts farther from the camera than this irregular mesh.
  island.renderOrder = -1;
  island.rotation.x = -Math.PI / 2;
  island.position.set(0, ROCK, mid);
  return { island, uniforms };
}
