/**
 * Photographic pre-dawn coastal sky dome layered with live drifting mist wisps, subtle warm
 * alabaster first-light scatter behind the concrete portal, and astronomical J2000 stars.
 * Strictly no eclipse on frame 0; transitions smoothly into cool overcast concrete mist at Stop 01.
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
uniform sampler2D uSkyTex;
uniform float uTime;
uniform float uChurch;
uniform vec3 uPortalDir;
uniform vec3 uFogColor;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + 1.0), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * noise2(p);
    p = rot * p * 2.02 + vec2(2.3, 7.1);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  vec2 hz = normalize(vec2(d.x, d.z) + 1e-5);

  // Seamless mirrored cylindrical projection of our photographic pre-dawn sky plate.
  float az = atan(hz.x, -hz.y);
  float uCoord = (az / 3.14159265) * 1.45 + 0.5 + uTime * 0.0022;
  float lat = clamp(asin(clamp(e, 0.0, 1.0)) / 0.78, 0.0, 1.0);
  float vCoord = clamp(0.04 + lat * 0.94, 0.02, 0.98);
  vec3 plate = texture2D(uSkyTex, vec2(uCoord, vCoord)).rgb;

  // Deepen the photographic pre-dawn plate slightly into cinematic silver-slate mood so highlights breathe.
  vec3 moodCol = pow(max(plate, vec3(0.0)), vec3(1.22)) * vec3(0.56, 0.62, 0.72);
  // Subtle mineral indigo zenith above the cloud deck.
  vec3 zenith = vec3(0.012, 0.021, 0.038);
  moodCol = mix(moodCol, zenith, smoothstep(0.36, 0.88, max(e, 0.0)));

  // Live drifting translucent high-altitude mist wisps over the photographic cloud deck.
  if (e > 0.01) {
    vec2 plane = d.xz / (max(e, 0.05) + 0.16);
    float wisp = fbm(plane * 0.44 + vec2(uTime * 0.018, uTime * 0.008));
    float wispBand = smoothstep(0.02, 0.14, e) * (1.0 - smoothstep(0.30, 0.62, e));
    vec3 mistTint = mix(vec3(0.16, 0.19, 0.23), vec3(0.11, 0.14, 0.18), uChurch);
    moodCol = mix(moodCol, mistTint, smoothstep(0.42, 0.82, wisp) * wispBand * 0.32);
  }

  // Soft pale warm alabaster first-light scatter right behind the concrete portal channel.
  float portalAlign = max(dot(d, uPortalDir), 0.0);
  float dawnGlow = pow(portalAlign, 7.0) * exp(-max(e - 0.03, 0.0) * 6.5) * (1.0 - 0.85 * uChurch);
  moodCol += vec3(0.32, 0.22, 0.14) * dawnGlow * 0.42;

  // Transition into cooler desaturated architectural overcast as we enter the church threshold.
  float lum = dot(moodCol, vec3(0.2126, 0.7152, 0.0722));
  vec3 churchSky = vec3(lum) * vec3(0.76, 0.86, 1.0) + vec3(0.015, 0.024, 0.036);
  vec3 col = mix(moodCol, churchSky, uChurch * 0.82);

  // Seamless atmospheric fog horizon lock at e = 0 (zero hard seam with water).
  float mistBelt = 1.0 - smoothstep(0.0, 0.095, max(e, 0.0));
  col = mix(col, uFogColor, mistBelt * 0.88);
  col = mix(col, uFogColor, 1.0 - smoothstep(-0.04, 0.006, e));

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
  float air = smoothstep(0.18, 0.48, local.y);
  vAlpha = clamp(pow(flux, 0.45) * 1.4, 0.0, 2.0) * air * uGain;
  vAlpha *= smoothstep(5.6, 3.2, aMag + (1.0 - air) * 2.0);
  gl_PointSize = max(1.25, uPx * clamp(1.0 + log2(1.0 + flux) * 0.72, 1.0, 2.5));
  float t = clamp((aBv + 0.3) / 1.9, 0.0, 1.0);
  vCol = t < 0.32
    ? mix(vec3(0.76, 0.85, 1.0), vec3(0.98, 0.97, 0.95), t / 0.32)
    : mix(vec3(0.98, 0.97, 0.95), vec3(1.0, 0.82, 0.64), (t - 0.32) / 0.68);
}`;

const STAR_FRAGMENT = /* glsl */ `
varying vec3 vCol;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float soft = 1.0 - smoothstep(0.25, 1.0, d);
  gl_FragColor = vec4(vCol * vAlpha * soft, 1.0);
}`;

export interface TwilightSky {
  group: THREE.Group;
  update(opts: {
    camera: THREE.Camera;
    time: number;
    church: number;
    fogColor: THREE.Color;
    portalCenter: THREE.Vector3;
  }): void;
  dispose(): void;
}

export function createTwilightSky(skyTex: THREE.Texture, pixelRatio: number): TwilightSky {
  const group = new THREE.Group();
  group.name = 'predawn-sky';

  const uniforms = {
    uSkyTex: { value: skyTex },
    uTime: { value: 0 },
    uChurch: { value: 0 },
    uPortalDir: { value: new THREE.Vector3(-0.1, 0.14, -0.98).normalize() },
    uFogColor: { value: new THREE.Color(0x283340) },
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
    uGain: { value: 0.45 },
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

  const portalDir = new THREE.Vector3();

  return {
    group,
    update({ camera, time, church, fogColor, portalCenter }) {
      group.position.copy(camera.position);
      uniforms.uTime.value = time;
      uniforms.uChurch.value = church;
      uniforms.uFogColor.value.copy(fogColor);
      portalDir.subVectors(portalCenter, camera.position).normalize();
      uniforms.uPortalDir.value.copy(portalDir);
      starUniforms.uGain.value = 0.42 * (1 - 0.9 * church);
    },
    dispose() {
      domeGeo.dispose();
      domeMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
