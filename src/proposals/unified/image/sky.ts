/**
 * The sky: a storm over the sea at the start (blue, silver-edged cloud bands, a thin coral line on
 * the horizon, stars in the gaps), and above the cloud a clear sky that turns to dawn. The real
 * stars to magnitude 6.5 (the site's catalogue, public/data/stars-j2000.bin) and the Milky Way on
 * the galactic plane, turned to a Brazilian latitude.
 *
 * Owner: Astra (the image). First version by Opus: a dome, so the sky survives a camera that
 * climbs and turns (the flat matte of round 2 did not).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';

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

const EQ_TO_GAL = new THREE.Matrix3().set(
  -0.0548755604,
  -0.8734370902,
  -0.4838350155,
  0.4941094279,
  -0.44482963,
  0.7469822445,
  -0.867666149,
  -0.1980763734,
  0.4559837762,
);

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const FRAGMENT = /* glsl */ `
uniform mat3 uLocalToGal;
uniform vec3 uFog;
uniform float uStorm, uDawn, uStars, uFogMix, uTime;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float up = clamp(e, 0.0, 1.0);
  vec2 hz = normalize(vec2(d.x, d.z) + 1e-5);
  float ahead = max(dot(hz, normalize(vec2(-0.2, -1.0))), 0.0);

  // Storm: deep blue above, silver towards the horizon, a coral ember along it.
  vec3 zen = vec3(0.012, 0.03, 0.06);
  vec3 hor = vec3(0.16, 0.23, 0.32);
  vec3 storm = mix(hor, zen, pow(up, 0.42));
  // Cloud bands, stretched along the horizon, lit silver on their edges by a low moon ahead.
  vec3 q = vec3(d.x * 1.2, d.y * 4.0, d.z * 1.2) * 3.0 + vec3(uTime * 0.004, 0.0, 0.0);
  float c = fbm(q) + 0.45 * fbm(q * 2.7 + 7.0);
  float band = smoothstep(0.02, 0.18, e) * (1.0 - smoothstep(0.45, 0.85, e));
  float cloud = smoothstep(0.62, 1.05, c) * band;
  float edge = smoothstep(0.62, 0.72, c) * (1.0 - smoothstep(0.72, 0.95, c)) * band;
  vec3 silver = vec3(0.62, 0.78, 0.92);
  storm = mix(storm, vec3(0.03, 0.05, 0.08), cloud * 0.85);
  storm += silver * edge * (0.25 + 0.6 * pow(ahead, 3.0));
  storm += vec3(1.0, 0.39, 0.24) * exp(-abs(e - 0.004) / 0.012) * (0.18 + 0.5 * pow(ahead, 4.0));
  float gaps = 1.0 - cloud;

  // Dawn: indigo above, violet and gold on the horizon, the sun's glow ahead.
  vec3 dz = vec3(0.02, 0.025, 0.09);
  vec3 dh = vec3(0.55, 0.32, 0.55);
  vec3 dawn = mix(dh, dz, pow(up, 0.32));
  dawn += vec3(1.0, 0.62, 0.3) * exp(-max(e, 0.0) / 0.07) * pow(ahead, 6.0) * 0.9;
  dawn += vec3(1.0, 0.8, 0.55) * pow(ahead, 60.0) * smoothstep(-0.05, 0.05, e) * 2.0;
  vec3 col = mix(storm, dawn, uDawn) * (0.25 + 0.75 * max(uStorm, uDawn)) + vec3(0.004, 0.006, 0.015) * (1.0 - max(uStorm, uDawn));

  // The Milky Way, through the gaps.
  vec3 g = uLocalToGal * d;
  float b = asin(clamp(g.z, -1.0, 1.0));
  float l = atan(g.y, g.x);
  float core = exp(-l * l / 0.35);
  float w = 0.09 + 0.06 * core;
  float milky = exp(-(b / w) * (b / w)) * (0.35 + 0.65 * core);
  milky *= (fbm(g * 12.0) * 0.6 + fbm(g * 34.0) * 0.5) * (0.55 + 0.9 * fbm(g * 140.0));
  col += mix(vec3(0.6, 0.66, 0.9), vec3(1.0, 0.84, 0.7), core) * milky * 0.25 * uStars * smoothstep(0.0, 0.3, e) * mix(1.0, gaps, uStorm);

  col = mix(col, uFog, smoothstep(0.03, -0.06, e));
  col = mix(col, uFog, uFogMix);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const STAR_VERTEX = /* glsl */ `
attribute float aMag;
attribute float aBv;
uniform float uPx, uGain;
varying vec3 vCol;
varying float vA;
void main() {
  vec3 local = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
  float flux = pow(10.0, -0.4 * (aMag - 1.0));
  float air = smoothstep(-0.01, 0.2, local.y);
  vA = clamp(pow(flux, 0.42) * 1.6, 0.0, 3.0) * air * uGain;
  vA *= smoothstep(6.6, 4.2, aMag + (1.0 - air) * 2.0);
  gl_PointSize = max(1.5, uPx * clamp(1.3 + log2(1.0 + flux), 1.3, 3.8));
  float t = clamp((aBv + 0.3) / 1.9, 0.0, 1.0);
  vCol = t < 0.3 ? mix(vec3(0.66, 0.76, 1.0), vec3(1.0, 0.98, 0.95), t / 0.3)
                 : mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.7, 0.42), (t - 0.3) / 0.7);
}`;

const STAR_FRAGMENT = /* glsl */ `
varying vec3 vCol;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vCol * vA * (1.0 - smoothstep(0.35, 1.0, d)), 1.0);
}`;

export const sky: StageModule = {
  id: 'env:sky',
  owner: 'astra',
  create({ renderer }) {
    const group = new THREE.Group();
    const toLocal = equatorialToLocal(-13, 15.2, 168);
    const localToGal = EQ_TO_GAL.clone().multiply(
      new THREE.Matrix3().setFromMatrix4(toLocal).transpose(),
    );
    const uniforms = {
      uLocalToGal: { value: localToGal },
      uFog: { value: new THREE.Color() },
      uStorm: { value: 1 },
      uDawn: { value: 0 },
      uStars: { value: 1 },
      uFogMix: { value: 0 },
      uTime: { value: 0 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 48, 24),
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms,
      }),
    );
    dome.renderOrder = -2;
    dome.frustumCulled = false;
    group.add(dome);

    const starUniforms = { uPx: { value: renderer.getPixelRatio() }, uGain: { value: 0.6 } };
    const stars = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        uniforms: starUniforms,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    stars.renderOrder = -1;
    stars.frustumCulled = false;
    stars.matrixAutoUpdate = false;
    stars.matrix.copy(toLocal);
    group.add(stars);
    void fetch('/data/stars-j2000.bin')
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        const f = new Float32Array(buf);
        const n = Math.floor(f.length / 5);
        const pos = new Float32Array(n * 3);
        const mag = new Float32Array(n);
        const bv = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          pos[i * 3] = (f[i * 5] ?? 0) * 800;
          pos[i * 3 + 1] = (f[i * 5 + 1] ?? 0) * 800;
          pos[i * 3 + 2] = (f[i * 5 + 2] ?? 0) * 800;
          mag[i] = f[i * 5 + 3] ?? 9;
          bv[i] = f[i * 5 + 4] ?? 0.6;
        }
        stars.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        stars.geometry.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
        stars.geometry.setAttribute('aBv', new THREE.BufferAttribute(bv, 1));
      })
      .catch(() => undefined);

    return {
      group,
      update(f) {
        group.position.copy(f.camera.position);
        const m = f.mood;
        uniforms.uStorm.value = m.storm;
        uniforms.uDawn.value = m.dawn;
        uniforms.uStars.value = m.stars;
        uniforms.uTime.value = f.time;
        uniforms.uFog.value.copy(f.fogColor);
        // Inside the cloud the sky is only fog.
        const y = f.camera.position.y;
        const inside =
          THREE.MathUtils.smoothstep(y, 30, 42) * (1 - THREE.MathUtils.smoothstep(y, 64, 74));
        uniforms.uFogMix.value = inside * m.clouds * 0.95;
        starUniforms.uGain.value = (0.1 + 0.9 * m.stars) * (1 - 0.6 * m.storm);
        stars.visible = m.stars > 0.01;
      },
    };
  },
};
