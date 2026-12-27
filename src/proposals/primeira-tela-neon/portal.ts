/**
 * The new R2 centerpiece: a monumental cast-in-place board-formed concrete architectural portal
 * (Tadao Ando / brutalist coastal threshold) anchored solidly beneath y = 0 in the tidal mirror.
 *
 * Replaces the R1/production glowing orange ring with real architectural concrete massing,
 * PBR formwork seams & tie-rod holes, wet tidal darkening at the base, and a razor-thin recessed
 * warm alabaster light-slit inside the inner jambs & soffit that expands naturally into the six
 * concrete portal frames of the church (Stop 01, no bell tower).
 */
import * as THREE from 'three';
import {
  PORTAL_CLEAR_H,
  PORTAL_CLEAR_W,
  PORTAL_LIGHT_Y,
  PORTAL_LINTEL_H,
  PORTAL_PIER_D,
  PORTAL_PIER_W,
  PORTAL_PIERS,
  PORTAL_X,
  PORTAL_YAW,
  PORTAL_Z,
} from './constants';
import type { PbrSet } from './textures';

const SLIT_VERTEX = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SLIT_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCool;
uniform float uGain;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  // Subtle incandescent breath across the recessed architectural light channel.
  float breath = 0.96 + 0.04 * sin(uTime * 0.5 + vWorldPos.y * 0.35);
  vec3 warmCore = vec3(3.1, 2.35, 1.65);
  vec3 coolCore = vec3(1.5, 2.05, 2.85);
  vec3 col = mix(warmCore, coolCore, uCool) * breath * uGain;
  // Soften slightly right where the slit plunges below the y = 0 tidal line.
  float sub = smoothstep(0.05, -0.3, vWorldPos.y);
  col *= mix(1.0, 0.35, sub);
  gl_FragColor = vec4(col, 1.0);
}`;

const SHAFT_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SHAFT_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCool;
uniform float uCrossing;
uniform float uGain;
varying vec2 vUv;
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
  if (vWorld.y < 0.0) discard;
  vec2 c = vUv * 2.0 - 1.0;
  // Soft rectangular volumetric mist glow hugging the inner concrete jambs & lintel soffit.
  float edgeX = smoothstep(0.98, 0.72, abs(c.x));
  float edgeY = smoothstep(0.99, 0.76, c.y) * smoothstep(-1.0, -0.82, c.y);
  float borderGlow = exp(-abs(abs(c.x) - 0.88) * 9.0) + exp(-abs(c.y - 0.88) * 9.0);

  vec2 wind = vec2(uTime * 0.09, uTime * 0.02);
  float n1 = noise(vUv * vec2(3.6, 4.4) - wind);
  float n2 = noise(vUv * vec2(8.5, 9.2) + wind * 1.4 + n1 * 0.5);
  float mist = smoothstep(0.18, 0.88, n1 * 0.65 + n2 * 0.35);

  float apertureMist = edgeX * edgeY * mist * (0.095 + 0.18 * uCrossing);
  float frameHalo = borderGlow * edgeX * edgeY * (0.14 + 0.16 * mist);
  float waterFade = smoothstep(0.0, 0.45, vWorld.y);

  vec3 warm = vec3(1.0, 0.74, 0.48);
  vec3 cool = vec3(0.58, 0.82, 1.05);
  vec3 tint = mix(warm, cool, uCool);

  gl_FragColor = vec4(tint * (apertureMist + frameHalo) * waterFade * uGain, 1.0);
}`;

const PIER_WASH_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PIER_WASH_FRAGMENT = /* glsl */ `
uniform float uCool;
uniform float uGain;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float glow = exp(-r * r * 6.5) * 0.24 + exp(-r * 3.0) * 0.08;
  vec3 tint = mix(vec3(1.0, 0.72, 0.45), vec3(0.55, 0.8, 1.05), uCool);
  gl_FragColor = vec4(tint * glow * uGain, 1.0);
}`;

function createConcreteMaterial(concretePbr: PbrSet): {
  material: THREE.MeshStandardMaterial;
  uniforms: { uTime: THREE.IUniform<number> };
} {
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({
    color: 0xc2ccd8,
    roughness: 0.74,
    metalness: 0.05,
  });
  material.customProgramCacheKey = () => 'neon-r2-board-concrete';
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uAlb'] = { value: concretePbr.albedo };
    shader.uniforms['uNrm'] = { value: concretePbr.normal };
    shader.uniforms['uArm'] = { value: concretePbr.arm };
    shader.uniforms['uTime'] = uniforms.uTime;

    shader.vertexShader =
      'varying vec3 vConcPos;\nvarying vec3 vConcNorm;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vConcPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vConcNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader =
      `uniform sampler2D uAlb;
      uniform sampler2D uNrm;
      uniform sampler2D uArm;
      uniform float uTime;
      varying vec3 vConcPos;
      varying vec3 vConcNorm;
      vec3 cTri(sampler2D t, vec3 p, vec3 w) {
        return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z;
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 cw = pow(abs(vConcNorm), vec3(6.0));
          cw /= max(cw.x + cw.y + cw.z, 1e-4);
          vec3 cp = vConcPos * 0.28;
          vec3 cAlb = pow(max(cTri(uAlb, cp, cw), vec3(0.0)), vec3(2.2));
          vec3 cArm = cTri(uArm, cp, cw);
          // Dark capillary tide line soaking up the bottom 0.65 m of both monolithic piers.
          float lap = 0.015 * sin(uTime * 0.9 + vConcPos.x * 0.7);
          float tideWet = 1.0 - smoothstep(0.02, 0.68 + 0.14 * cArm.b, vConcPos.y - lap);
          // Subtle rainwater darkening right beneath the lintel soffit.
          float lintelShade = 1.0 - 0.18 * exp(-abs(vConcPos.y - ${PORTAL_CLEAR_H.toFixed(2)}) * 1.4);
          diffuseColor.rgb *= cAlb * (0.72 + 0.48 * cArm.r) * lintelShade * mix(1.0, 0.36, tideWet) * 2.15;
          `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(clamp(cArm.g, 0.46, 0.88), 0.16, tideWet);
          `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 nX = texture2D(uNrm, cp.zy).xyz * 2.0 - 1.0;
          vec3 nY = texture2D(uNrm, cp.xz).xyz * 2.0 - 1.0;
          vec3 nZ = texture2D(uNrm, cp.xy).xyz * 2.0 - 1.0;
          vec3 wn = normalize(
            vec3(vConcNorm.x, nX.y * 0.9 + vConcNorm.y, nX.x * 0.9 + vConcNorm.z) * cw.x +
            vec3(nY.x * 0.9 + vConcNorm.x, vConcNorm.y, nY.y * 0.9 + vConcNorm.z) * cw.y +
            vec3(nZ.x * 0.9 + vConcNorm.x, nZ.y * 0.9 + vConcNorm.y, vConcNorm.z) * cw.z
          );
          normal = normalize(mat3(viewMatrix) * wn);
          `,
        );
  };
  return { material, uniforms };
}

export interface ArchitecturalPortal {
  group: THREE.Group;
  center: THREE.Vector3;
  update(opts: { time: number; cool: number; crossing: number; gain: number }): void;
  dispose(): void;
}

export function createArchitecturalPortal(concretePbr: PbrSet): ArchitecturalPortal {
  const group = new THREE.Group();
  group.name = 'architectural-portal';

  const root = new THREE.Group();
  root.position.set(PORTAL_X, 0, PORTAL_Z);
  root.rotation.y = PORTAL_YAW;
  group.add(root);

  const concrete = createConcreteMaterial(concretePbr);
  const pierHeight = PORTAL_CLEAR_H + PORTAL_LINTEL_H + 1.4; // Sunk 1.4 m below y = 0 waterline!
  const pierGeo = new THREE.BoxGeometry(PORTAL_PIER_W, pierHeight, PORTAL_PIER_D);
  const halfSpan = PORTAL_CLEAR_W * 0.5 + PORTAL_PIER_W * 0.5;

  // Left & right monolithic board-formed cast concrete piers.
  const leftPier = new THREE.Mesh(pierGeo, concrete.material);
  leftPier.position.set(-halfSpan, pierHeight * 0.5 - 1.4, 0);
  const rightPier = new THREE.Mesh(pierGeo, concrete.material);
  rightPier.position.set(halfSpan, pierHeight * 0.5 - 1.4, 0);

  // Heavy cantilevered architectural concrete lintel spanning the opening with subtle overhang.
  const lintelW = PORTAL_CLEAR_W + PORTAL_PIER_W * 2 + 0.55;
  const lintelGeo = new THREE.BoxGeometry(lintelW, PORTAL_LINTEL_H, PORTAL_PIER_D + 0.14);
  const lintel = new THREE.Mesh(lintelGeo, concrete.material);
  lintel.position.set(0, PORTAL_CLEAR_H + PORTAL_LINTEL_H * 0.5, 0);

  // Subtle submerged concrete footing plinths stepping slightly outward at y = 0.08 m for grounded weight.
  const plinthGeo = new THREE.BoxGeometry(PORTAL_PIER_W + 0.42, 0.72, PORTAL_PIER_D + 0.42);
  const leftPlinth = new THREE.Mesh(plinthGeo, concrete.material);
  leftPlinth.position.set(-halfSpan, -0.22, 0);
  const rightPlinth = new THREE.Mesh(plinthGeo, concrete.material);
  rightPlinth.position.set(halfSpan, -0.22, 0);

  root.add(leftPier, rightPier, lintel, leftPlinth, rightPlinth);

  // Recessed razor-thin warm alabaster architectural light-slit lining the inner jambs & soffit.
  const slitUniforms = {
    uTime: { value: 0 },
    uCool: { value: 0 },
    uGain: { value: 1 },
  };
  const slitMat = new THREE.ShaderMaterial({
    vertexShader: SLIT_VERTEX,
    fragmentShader: SLIT_FRAGMENT,
    uniforms: slitUniforms,
  });

  const slitThick = 0.09;
  const slitDepth = 0.12;
  const jambH = PORTAL_CLEAR_H + 0.6;
  const jambGeo = new THREE.BoxGeometry(slitThick, jambH, slitDepth);
  const soffitGeo = new THREE.BoxGeometry(PORTAL_CLEAR_W + slitThick, slitThick, slitDepth);

  const leftSlit = new THREE.Mesh(jambGeo, slitMat);
  leftSlit.position.set(-PORTAL_CLEAR_W * 0.5 + slitThick * 0.5, jambH * 0.5 - 0.6, 0.18);
  const rightSlit = new THREE.Mesh(jambGeo, slitMat);
  rightSlit.position.set(PORTAL_CLEAR_W * 0.5 - slitThick * 0.5, jambH * 0.5 - 0.6, 0.18);
  const topSlit = new THREE.Mesh(soffitGeo, slitMat);
  topSlit.position.set(0, PORTAL_CLEAR_H - slitThick * 0.5, 0.18);
  root.add(leftSlit, rightSlit, topSlit);

  // Soft volumetric mist light veil breathing gently inside the portal opening.
  const shaftUniforms = {
    uTime: { value: 0 },
    uCool: { value: 0 },
    uCrossing: { value: 0 },
    uGain: { value: 1 },
  };
  const shaftGeo = new THREE.PlaneGeometry(PORTAL_CLEAR_W + 0.4, PORTAL_CLEAR_H + 0.3);
  const shaftMat = new THREE.ShaderMaterial({
    vertexShader: SHAFT_VERTEX,
    fragmentShader: SHAFT_FRAGMENT,
    uniforms: shaftUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shaft = new THREE.Mesh(shaftGeo, shaftMat);
  shaft.position.set(0, PORTAL_CLEAR_H * 0.5, 0.06);
  shaft.renderOrder = 4;
  root.add(shaft);

  // Subtle submerged water-surface light wash right around the inner faces of the two concrete piers.
  const washUniforms = { uCool: { value: 0 }, uGain: { value: 1 } };
  const washGeo = new THREE.PlaneGeometry(3.4, 3.4);
  washGeo.rotateX(-Math.PI / 2);
  const washMat = new THREE.ShaderMaterial({
    vertexShader: PIER_WASH_VERTEX,
    fragmentShader: PIER_WASH_FRAGMENT,
    uniforms: washUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const [px, pz] of PORTAL_PIERS) {
    const w = new THREE.Mesh(washGeo, washMat);
    w.position.set(px, 0.015, pz);
    w.renderOrder = 3;
    group.add(w);
  }

  const center = new THREE.Vector3(PORTAL_X, PORTAL_LIGHT_Y, PORTAL_Z);

  return {
    group,
    center,
    update({ time, cool, crossing, gain }) {
      group.visible = gain > 0.005;
      if (!group.visible) return;
      concrete.uniforms.uTime.value = time;
      slitUniforms.uTime.value = time;
      slitUniforms.uCool.value = cool;
      slitUniforms.uGain.value = gain;
      shaftUniforms.uTime.value = time;
      shaftUniforms.uCool.value = cool;
      shaftUniforms.uCrossing.value = crossing;
      shaftUniforms.uGain.value = gain;
      washUniforms.uCool.value = cool;
      washUniforms.uGain.value = gain;
    },
    dispose() {
      pierGeo.dispose();
      lintelGeo.dispose();
      plinthGeo.dispose();
      concrete.material.dispose();
      jambGeo.dispose();
      soffitGeo.dispose();
      slitMat.dispose();
      shaftGeo.dispose();
      shaftMat.dispose();
      washGeo.dispose();
      washMat.dispose();
    },
  };
}
