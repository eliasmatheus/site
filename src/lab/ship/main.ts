/**
 * Lab: the ring ship in orbit. The real sky behind it, the Sun hard from one side, the Earth
 * below lighting it blue, the ring turning for gravity.
 *
 * Query: ?yaw=35&pitch=12&dist=150 (camera), ?t=4 with ?still (one frame, for screenshots).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const params = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (params.has(k) ? Number(params.get(k)) : d);
const DEG = Math.PI / 180;

const STAR_VERTEX = `
attribute float aMag;
attribute float aBv;
uniform float uPx;
varying vec3 vCol;
varying float vA;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
  float flux = pow(10.0, -0.4 * (aMag - 1.0));
  vA = clamp(pow(flux, 0.42) * 1.4, 0.0, 2.4) * smoothstep(6.6, 4.5, aMag);
  gl_PointSize = max(1.5, uPx * clamp(1.3 + log2(1.0 + flux), 1.3, 3.4));
  float t = clamp((aBv + 0.3) / 1.9, 0.0, 1.0);
  vCol = t < 0.3 ? mix(vec3(0.66, 0.76, 1.0), vec3(1.0, 0.98, 0.95), t / 0.3)
                 : mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.7, 0.42), (t - 0.3) / 0.7);
}`;
const STAR_FRAGMENT = `
varying vec3 vCol;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vCol * vA * (1.0 - smoothstep(0.45, 1.0, d)), 1.0);
}`;

/** The Earth far below: ocean and cloud bands, a thin blue rim of atmosphere. */
const EARTH_FRAGMENT = `
uniform vec3 uSun;
varying vec3 vN;
varying vec3 vView;
varying vec3 vPos;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * noise(p); p *= 2.1; a *= 0.5; } return s; }
void main() {
  vec3 n = normalize(vN);
  float day = smoothstep(-0.12, 0.25, dot(n, uSun));
  vec3 q = normalize(vPos);
  float land = smoothstep(0.52, 0.58, fbm(q * 3.0 + 2.0));
  vec3 ocean = vec3(0.02, 0.07, 0.17);
  vec3 ground = mix(vec3(0.16, 0.13, 0.08), vec3(0.1, 0.14, 0.07), fbm(q * 9.0));
  float cloud = smoothstep(0.5, 0.75, fbm(q * vec3(6.0, 14.0, 6.0) + fbm(q * 4.0) * 2.0));
  vec3 col = mix(mix(ocean, ground, land), vec3(0.8), cloud * 0.7) * day * 0.9;
  float rim = pow(1.0 - max(dot(n, normalize(vView)), 0.0), 3.0);
  col += vec3(0.25, 0.5, 1.0) * rim * (0.2 + day) * 1.2;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const EARTH_VERTEX = `
varying vec3 vN;
varying vec3 vView;
varying vec3 vPos;
void main() {
  vPos = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vView = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const canvas = document.querySelector<HTMLCanvasElement>('[data-ship]');
if (canvas) start(canvas);

function start(canvas: HTMLCanvasElement): void {
  const pixelRatio = Math.min(devicePixelRatio, 2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = num('exp', 1);
  const scene = new THREE.Scene();

  const sun = new THREE.Vector3(-0.8, 0.35, 0.45).normalize();
  const key = new THREE.DirectionalLight(0xfff4e6, 5);
  key.position.copy(sun).multiplyScalar(100);
  scene.add(key);
  // Earthshine from below, and a trace of fill so the shadow side is not pure black.
  const earthshine = new THREE.DirectionalLight(0x5a8ad0, 0.7);
  earthshine.position.set(0.2, -1, 0.1);
  scene.add(earthshine);
  scene.add(new THREE.AmbientLight(0x202838, 0.4));

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 96, 64),
    new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX,
      fragmentShader: EARTH_FRAGMENT,
      uniforms: { uSun: { value: sun } },
    }),
  );
  earth.position.set(0, -4600, -1500);
  scene.add(earth);

  const stars = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      uniforms: { uPx: { value: pixelRatio } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = -1;
  scene.add(stars);

  const camera = new THREE.PerspectiveCamera(num('fov', 35), 1, 0.5, 20000);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.45, 1.1));
  composer.addPass(new OutputPass());

  const resize = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  let ring: THREE.Object3D | null = null;
  const shipReady = new GLTFLoader().loadAsync('/models/lab/ring-ship.glb').then((gltf) => {
    scene.add(gltf.scene);
    ring = gltf.scene.getObjectByName('Ring') ?? null;
  });
  const starsReady = fetch('/data/stars-j2000.bin')
    .then((r) => r.arrayBuffer())
    .then((buf) => {
      const f = new Float32Array(buf);
      const n = f.length / 5;
      const pos = new Float32Array(n * 3);
      const mag = new Float32Array(n);
      const bv = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (f[i * 5] ?? 0) * 15000;
        pos[i * 3 + 1] = (f[i * 5 + 2] ?? 0) * 15000;
        pos[i * 3 + 2] = -(f[i * 5 + 1] ?? 0) * 15000;
        mag[i] = f[i * 5 + 3] ?? 9;
        bv[i] = f[i * 5 + 4] ?? 0.6;
      }
      stars.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      stars.geometry.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
      stars.geometry.setAttribute('aBv', new THREE.BufferAttribute(bv, 1));
    });

  const still = params.has('still');
  const t0 = performance.now();
  const yaw = num('yaw', 35) * DEG;
  const pitch = num('pitch', 14) * DEG;
  const dist = num('dist', 170);
  const frame = (): void => {
    const t = still ? num('t', 4) : (performance.now() - t0) / 1000;
    // A slow drift around the ship.
    const y = yaw + t * 0.012;
    camera.position.set(
      Math.sin(y) * Math.cos(pitch) * dist,
      Math.sin(pitch) * dist,
      Math.cos(y) * Math.cos(pitch) * dist,
    );
    camera.lookAt(0, 0, -18);
    stars.position.copy(camera.position);
    // One turn every 40 s: about a third of a g at the rim for a 34 m radius.
    if (ring) ring.rotation.z = (t / 40) * Math.PI * 2;
    composer.render();
    if (still) {
      document.documentElement.dataset['ready'] = '';
      return;
    }
    requestAnimationFrame(frame);
  };
  void Promise.all([shipReady, starsReady]).then(() => requestAnimationFrame(frame));
}
