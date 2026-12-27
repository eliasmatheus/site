/**
 * Living coastal ambience ("ambiencia e vida pequena no quadro"):
 *  1) Layered low-lying drifting sea-fog banks gliding silently over the tidal channel
 *     (depth separation between outcrop, portal, and distant cliffs).
 *  2) Fine drifting coastal mist motes catching pale pre-dawn light & portal glow.
 *  3) Four tiny distant coastal bird silhouettes gliding lazily high in the misty air.
 */
import * as THREE from 'three';
import { PORTAL_X, PORTAL_Z } from './constants';

const FOG_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FOG_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vUv;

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
  vec2 q = vUv;
  float t = uTime * (0.04 + uSeed * 0.015);
  float n1 = noise(vec2(q.x * 4.2 - t, q.y * 2.4 + uSeed * 5.0));
  float n2 = noise(vec2(q.x * 8.8 - t * 1.4, q.y * 5.2 - uSeed * 3.0) + n1 * 0.6);
  float cloud = smoothstep(0.28, 0.85, n1 * 0.62 + n2 * 0.38);

  // Soft edges on all four borders so fog cards never show straight boundaries.
  float edgeX = smoothstep(0.0, 0.25, q.x) * (1.0 - smoothstep(0.75, 1.0, q.x));
  float edgeY = smoothstep(0.0, 0.28, q.y) * (1.0 - smoothstep(0.42, 1.0, q.y));
  float alpha = cloud * edgeX * edgeY * uOpacity;
  gl_FragColor = vec4(uColor, alpha);
}`;

const MOTE_VERTEX = /* glsl */ `
attribute float aPhase;
attribute float aSize;
uniform float uTime;
uniform float uPx;
uniform float uReduced;
varying float vAlpha;

void main() {
  vec3 pos = position;
  float t = uReduced > 0.5 ? 0.0 : uTime;
  pos.x += sin(t * 0.32 + aPhase) * 0.55 + mod(t * 0.14 + aPhase * 2.0, 18.0) - 9.0;
  pos.y += cos(t * 0.25 + aPhase * 1.3) * 0.22;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((aSize * uPx * 22.0) / dist, 1.0, 4.5);
  float twinkle = 0.55 + 0.45 * sin(t * 0.9 + aPhase * 3.1);
  vAlpha = smoothstep(26.0, 4.0, dist) * smoothstep(1.2, 3.2, dist) * twinkle * 0.26;
}`;

const MOTE_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float soft = (1.0 - smoothstep(0.0, 1.0, d));
  gl_FragColor = vec4(uTint, soft * soft * vAlpha);
}`;

const BIRD_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uPhase;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 pos = position;
  // Subtle wing flap on the outer wing tips (|position.x| > 0.05).
  float wing = abs(pos.x);
  pos.y += sin(uTime * 5.2 + uPhase) * wing * 0.42;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;

const BIRD_FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(0.08, 0.11, 0.15, uOpacity);
}`;

export interface CoastalAtmosphere {
  group: THREE.Group;
  update(opts: { time: number; church: number; fogColor: THREE.Color }): void;
  dispose(): void;
}

export function createCoastalAtmosphere(
  mobile: boolean,
  reduced: boolean,
  pixelRatio: number,
): CoastalAtmosphere {
  const group = new THREE.Group();
  group.name = 'coastal-atmosphere';

  // 1. Layered drifting coastal sea-fog banks at staggered depths across the channel.
  const fogGeo = new THREE.PlaneGeometry(1, 1);
  const fogUniformsList: {
    uTime: THREE.IUniform<number>;
    uSeed: THREE.IUniform<number>;
    uOpacity: THREE.IUniform<number>;
    uColor: THREE.IUniform<THREE.Color>;
  }[] = [];
  const fogMats: THREE.ShaderMaterial[] = [];

  const banks: readonly {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    op: number;
    seed: number;
  }[] = [
    // Soft translucent sea-mist behind the concrete portal between the distant coastal cliffs.
    { x: PORTAL_X - 2, y: 2.2, z: PORTAL_Z - 11.5, w: 42, h: 6.4, op: 0.18, seed: 0.4 },
    // Airy sea-fog ribbon drifting gently just in front of the left cliff foot.
    { x: -12.5, y: 1.5, z: -15.5, w: 24, h: 4.4, op: 0.17, seed: 1.3 },
    // Subtle luminous mist passing softly along the right far promontory.
    { x: 14.0, y: 1.8, z: -24.0, w: 28, h: 4.8, op: 0.16, seed: 2.2 },
  ];

  for (const b of banks) {
    const uniforms = {
      uTime: { value: 0 },
      uSeed: { value: b.seed },
      uOpacity: { value: b.op },
      uColor: { value: new THREE.Color(0x3e4c5c) },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: FOG_VERTEX,
      fragmentShader: FOG_FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(fogGeo, mat);
    mesh.position.set(b.x, b.y, b.z);
    mesh.scale.set(b.w, b.h, 1);
    mesh.renderOrder = 3;
    group.add(mesh);
    fogUniformsList.push(uniforms);
    fogMats.push(mat);
  }

  // 2. Fine atmospheric coastal mist motes floating lazily in the pre-dawn air.
  const moteCount = reduced ? 0 : mobile ? 90 : 180;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  const moteSize = new Float32Array(moteCount);
  let seed = 1337;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rnd() - 0.5) * 18;
    motePos[i * 3 + 1] = 0.4 + rnd() * 5.2;
    motePos[i * 3 + 2] = -2.0 - rnd() * 19.0;
    motePhase[i] = rnd() * Math.PI * 2;
    moteSize[i] = 0.65 + rnd() * 1.1;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhase, 1));
  moteGeo.setAttribute('aSize', new THREE.BufferAttribute(moteSize, 1));
  const moteUniforms = {
    uTime: { value: 0 },
    uPx: { value: Math.min(pixelRatio, 2) },
    uReduced: { value: reduced ? 1 : 0 },
    uTint: { value: new THREE.Color(0xcfd8e3) },
  };
  const moteMat = new THREE.ShaderMaterial({
    vertexShader: MOTE_VERTEX,
    fragmentShader: MOTE_FRAGMENT,
    uniforms: moteUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.renderOrder = 5;
  group.add(motes);

  // 3. Four tiny distant sea-bird silhouettes gliding lazily across the upper misty channel.
  const birdGeo = new THREE.BufferGeometry();
  // Clean minimal gull V-wing silhouette (two triangles).
  birdGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.22, 0.03, 0, 0, 0, 0.04, 0, 0, -0.04, 0.22, 0.03, 0, 0, 0, -0.04, 0, 0, 0.04],
      3,
    ),
  );
  birdGeo.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 0.5, 1, 0.5, 0, 1, 0, 0.5, 0, 0.5, 1], 2),
  );

  const birds: {
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    baseX: number;
    baseY: number;
    baseZ: number;
    speed: number;
    phase: number;
  }[] = [];

  if (!reduced) {
    const flockSpecs: readonly [number, number, number, number, number][] = [
      [-6.5, 7.8, -23.0, 0.42, 0.0],
      [-7.9, 8.2, -24.2, 0.39, 1.4],
      [-5.4, 7.5, -25.1, 0.45, 2.7],
      [-9.1, 8.6, -26.5, 0.36, 4.1],
    ];
    for (const [bx, by, bz, sp, ph] of flockSpecs) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: BIRD_VERTEX,
        fragmentShader: BIRD_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: ph },
          uOpacity: { value: 0.52 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(birdGeo, mat);
      mesh.position.set(bx, by, bz);
      group.add(mesh);
      birds.push({ mesh, mat, baseX: bx, baseY: by, baseZ: bz, speed: sp, phase: ph });
    }
  }

  return {
    group,
    update({ time, church, fogColor }) {
      const mistTint = fogColor.clone().multiplyScalar(1.95).lerp(new THREE.Color(0x8899ab), 0.35);
      for (const u of fogUniformsList) {
        u.uTime.value = reduced ? 0 : time;
        u.uColor.value.copy(mistTint);
      }
      moteUniforms.uTime.value = time;
      const birdVis = 1 - THREE.MathUtils.smoothstep(church, 0.1, 0.65);
      for (const b of birds) {
        b.mesh.visible = birdVis > 0.02;
        if (!b.mesh.visible) continue;
        const loopX = ((time * b.speed + b.phase * 3.5) % 28) - 14;
        b.mesh.position.set(
          b.baseX + loopX,
          b.baseY + Math.sin(time * 0.55 + b.phase) * 0.25,
          b.baseZ + Math.cos(time * 0.3 + b.phase) * 0.6,
        );
        const uTime = b.mat.uniforms['uTime'];
        const uOpacity = b.mat.uniforms['uOpacity'];
        if (uTime) uTime.value = time;
        if (uOpacity) uOpacity.value = 0.52 * birdVis;
      }
    },
    dispose() {
      fogGeo.dispose();
      for (const m of fogMats) m.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      birdGeo.dispose();
      for (const b of birds) b.mat.dispose();
    },
  };
}
