/**
 * Lab: the first frame of the journey, at the Alcantara launch site on the coast of Maranhao.
 * Dusk over the Atlantic: the pad with its white integration tower and the Brazilian flag,
 * orange-and-white lightning masts, green scrub, red cliffs, the beach and the surf, ships
 * waiting offshore. The traveller in front, waiting for the visitor.
 *
 * The sky is real: 2.4° S at the end of August, the Sun 12° under the western horizon behind
 * the camera, which faces north-east, out to sea. The Milky Way climbs from Cygnus low
 * on the left through Aquila towards the core high on the right; Earth's shadow and the
 * pink belt sit over the sea.
 *
 * Query: ?lat=-2.37&lst=16.8&yaw=65 (sky), ?still (one frame, for screenshots).
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { bodyDirection, createSky, equatorialToLocal, framedSky } from '../earth/sky';
import {
  createGrass,
  createGround,
  createPebbles,
  createSea,
  createSlab,
  setCanyonFloor,
  enableCanyon,
  createShips,
  createSurf,
  heightAt,
  PAD_AT,
  SEA_Y,
  STAND,
} from './coast';
import { createVapour } from '../earth/launchsite';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createTraveller } from '../earth/figures';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { createDust } from '../earth/atmosphere';
import { createSkyLife } from '../earth/skylife';
import { createBackdrop, createIpe } from './backdrop';
import { createChapada, createGiants } from './chapada';
import { createIguacu, RIVER_Y } from './iguacu';
import { PAINTERLY } from './painterly';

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
  const fogColor = new THREE.Color(0x4f5a74);
  const fogDensity = num('fog', 0.00022);
  scene.fog = new THREE.FogExp2(fogColor, fogDensity);

  const toLocal = equatorialToLocal(num('lat', -2.37), num('lst', 17.05), num('yaw', 48));
  // The Sun on 25 August: RA 10.25 h, Dec +10.8°.
  const sun = bodyDirection(toLocal, 10.25, 10.8);
  const sky = createSky({
    toLocal,
    sun,
    fog: fogColor,
    pixelRatio,
    clouds: num('clouds', 1),
    milky: num('milky', 0.17),
  });
  const skyLife = createSkyLife(pixelRatio);
  // The sky is its own backdrop, seen through a wider lens than the scene (like a painted
  // panel behind the set): the Milky Way stays a band, not a fog, behind a long-lens shot.
  const skyScene = new THREE.Scene();
  skyScene.add(skyLife.group);
  skyScene.add(sky.group);
  // One base place: the Chapada (?set=mixed: the coast and the composed Brazil).
  const setName = params.get('set') ?? 'iguacu';
  const mixedSet = setName === 'mixed';
  if (!mixedSet) enableCanyon();
  if (setName === 'iguacu') setCanyonFloor(RIVER_Y - 120);
  scene.add(createGround());
  scene.add(createSlab());

  const sea = createSea({ sun, fog: fogColor, fogDensity });
  scene.add(sea.object);
  const surf = createSurf();
  scene.add(surf.object);
  const ships = createShips();
  scene.add(ships);

  const traveller = createTraveller();
  traveller.group.position.set(STAND.x, heightAt(STAND.x, STAND.z), STAND.z);
  // Three-quarters to the camera, turned a little towards the bay.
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

  // The pad (scratchpad pad.py): the rocket, the integration tower, the umbilical tower and
  // the lightning masts. Turned to face the camera.
  const pad = new THREE.Group();
  pad.position.set(PAD_AT.x, heightAt(PAD_AT.x, PAD_AT.z), PAD_AT.z);
  pad.rotation.y = Math.atan2(STAND.x - PAD_AT.x, STAND.z - PAD_AT.z) + num('padrot', 0);
  // Bigger than life, as games do: it has to read from across the bay.
  pad.scale.setScalar(num('padscale', 1.6));
  scene.add(pad);
  const vapour = createVapour(new THREE.Vector3(PAD_AT.x, pad.position.y + 4, PAD_AT.z), 40);
  vapour.object.scale.setScalar(0.4);
  scene.add(vapour.object);
  const beacons: THREE.MeshStandardMaterial[] = [];
  let siteReady = false;
  new GLTFLoader().load('/models/lab/alcantara-pad.glb', (gltf) => {
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        const m = o.material as THREE.MeshStandardMaterial;
        // Aviation lights on the masts: red, blinking.
        if (m.name === 'Lamp') {
          m.color.set(0x200000);
          m.emissive.set(0xff2a1a);
          beacons.push(m);
        }
      }
    });
    pad.add(gltf.scene);
    const spot = gltf.scene.getObjectByName('FlagSpot');
    if (spot) {
      const flag = createFlag();
      flag.position.copy(spot.position);
      gltf.scene.add(flag);
    }
    siteReady = true;
  });
  // Floodlights on the rocket.
  for (const [x, z] of [
    [-40, 40],
    [40, 45],
  ] as const) {
    const beam = new THREE.SpotLight(0xe8f0ff, num('flood', 5e3), 300, 0.35, 0.6, 2);
    beam.position.set(x, 30, z);
    beam.target.position.set(0, 18, 0);
    pad.add(beam, beam.target);
  }
  const scatterReady = true;
  // Reflections from a real dusk sky (Poly Haven, CC0), kept dim: light comes from our lights.
  new RGBELoader().load('/models/lab/aarfontein_dawn_1k.hdr', (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = hdr;
    scene.environmentIntensity = num('env', 0.12);
  });

  const dust = createDust(sun, pixelRatio, phone ? 800 : 1400);
  scene.add(dust.object);

  // Light: the last of the Sun as a warm rim from behind, the sky as a cool fill.
  scene.add(new THREE.HemisphereLight(0x5f7aa8, 0x3b261c, num('hemi', 0.55)));
  // The last glow ahead on the right, low and warm (lifted a little over the horizon): a rim.
  const glowDir = new THREE.Vector3(sun.x, 0.1, sun.z).normalize();
  const key = new THREE.DirectionalLight(0xffb184, num('key', 1.4));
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
  const fill = new THREE.DirectionalLight(0x7f9ae0, num('fill', 0.35));
  fill.position.set(2, 4, 10);
  scene.add(fill);

  // A long lens from low down: the background comes closer and the pad grows, as in a telephoto
  // shot. The camera is placed so the traveller stands on the left third and the pad on the
  // right third, the traveller filling FILL of the frame's height.
  const vfov = num('fov', phone ? 32 : 24);
  const camera = new THREE.PerspectiveCamera(vfov, 1, 0.5, 20000);
  const aspect = phone ? 390 / 844 : 16 / 9;
  const hfov = (2 * Math.atan(Math.tan((vfov * Math.PI) / 360) * aspect) * 180) / Math.PI;
  const FILL = num('fill', phone ? 0.32 : 0.46);
  const dist = 1.8 / Math.tan((FILL * vfov * Math.PI) / 180);
  // Phone: the thirds are closer together across the narrow frame.
  const spread = (hfov / 3) * (phone ? 1.2 : 1);
  // A little above his waist: we see the rock he stands on, then the ramp down to the world.
  const camY = num('camy', phone ? 1.5 : 1.65);
  const heading = (x: number, z: number, cx: number, cz: number): number =>
    (Math.atan2(x - cx, -(z - cz)) * 180) / Math.PI;
  let best = { phi: 0, err: Infinity };
  for (let phi = -80; phi <= 80; phi += 0.25) {
    const r = (phi * Math.PI) / 180;
    const cx = STAND.x + Math.sin(r) * dist;
    const cz = STAND.z + Math.cos(r) * dist;
    const diff = heading(PAD_AT.x, PAD_AT.z, cx, cz) - heading(STAND.x, STAND.z, cx, cz);
    const err = Math.abs(diff - spread);
    if (err < best.err) best = { phi, err };
  }
  const phi = (best.phi * Math.PI) / 180;
  const base = new THREE.Vector3(STAND.x + Math.sin(phi) * dist, 0, STAND.z + Math.cos(phi) * dist);
  // Stand on the ground, wherever the ground is.
  const ground = heightAt(base.x, base.z);
  base.y = ground + camY;
  // Body turned about 35° from the camera towards the rocket; the head (in the pose) turns
  // a little back to us.
  {
    const f = new THREE.Vector2(STAND.x - base.x, STAND.z - base.z).normalize();
    const right = new THREE.Vector2(-f.y, f.x);
    const face = new THREE.Vector2(
      -f.x * 0.82 + right.x * 0.57,
      -f.y * 0.82 + right.y * 0.57,
    ).normalize();
    traveller.group.rotation.y = Math.atan2(face.x, face.y) + num('turn', 0);
  }
  // Grass and pebbles around the line from the camera to the traveller, none against the lens.
  const grassCentre = base.clone().lerp(traveller.group.position, 0.7);
  const grass = createGrass(phone ? 9000 : 16000, grassCentre, base);
  scene.add(grass.object);
  let pebblesReady = false;
  void createPebbles((url) => new GLTFLoader().loadAsync(url), base).then((g) => {
    scene.add(g);
    pebblesReady = true;
  });
  // A hard light from behind him, towards the camera: it draws his outline against the dark.
  const rim = new THREE.DirectionalLight(0xdde6ff, num('rim', 3));
  const away = new THREE.Vector3(STAND.x - base.x, 0, STAND.z - base.z).normalize();
  rim.position.set(
    STAND.x + away.x * 30 - away.z * 8,
    ground + 22,
    STAND.z + away.z * 30 + away.x * 8,
  );
  rim.target.position.set(STAND.x, ground + 1, STAND.z);
  scene.add(rim, rim.target);
  const aimOverride = params.has('aimx')
    ? new THREE.Vector3(num('aimx', 0), num('aimy', 0), num('aimz', -10))
    : null;
  // Centre between the traveller and the pad; his feet a little above the bottom of the frame.
  const ht = heading(STAND.x, STAND.z, base.x, base.z);
  const yaw = ((ht + spread / 2) * Math.PI) / 180;
  const feet = Math.atan2(heightAt(STAND.x, STAND.z) - base.y, dist);
  const pitch = feet + ((phone ? 0.3 : 0.33) * vfov * Math.PI) / 180;
  const aim =
    aimOverride ??
    base
      .clone()
      .add(
        new THREE.Vector3(
          Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          -Math.cos(yaw) * Math.cos(pitch),
        ).multiplyScalar(30),
      );
  if (params.has('close')) aim.set(STAND.x, ground + 1.15, STAND.z);
  // The composed Brazil behind him: ridges, granite domes, city lights, dunes, palms, an ipê.
  const forwardFlat = aim.clone().sub(base).setY(0).normalize();
  const setFrame = {
    eye: base.clone(),
    forward: forwardFlat,
    right: new THREE.Vector3(-forwardFlat.z, 0, forwardFlat.x),
    seaY: SEA_Y,
    // Moonlit mist: light enough to separate the steps of the background.
    haze: new THREE.Color(num('haze', setName === 'iguacu' ? 0x56658c : 0x2c3354)),
    glow: new THREE.Vector3(sun.x, 0.12, sun.z).normalize(),
  };
  // One base place: the Chapada Diamantina canyon (?set=mixed brings back the composed Brazil).
  const mixed = mixedSet;
  const backdrop = mixed
    ? createBackdrop(setFrame)
    : setName === 'chapada'
      ? { group: createChapada(setFrame), update: (): void => undefined }
      : createIguacu(setFrame);
  if (setName === 'iguacu') scene.add(createGiants(setFrame));
  scene.add(backdrop.group);
  if (!mixed) {
    sea.object.visible = false;
    surf.object.visible = false;
    ships.visible = false;
  }
  // Shelter: big rocks at the edges of the frame, close to the lens, out of focus.
  let shelterReady = false;
  void new GLTFLoader()
    .loadAsync('/models/lab/namaqualand_boulder_02/namaqualand_boulder_02.gltf')
    .then((g) => {
      const rock = g.scene;
      for (const [d, x, sc, rot] of phone
        ? ([[3.4, -2.4, 2.0, 0.4]] as const)
        : ([
            [3.2, -3.1, 2.4, 0.4],
            [5.2, 4.4, 2.8, 2.1],
          ] as const)) {
        const r = rock.clone();
        const p = base
          .clone()
          .setY(0)
          .addScaledVector(setFrame.forward, d)
          .addScaledVector(setFrame.right, x);
        r.position.set(p.x, heightAt(p.x, p.z) - 0.35 * sc, p.z);
        r.scale.setScalar(sc);
        r.rotation.y = rot;
        r.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        scene.add(r);
      }
      shelterReady = true;
    });
  // On the phone the frame is too narrow: the ipê would cover the name.
  if (!phone && !params.has('noipe')) scene.add(createIpe(setFrame, heightAt));
  // The sky as a backdrop, not a map: the real stars, turned so the Milky Way's core sits low
  // over the pad and the band climbs across the frame. ?sky=real keeps the true orientation.
  if (params.get('sky') !== 'real') {
    const fwd = aim.clone().sub(base).normalize();
    const rightDir = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const upDir = new THREE.Vector3().crossVectors(rightDir, fwd).normalize();
    const D2R = Math.PI / 180;
    const core = fwd
      .clone()
      .applyAxisAngle(upDir, -num('corex', 6) * D2R)
      .applyAxisAngle(rightDir, num('corey', 14) * D2R);
    const tilt = num('tilt', 42) * D2R;
    const along = rightDir
      .clone()
      .multiplyScalar(-Math.cos(tilt))
      .addScaledVector(upDir, Math.sin(tilt));
    sky.setOrientation(framedSky(core, along));
  }

  const composer = new EffectComposer(renderer);
  const skyCamera = new THREE.PerspectiveCamera(num('skyfov', phone ? 62 : 48), 1, 0.5, 9000);
  composer.addPass(new RenderPass(skyScene, skyCamera));
  const scenePass = new RenderPass(scene, camera);
  scenePass.clear = false;
  scenePass.clearDepth = true;
  composer.addPass(scenePass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.55, 0.92);
  composer.addPass(bloom);
  const focusDist = base.distanceTo(
    traveller.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
  );
  const bokeh = new BokehPass(scene, camera, {
    focus: focusDist,
    aperture: num('ap', 0.0012),
    maxblur: num('blur', 0.0035),
  });
  // The sky (dome at 8 km) keeps only a light blur, so the stars stay points.
  bokeh.materialBokeh.fragmentShader = bokeh.materialBokeh.fragmentShader.replace(
    'vec2 dofblur = vec2 ( clamp( factor * aperture, -maxblur, maxblur ) );',
    'vec2 dofblur = vec2 ( clamp( factor * aperture, -maxblur, maxblur ) ) * ( -viewZ > 7500.0 ? 0.12 : 1.0 );',
  );
  bokeh.materialBokeh.needsUpdate = true;
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());
  // Painted, not photographed (?paint=0 turns it off).
  const paint = new ShaderPass(PAINTERLY);
  const radius = paint.uniforms['uRadius'];
  if (radius) radius.value = num('paint', phone ? 3 : 4);
  paint.enabled = num('paint', 1) > 0;
  composer.addPass(paint);
  const finish = new ShaderPass(FINISH);
  composer.addPass(finish);

  const resize = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    const res = paint.uniforms['uResolution'];
    if (res) res.value = [w * renderer.getPixelRatio(), h * renderer.getPixelRatio()];
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    skyCamera.aspect = w / h;
    skyCamera.updateProjectionMatrix();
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
    skyCamera.position.copy(camera.position);
    skyCamera.quaternion.copy(camera.quaternion);
    sky.follow(skyCamera);
    traveller.update(t);
    mixer?.setTime(t);
    vapour.update(t);
    skyLife.update(t, skyCamera);
    grass.update(t);
    backdrop.update(t);
    sea.update(t);
    surf.update(t);
    for (const b of beacons) b.emissiveIntensity = Math.sin(t * 2.2) > 0.4 ? 14 : 0.3;
    dust.update(t);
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
    if (modelReady && siteReady && scatterReady && pebblesReady && shelterReady) frame();
    else setTimeout(whenReady, 200);
  };
  if (still) setTimeout(whenReady, 1200);
  else requestAnimationFrame(frame);
}

/**
 * The flag of Brazil, drawn on a canvas: green field, yellow rhombus, the blue globe with its
 * white band. A plane 7 m wide, with BRASIL lettered under it on the tower.
 */
function createFlag(): THREE.Group {
  const w = 700;
  const h = 490;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h + 140;
  const g = cv.getContext('2d');
  const group = new THREE.Group();
  if (!g) return group;
  const m = w / 20; // the official module: 20 wide, 14 tall
  g.fillStyle = '#d8dad8';
  g.fillRect(0, 0, w, h + 140);
  g.fillStyle = '#009c3b';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffdf00';
  g.beginPath();
  g.moveTo(1.7 * m, h / 2);
  g.lineTo(w / 2, 1.7 * m);
  g.lineTo(w - 1.7 * m, h / 2);
  g.lineTo(w / 2, h - 1.7 * m);
  g.closePath();
  g.fill();
  g.fillStyle = '#002776';
  g.beginPath();
  g.arc(w / 2, h / 2, 3.5 * m, 0, Math.PI * 2);
  g.fill();
  // The white band: an arc across the globe.
  g.save();
  g.beginPath();
  g.arc(w / 2, h / 2, 3.5 * m, 0, Math.PI * 2);
  g.clip();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 0.5 * m;
  g.beginPath();
  g.arc(w / 2 - 2 * m, h / 2 + 7.6 * m, 8.3 * m, Math.PI * 1.18, Math.PI * 1.72);
  g.stroke();
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 27; i++) {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const r = a - Math.floor(a);
    const b = Math.sin(i * 78.233) * 12345.678;
    const r2 = b - Math.floor(b);
    const x = w / 2 + (r - 0.5) * 5 * m;
    const y = h / 2 + 0.6 * m + r2 * 2.4 * m;
    g.fillRect(x, y, 3, 3);
  }
  g.restore();
  g.fillStyle = '#3c4148';
  g.font = 'bold 84px sans-serif';
  g.textAlign = 'center';
  g.fillText('BRASIL', w / 2, h + 105);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7 * ((h + 140) / w)),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }),
  );
  plane.position.z = 0.05;
  group.add(plane);
  return group;
}
