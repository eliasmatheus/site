/**
 * The night sky over a Brazilian coast: a moonless gradient, a faint warm glow where the towns
 * are, the Milky Way along the real galactic plane and the real stars to magnitude 6.5 (the
 * site's own catalogue, public/data/stars-j2000.bin), turned to a southern latitude.
 *
 * Local frame: y is up, -z is ahead (the land), +x is to the right.
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;

/** Equatorial to local (east, up, south), then turned so azimuth `yaw` lies ahead (-z). */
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

/** Equatorial to galactic (IAU, J2000). */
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

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
`;

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform mat3 uLocalToGal;
uniform vec3 uZenith, uHorizon, uTown, uFog;
uniform float uMilky, uFogMix, uDawn;
varying vec3 vDir;
${NOISE}
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float up = clamp(e, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.38));
  // The towns along the coast, ahead and a little left: a warm smudge low on the horizon.
  float ahead = max(dot(normalize(vec3(d.x, 1e-4, d.z)), normalize(vec3(-0.35, 0.0, -1.0))), 0.0);
  col += uTown * exp(-max(e, 0.0) / 0.06) * pow(ahead, 3.0);
  // The Milky Way: a band along the galactic plane, brighter towards the core, cut by dust.
  vec3 g = uLocalToGal * d;
  float b = asin(clamp(g.z, -1.0, 1.0));
  float l = atan(g.y, g.x);
  float core = exp(-l * l / 0.35);
  float w = 0.09 + 0.06 * core;
  float milky = exp(-(b / w) * (b / w)) * (0.35 + 0.65 * core);
  float clouds = (fbm(g * 12.0) * 0.6 + fbm(g * 34.0) * 0.5) * (0.55 + 0.9 * fbm(g * 140.0));
  float lq = (b - 0.012 + 0.02 * (fbm(g * 6.0) - 0.5)) / (0.022 + 0.025 * core);
  float lane = exp(-lq * lq);
  float dust = smoothstep(0.35, 0.7, fbm(g * 18.0 + 3.0)) * lane;
  milky *= clouds * (1.0 - 0.9 * dust);
  vec3 mw = mix(vec3(0.6, 0.66, 0.9), vec3(1.0, 0.84, 0.7), core);
  col += mw * milky * uMilky * smoothstep(0.0, 0.3, e);
  // Above the cloud, the first light far ahead: a thin cold-to-warm line on the horizon.
  float rq = (e - 0.01) / 0.05;
  float rim = exp(-rq * rq) * pow(ahead, 1.5);
  col += uDawn * rim * vec3(0.55, 0.35, 0.75);
  col += uDawn * exp(-max(e, 0.0) / 0.25) * pow(ahead, 2.0) * vec3(0.08, 0.06, 0.16);
  // Below the horizon and inside cloud, the fog takes over.
  col = mix(col, uFog, smoothstep(0.03, -0.05, e));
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

export interface Sky {
  group: THREE.Group;
  /** 0 to 1: stars and Milky Way. */
  setStars(v: number): void;
  /** The fog colour, and how much of the sky it hides (inside cloud). */
  setFog(c: THREE.Color, mix: number): void;
  /** The faint light ahead once above the cloud. */
  setDawn(v: number): void;
  follow(camera: THREE.Camera): void;
}

export function createSky(pixelRatio: number): Sky {
  const group = new THREE.Group();
  // A winter night, latitude 13° S, the galactic core high in the south behind the coast.
  const toLocal = equatorialToLocal(-13, 15.2, 168);
  const localToEq = new THREE.Matrix3().setFromMatrix4(toLocal).transpose();
  const localToGal = EQ_TO_GAL.clone().multiply(localToEq);

  const fogColor = new THREE.Color(0x020306);
  const uniforms = {
    uLocalToGal: { value: localToGal },
    uZenith: { value: new THREE.Color(0x010207) },
    uHorizon: { value: new THREE.Color(0x0b1019) },
    uTown: { value: new THREE.Color(0x2a1a10) },
    uFog: { value: fogColor },
    uMilky: { value: 0.12 },
    uFogMix: { value: 0 },
    uDawn: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
    }),
  );
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  group.add(dome);

  const starUniforms = { uPx: { value: pixelRatio }, uGain: { value: 0.6 } };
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
    setStars(v) {
      starUniforms.uGain.value = 0.15 + 0.85 * v;
      uniforms.uMilky.value = 0.04 + 0.3 * v;
      stars.visible = v > 0.01;
    },
    setFog(c, mix) {
      fogColor.copy(c);
      uniforms.uFogMix.value = mix;
    },
    setDawn(v) {
      uniforms.uDawn.value = v;
    },
    follow(camera) {
      group.position.copy(camera.position);
    },
  };
}
