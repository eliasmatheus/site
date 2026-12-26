/**
 * Procedural deep blue-hour twilight sky dome and astronomical J2000 starfield.
 * No eclipse on frame 0 and no painted storm bitmap: deep mineral slate zenith, restrained
 * dusk-ash horizon, slow-drifting volumetric cloud veils, and seamless mist fusion at e = 0.
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;

function equatorialToLocal(latDeg: number, lstHours: number, yawDeg: number): THREE.Matrix4 {
  const phi = latDeg * DEG;
  const th = lstHours * 15 * DEG;
  const m = new THREE.Vector3(Math.cos(th), Math.sin(th), 0);
  const e = new THREE.Vector3(-Math.sin(th), Math.cos(th), 0);
  const z = new THREE.Vector3(0, 0, 1);
  const up = m.clone().multiplyScalar(Math.cos(phi)).addScaledVector(z, Math.sin(phi));
  const north = m.clone().multiplyScalar(-Math.sin(phi)).addScaledVector(z, Math.cos(phi));
  const r = new THREE.Matrix4();
  r.set(e.x, e.y, e.z, 0, up.x, up.y, up.z, 0, -north.x, -north.y, -north.z, 0, 0, 0, 0, 1);
  return new THREE.Matrix4().makeRotationY(yawDeg * DEG).multiply(r);
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uChurch;
uniform vec3 uRingDir;
uniform vec3 uFogColor;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    s += a * noise2(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.48;
  }
  return s;
}

void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float up = clamp(e, 0.0, 1.0);
  vec2 hz = normalize(vec2(d.x, d.z) + 1e-5);
  float duskAz = max(dot(hz, normalize(vec2(-0.26, -0.96))), 0.0);

  // Restrained deep blue-hour twilight: dark mineral indigo zenith fading to quiet smoky dusk.
  vec3 zenith = mix(vec3(0.005, 0.009, 0.018), vec3(0.014, 0.022, 0.034), uChurch);
  vec3 midSky = mix(vec3(0.021, 0.032, 0.052), vec3(0.044, 0.058, 0.078), uChurch);
  vec3 horizonBase = uFogColor;
  vec3 horizonDusk = vec3(0.115, 0.068, 0.056) * (1.0 - 0.82 * uChurch);

  vec3 col = mix(horizonBase, midSky, smoothstep(0.0, 0.24, up));
  col = mix(col, zenith, smoothstep(0.14, 0.62, up));

  // Quiet afterglow band just above the mist, keeping upper sky deep for crisp typography & stars.
  float duskBand = exp(-abs(e - 0.032) * 18.0) * (0.28 + 0.72 * pow(duskAz, 2.4));
  col += horizonDusk * duskBand * 0.75;

  // Perspective-projected drifting twilight stratocumulus veils.
  if (e > 0.004) {
    float altitude = max(e, 0.042);
    vec2 plane = d.xz / (altitude + 0.16);
    vec2 driftA = vec2(uTime * 0.014, uTime * 0.007);
    vec2 driftB = vec2(-uTime * 0.009, uTime * 0.011);
    float warp = fbm(plane * 0.34 + driftA);
    float veilA = fbm(plane * 0.52 + vec2(warp * 0.78, -warp * 0.42) + driftB);
    float veilB = fbm(plane * 1.24 - driftA * 1.3 + vec2(veilA * 0.55));
    float cloudMask = smoothstep(0.36, 0.78, veilA * 0.72 + veilB * 0.34);
    float bandFade = smoothstep(0.012, 0.11, e) * (1.0 - smoothstep(0.28, 0.66, e));
    float density = cloudMask * bandFade * (0.68 + 0.18 * uChurch);

    float edgeLight = smoothstep(0.34, 0.74, veilB) * (1.0 - smoothstep(0.05, 0.32, e));
    vec3 cloudDark = mix(vec3(0.014, 0.022, 0.036), vec3(0.038, 0.05, 0.066), uChurch);
    vec3 cloudRim = mix(vec3(0.14, 0.095, 0.088), vec3(0.12, 0.15, 0.19), uChurch);
    vec3 cloudCol = mix(cloudDark, cloudRim, edgeLight * (0.4 + 0.6 * duskAz));

    // Soft warm upward scatter from the luminous ring onto passing low cloud folds.
    float ringScatter = pow(max(dot(d, uRingDir), 0.0), 10.0) * (1.0 - uChurch);
    cloudCol += vec3(0.32, 0.145, 0.07) * ringScatter * (0.3 + 0.7 * veilB);

    col = mix(col, cloudCol, density);
  }

  // Subtle atmospheric Mie aureole around the ring's axis (pure light scatter, zero disc).
  float ringAlign = max(dot(d, uRingDir), 0.0);
  col += vec3(0.24, 0.105, 0.05) * pow(ringAlign, 18.0) * 0.28 * (1.0 - 0.85 * uChurch);

  // Exact horizon-fog lock at e <= 0 so distant water merges invisibly into sky mist.
  float mistBelt = 1.0 - smoothstep(0.0, 0.068, max(e, 0.0));
  col = mix(col, uFogColor, mistBelt * 0.88);
  col = mix(col, uFogColor, 1.0 - smoothstep(-0.04, 0.004, e));

  gl_FragColor = vec4(col, 1.0);
}`;

const STAR_VERTEX = /* glsl */ `
attribute float aMag;
attribute float aBv;
uniform float uPx;
uniform float uGain;
varying vec3 vCol;
varying float vAlpha;

void main() {
  vec3 local = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = p.xyww;
  float flux = pow(10.0, -0.4 * (aMag - 1.0));
  float air = smoothstep(0.08, 0.36, local.y);
  vAlpha = clamp(pow(flux, 0.43) * 1.65, 0.0, 2.4) * air * uGain;
  vAlpha *= smoothstep(6.2, 3.6, aMag + (1.0 - air) * 2.0);
  gl_PointSize = max(1.3, uPx * clamp(1.1 + log2(1.0 + flux) * 0.82, 1.1, 2.9));
  float t = clamp((aBv + 0.3) / 1.9, 0.0, 1.0);
  vCol = t < 0.32
    ? mix(vec3(0.74, 0.83, 1.0), vec3(0.98, 0.97, 0.95), t / 0.32)
    : mix(vec3(0.98, 0.97, 0.95), vec3(1.0, 0.78, 0.56), (t - 0.32) / 0.68);
}`;

const STAR_FRAGMENT = /* glsl */ `
varying vec3 vCol;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float soft = 1.0 - smoothstep(0.26, 1.0, d);
  gl_FragColor = vec4(vCol * vAlpha * soft, 1.0);
}`;

export interface TwilightSky {
  group: THREE.Group;
  update(opts: {
    camera: THREE.Camera;
    time: number;
    church: number;
    fogColor: THREE.Color;
    ringCenter: THREE.Vector3;
  }): void;
  dispose(): void;
}

export function createTwilightSky(pixelRatio: number): TwilightSky {
  const group = new THREE.Group();
  group.name = 'twilight-sky';

  const uniforms = {
    uTime: { value: 0 },
    uChurch: { value: 0 },
    uRingDir: { value: new THREE.Vector3(-0.18, 0.16, -0.97).normalize() },
    uFogColor: { value: new THREE.Color(0x161c26) },
  };

  const domeGeo = new THREE.SphereGeometry(900, 48, 28);
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  const toLocal = equatorialToLocal(-15.5, 16.4, 152);
  const starUniforms = {
    uPx: { value: Math.min(pixelRatio, 2) },
    uGain: { value: 0.62 },
  };
  const starGeo = new THREE.BufferGeometry();
  const starMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    uniforms: starUniforms,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  stars.matrixAutoUpdate = false;
  stars.matrix.copy(toLocal);
  group.add(stars);

  void fetch('/data/stars-j2000.bin')
    .then((res) => res.arrayBuffer())
    .then((buf) => {
      const f = new Float32Array(buf);
      const count = Math.floor(f.length / 5);
      const pos = new Float32Array(count * 3);
      const mag = new Float32Array(count);
      const bv = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (f[i * 5] ?? 0) * 800;
        pos[i * 3 + 1] = (f[i * 5 + 1] ?? 0) * 800;
        pos[i * 3 + 2] = (f[i * 5 + 2] ?? 0) * 800;
        mag[i] = f[i * 5 + 3] ?? 9;
        bv[i] = f[i * 5 + 4] ?? 0.6;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      starGeo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
      starGeo.setAttribute('aBv', new THREE.BufferAttribute(bv, 1));
    })
    .catch(() => undefined);

  const ringDir = new THREE.Vector3();

  return {
    group,
    update({ camera, time, church, fogColor, ringCenter }) {
      group.position.copy(camera.position);
      uniforms.uTime.value = time;
      uniforms.uChurch.value = church;
      uniforms.uFogColor.value.copy(fogColor);
      ringDir.subVectors(ringCenter, camera.position).normalize();
      uniforms.uRingDir.value.copy(ringDir);
      starUniforms.uGain.value = 0.68 * (1 - 0.88 * church);
    },
    dispose() {
      domeGeo.dispose();
      domeMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
