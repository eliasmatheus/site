/**
 * The monolithic 3D architectural ring anchored deep in the tidal bed.
 * Slim brushed obsidian-steel structural bezel + recessed incandescent tungsten light channel +
 * restrained Tyndall atmospheric mist + submerged warm pier glow.
 */
import * as THREE from 'three';
import { RING_PIERS, RING_RADIUS, RING_X, RING_Y, RING_YAW, RING_Z } from './constants';

const FILAMENT_VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = viewMatrix * wp;
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FILAMENT_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSilver;
uniform float uGain;
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec3 vWorldPos;

void main() {
  vec3 v = normalize(vViewPos);
  float facing = pow(clamp(abs(dot(normalize(vNormal), v)), 0.0, 1.0), 0.42);
  float breath = 0.96 + 0.04 * sin(uTime * 0.55 + vWorldPos.x * 0.4);
  vec3 warmCore = vec3(3.8, 2.25, 1.28);
  vec3 warmEdge = vec3(2.05, 0.68, 0.24);
  vec3 coolCore = vec3(1.55, 2.1, 2.95);
  vec3 coolEdge = vec3(0.52, 0.86, 1.45);
  vec3 core = mix(warmCore, coolCore, uSilver);
  vec3 edge = mix(warmEdge, coolEdge, uSilver);
  vec3 col = mix(edge, core, facing) * breath * uGain;
  float submerged = smoothstep(0.04, -0.35, vWorldPos.y);
  col *= mix(1.0, 0.34, submerged);
  gl_FragColor = vec4(col, 1.0);
}`;

const MIST_VERTEX = /* glsl */ `
varying vec2 vLocal;
varying vec3 vWorld;
void main() {
  vLocal = position.xy;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const MIST_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSilver;
uniform float uCrossing;
uniform float uGain;
varying vec2 vLocal;
varying vec3 vWorld;

float hash(vec2 p) {
  vec3 m = fract(p.xyx * 0.1031);
  m += dot(m, m.yzx + 33.33);
  return fract((m.x + m.y) * m.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x),
    f.y
  );
}

void main() {
  if (vWorld.y < -0.02) discard;
  float r = length(vLocal);
  float dRing = abs(r - ${RING_RADIUS.toFixed(2)});

  vec2 wind = vec2(uTime * 0.12, uTime * 0.025);
  float n1 = noise(vLocal * 0.55 - wind);
  float n2 = noise(vLocal * 1.4 + wind * 1.2 + n1 * 0.6);
  float mist = smoothstep(0.22, 0.9, n1 * 0.65 + n2 * 0.35);

  // Subtle architectural Tyndall halo hugging the incandescent ring.
  float halo = 0.22 * exp(-dRing * 1.65) + 0.055 * exp(-dRing * 0.45);
  float waterFade = smoothstep(-0.02, 0.38, vWorld.y);
  float lowMist = exp(-abs(vWorld.y - 0.32) * 2.1) * exp(-vLocal.x * vLocal.x * 0.055) * mist * 0.12;

  // Restrained crossing veil so the emerging concrete church remains legible through the ring.
  float inside = 1.0 - smoothstep(${(RING_RADIUS - 0.6).toFixed(2)}, ${(RING_RADIUS + 0.15).toFixed(2)}, r);
  float veil = inside * uCrossing * (0.25 + 0.75 * mist) * 0.28;

  vec3 warm = vec3(1.0, 0.44, 0.18);
  vec3 cool = vec3(0.52, 0.78, 1.05);
  vec3 tint = mix(warm, cool, uSilver);

  float outerCut = 1.0 - smoothstep(8.2, 11.4, r);
  vec3 col = tint * (halo * (0.68 + 0.45 * mist) + lowMist + veil) * waterFade * outerCut * uGain;
  gl_FragColor = vec4(col, 1.0);
}`;

const PIER_GLOW_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PIER_GLOW_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSilver;
uniform float uGain;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float pulse = 0.92 + 0.08 * sin(uTime * 1.25 - r * 5.0);
  float core = exp(-r * r * 8.0) * 0.46 + exp(-r * 3.4) * 0.14;
  vec3 col = mix(vec3(1.0, 0.44, 0.17), vec3(0.52, 0.8, 1.05), uSilver) * core * pulse * uGain;
  gl_FragColor = vec4(col, 1.0);
}`;

export interface ArchitecturalRing {
  group: THREE.Group;
  center: THREE.Vector3;
  update(opts: { time: number; silver: number; crossing: number; gain: number }): void;
  dispose(): void;
}

export function createArchitecturalRing(mobile: boolean): ArchitecturalRing {
  const group = new THREE.Group();
  group.name = 'architectural-ring';

  const ringRoot = new THREE.Group();
  ringRoot.position.set(RING_X, RING_Y, RING_Z);
  ringRoot.rotation.y = RING_YAW;
  group.add(ringRoot);

  // 1. Slimmer, sculptural dark brushed obsidian-steel outer structural casing.
  const outerGeo = new THREE.TorusGeometry(RING_RADIUS, 0.098, mobile ? 14 : 20, mobile ? 96 : 144);
  const outerMat = new THREE.MeshStandardMaterial({
    color: 0x121720,
    roughness: 0.36,
    metalness: 0.72,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  ringRoot.add(outerMesh);

  // 2. Recessed inner incandescent tungsten light filament channel.
  const filamentUniforms = {
    uTime: { value: 0 },
    uSilver: { value: 0 },
    uGain: { value: 1 },
  };
  const innerGeo = new THREE.TorusGeometry(
    RING_RADIUS - 0.072,
    0.048,
    mobile ? 12 : 16,
    mobile ? 96 : 144,
  );
  const innerMat = new THREE.ShaderMaterial({
    vertexShader: FILAMENT_VERTEX,
    fragmentShader: FILAMENT_FRAGMENT,
    uniforms: filamentUniforms,
  });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  ringRoot.add(innerMesh);

  // 3. Soft Tyndall atmospheric mist plane inside & around the ring.
  const mistUniforms = {
    uTime: { value: 0 },
    uSilver: { value: 0 },
    uCrossing: { value: 0 },
    uGain: { value: 1 },
  };
  const mistGeo = new THREE.PlaneGeometry(23, 23);
  const mistMat = new THREE.ShaderMaterial({
    vertexShader: MIST_VERTEX,
    fragmentShader: MIST_FRAGMENT,
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.renderOrder = 4;
  ringRoot.add(mistMesh);

  // 4. Submerged warm scatter discs right where the two ring piers intersect y = 0.
  const pierUniforms = {
    uTime: { value: 0 },
    uSilver: { value: 0 },
    uGain: { value: 1 },
  };
  const pierGeo = new THREE.PlaneGeometry(3.2, 3.2);
  pierGeo.rotateX(-Math.PI / 2);
  const pierMat = new THREE.ShaderMaterial({
    vertexShader: PIER_GLOW_VERTEX,
    fragmentShader: PIER_GLOW_FRAGMENT,
    uniforms: pierUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const [px, pz] of RING_PIERS) {
    const disc = new THREE.Mesh(pierGeo, pierMat);
    disc.position.set(px, 0.012, pz);
    disc.renderOrder = 3;
    group.add(disc);
  }

  const center = new THREE.Vector3(RING_X, RING_Y, RING_Z);

  return {
    group,
    center,
    update({ time, silver, crossing, gain }) {
      group.visible = gain > 0.005;
      if (!group.visible) return;
      filamentUniforms.uTime.value = time;
      filamentUniforms.uSilver.value = silver;
      filamentUniforms.uGain.value = gain;
      mistUniforms.uTime.value = time;
      mistUniforms.uSilver.value = silver;
      mistUniforms.uCrossing.value = crossing;
      mistUniforms.uGain.value = gain;
      pierUniforms.uTime.value = time;
      pierUniforms.uSilver.value = silver;
      pierUniforms.uGain.value = gain;
    },
    dispose() {
      outerGeo.dispose();
      outerMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      pierGeo.dispose();
      pierMat.dispose();
    },
  };
}
