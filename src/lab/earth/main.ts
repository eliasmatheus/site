/**
 * Lab: the first frame of the journey, on Earth. Dusk at a desert launch site, the real sky
 * coming out, the rocket on its pad a kilometre away, and the traveller in front, helmet in
 * hand, waiting for the visitor.
 *
 * The sky is real: a desert at 23° S (the Atacama) at the end of August, the Sun 10° under
 * the western horizon, the camera facing west-southwest. The Milky Way comes down from the
 * zenith through the Southern Cross to the horizon on the left, the last glow on the right.
 *
 * Query: ?lat=-23&lst=16.7&yaw=236 (sky), ?still (render one frame, for screenshots).
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { bodyDirection, createSky, equatorialToLocal } from './sky';
import { createTerrain, heightAt } from './terrain';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createTraveller } from './figures';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { createLaunchSite, createScatter } from './launchsite';
import { createDust, createMist } from './atmosphere';

/** Film finish: grain, dithering against banding in the dark gradients, a soft vignette. */
const FINISH = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
uniform sampler2D tDiffuse;
uniform float uTime, uAspect;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = vUv - 0.5;
  // A touch of colour fringing towards the corners.
  float k = dot(c, c) * 0.006;
  vec3 col = vec3(texture2D(tDiffuse, vUv + c * k).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c * k).b);
  col *= mix(1.0, 0.62, smoothstep(0.25, 0.95, length(c * vec2(uAspect, 1.0)) / max(uAspect, 1.0) * 1.4));
  float g = hash(vUv * vec2(1931.0, 1173.0) + fract(uTime * 7.0)) - 0.5;
  col += g * 0.045 * (0.35 + 0.65 * (1.0 - dot(col, vec3(0.33))));
  col += (hash(vUv * 977.0 + 3.1) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`,
};

const params = new URLSearchParams(location.search);
const num = (k: string, d: number): number => {
  const v = Number(params.get(k));
  return params.has(k) && Number.isFinite(v) ? v : d;
};

const canvas = document.querySelector<HTMLCanvasElement>('[data-earth]');
if (canvas) start(canvas);

function start(canvas: HTMLCanvasElement): void {
  const phone = matchMedia('(max-aspect-ratio: 4/5)').matches;
  const pixelRatio = Math.min(devicePixelRatio, phone ? 2 : 1.75);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = num('exp', 1.05);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x4a4e62);
  scene.fog = new THREE.FogExp2(fogColor, num('fog', 0.0011));

  const toLocal = equatorialToLocal(num('lat', -23), num('lst', 16.7), num('yaw', 236));
  // The Sun on 25 August: RA 10.25 h, Dec +10.8°.
  const sun = bodyDirection(toLocal, 10.25, 10.8);
  const sky = createSky({ toLocal, sun, fog: fogColor, pixelRatio });
  scene.add(sky.group);
  scene.add(createTerrain());

  const traveller = createTraveller();
  traveller.group.position.set(1.7, heightAt(1.7, -1.5), -1.5);
  traveller.group.rotation.y = -0.38;
  scene.add(traveller.group);

  // The real suit ("Astronaut" by Jungle Jim, CC BY 4.0), in place of the stand-in. Flags and
  // insignia are painted the suit's white: no real agency marks on our traveller.
  let modelReady = params.has('stand-in');
  let mixer: THREE.AnimationMixer | null = null;
  if (!modelReady) {
    // Rigged in Blender (scratchpad rig.py): one skeleton, an idle loop called Idle.
    new GLTFLoader().load('/models/lab/traveller.glb', (gltf) => {
      const model = gltf.scene;
      model.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      });
      model.scale.setScalar(1.8);
      model.position.copy(traveller.group.position);
      model.rotation.y = traveller.group.rotation.y;
      traveller.group.visible = false;
      scene.add(model);
      const clip = gltf.animations[0];
      if (clip) {
        mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(clip).play();
      }
      modelReady = true;
    });
  }

  const site = createLaunchSite();
  scene.add(site.group);
  let siteReady = false;
  void site.ready.then(() => (siteReady = true));
  let scatterReady = false;
  void createScatter().then((g) => {
    scene.add(g);
    scatterReady = true;
  });
  // Reflections from a real dusk sky (Poly Haven, CC0), kept dim: light comes from our lights.
  new RGBELoader().load('/models/lab/aarfontein_dawn_1k.hdr', (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = hdr;
    scene.environmentIntensity = num('env', 0.12);
  });

  const dust = createDust(sun, pixelRatio, phone ? 800 : 1400);
  scene.add(dust.object);
  const mist = createMist(new THREE.Color(0x7d7f90));
  scene.add(mist.object);

  // Light: the last of the Sun as a warm rim from behind, the sky as a cool fill.
  scene.add(new THREE.HemisphereLight(0x5f7aa8, 0x3b261c, 1.1));
  // The last glow ahead on the right, low and warm (lifted a little over the horizon): a rim.
  const glowDir = new THREE.Vector3(sun.x, 0.1, sun.z).normalize();
  const key = new THREE.DirectionalLight(0xffb184, 2.6);
  key.position
    .copy(glowDir)
    .multiplyScalar(60)
    .add(new THREE.Vector3(-4, 4, -12));
  key.target.position.set(-4, 0, -12);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -30;
  key.shadow.camera.right = 30;
  key.shadow.camera.top = 30;
  key.shadow.camera.bottom = -30;
  key.shadow.camera.far = 160;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  // The darker sky behind the camera, a cool fill on the faces.
  const fill = new THREE.DirectionalLight(0x7f9ae0, 0.8);
  fill.position.set(2, 4, 10);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(num('fov', phone ? 50 : 30), 1, 0.1, 9000);
  const base = phone ? new THREE.Vector3(0.9, 1.15, 9.8) : new THREE.Vector3(-0.6, 1.05, 9.5);
  const aimOverride = params.has('aimx')
    ? new THREE.Vector3(num('aimx', 0), num('aimy', 0), num('aimz', -10))
    : null;
  const aim =
    aimOverride ?? (phone ? new THREE.Vector3(-0.4, 4.2, -10) : new THREE.Vector3(-1.6, 3.0, -10));

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.55, 0.92);
  composer.addPass(bloom);
  const focusDist = base.distanceTo(traveller.group.position.clone().setY(1.2));
  const bokeh = new BokehPass(scene, camera, {
    focus: focusDist,
    aperture: num('ap', 0.0009),
    maxblur: num('blur', 0.0045),
  });
  // The sky (dome at 8 km) keeps only a light blur, so the stars stay points.
  bokeh.materialBokeh.fragmentShader = bokeh.materialBokeh.fragmentShader.replace(
    'vec2 dofblur = vec2 ( clamp( factor * aperture, -maxblur, maxblur ) );',
    'vec2 dofblur = vec2 ( clamp( factor * aperture, -maxblur, maxblur ) ) * ( -viewZ > 7500.0 ? 0.12 : 1.0 );',
  );
  bokeh.materialBokeh.needsUpdate = true;
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(FINISH);
  composer.addPass(finish);

  const resize = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const a = finish.uniforms['uAspect'];
    if (a) a.value = w / h;
  };
  resize();
  addEventListener('resize', resize);

  const still = params.has('still');
  const t0 = performance.now();
  const frame = (): void => {
    const t = still ? num('t', 4) : (performance.now() - t0) / 1000;
    // A slow drift, as if the camera breathes too.
    camera.position
      .copy(base)
      .add(new THREE.Vector3(Math.sin(t * 0.07) * 0.18, Math.sin(t * 0.11) * 0.04, 0));
    camera.lookAt(aim);
    sky.follow(camera);
    traveller.update(t);
    mixer?.setTime(t);
    site.update(t);
    dust.update(t);
    mist.update(t);
    const u = finish.uniforms['uTime'];
    if (u) u.value = t;
    composer.render();
    if (still) {
      document.documentElement.dataset['ready'] = '';
      return;
    }
    requestAnimationFrame(frame);
  };
  // Wait for the star catalogue on a still render, so the screenshot has the sky.
  const whenReady = (): void => {
    if (modelReady && siteReady && scatterReady) frame();
    else setTimeout(whenReady, 200);
  };
  if (still) setTimeout(whenReady, 1200);
  else requestAnimationFrame(frame);
}
