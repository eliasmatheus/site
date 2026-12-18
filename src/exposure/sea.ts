import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { water, brackets, emulsion } from './light';
const smooth = T.MathUtils.smoothstep;
export async function createSea(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, 0.05, 650);
  const [sky, traveller] = await Promise.all([
    new T.TextureLoader().loadAsync('/exposure/sky.webp'),
    new GLTFLoader().loadAsync('/models/start/traveller.glb'),
  ]);
  sky.colorSpace = T.SRGBColorSpace;
  const clouds = new T.Mesh(new T.PlaneGeometry(920, 460), new T.MeshBasicMaterial({ map: sky }));
  clouds.position.set(0, 209, -385);
  scene.add(clouds);
  const sea = water();
  scene.add(sea);
  const first = brackets(),
    second = brackets();
  first.position.set(-5, 0, -15);
  second.position.z = -58;
  first.scale.setScalar(0.73);
  scene.add(first, second);
  const grain = emulsion(7600, true),
    bloom = emulsion(innerWidth < 700 ? 60000 : 115000);
  scene.add(grain, bloom);
  const actor = new T.Group();
  const body = traveller.scene;
  actor.add(body);
  scene.add(actor);
  const mixer = new T.AnimationMixer(body);
  const clip = traveller.animations.find((c) => c.name === 'Breathing');
  if (clip) mixer.clipAction(clip).play();
  mixer.setTime(0);
  body.updateMatrixWorld(true);
  const center = new T.Box3().setFromObject(body).getCenter(new T.Vector3());
  body.position.sub(center);
  body.traverse((m) => {
    if (!(m instanceof T.Mesh)) return;
    m.frustumCulled = false;
    const mat = m.material as T.MeshStandardMaterial;
    if (mat.name.includes('lamps')) mat.emissiveIntensity = 0.5;
    if (mat.name.includes('Visor')) {
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
 vec3 n=reflect(-normalize(vViewPosition),normal);
 float edge=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.);
 float line=exp(-abs(n.y+.24)*13.);
 float arc=abs(length(n.xy-vec2(-.34,.08))-.26);
 outgoingLight=vec3(.004,.008,.018)+vec3(.04,.12,.21)*smoothstep(.05,.9,n.y)+vec3(.34,.12,.04)*line+vec3(.3,.6,1.)*edge+vec3(1.,.31,.07)*exp(-arc*57.)*smoothstep(.07,.2,abs(n.x+.34));
 #include <opaque_fragment>`,
        );
      };
    }
  });
  const rim = new T.DirectionalLight(0xff8d45, 6);
  rim.position.set(-5, 2, -3);
  const moon = new T.DirectionalLight(0x98d9ff, 2);
  moon.position.set(3, 4, 1);
  scene.add(rim, moon, new T.HemisphereLight(0xc3dfff, 0x526077, 0.64));
  const sizes = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.65 : 1.25));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
  };
  sizes();
  window.addEventListener('resize', sizes);
  let cursor = 0;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') cursor = e.clientX / innerWidth - 0.5;
  });
  const limbs = [-1, 1].map((side) => {
    const name = side === 1 ? 'Left' : 'Right';
    const arm = body.getObjectByName('mixamorig' + name + 'Arm');
    const leg = body.getObjectByName('mixamorig' + name + 'Leg');
    return { side, arm, leg, shoulder: new T.Quaternion(), knee: new T.Quaternion() };
  });
  let drift = 0;
  return (p: number, t: number, speed: number) => {
    const narrow = camera.aspect < 1;
    const open = smooth(p, 0, 0.88),
      finish = smooth(p, 2.12, 2.84);
    drift += ((t ? cursor : 0) - drift) * 0.045;
    second.scale.setScalar(smooth(p, 0.28, 0.94) * (narrow ? 0.78 : 1));
    second.visible = p > 0.28;
    const bend = Math.sin(p * Math.PI);
    camera.fov = (narrow ? 62 : 50) + speed * 11;
    // Keep the matte beyond the corners even at maximum bank and field of view.
    clouds.scale.x = Math.max(1, camera.aspect / 1.6) * (1 + speed * 0.26);
    camera.updateProjectionMatrix();
    camera.position.set(
      -5 * Math.sin(Math.min(1, p) * Math.PI * 0.5) +
        5 * smooth(p, 1, 2) +
        bend * 1.6 +
        drift * 0.35,
      2.2 + open * 1.1 + speed * 2 + finish * 2,
      7 - 22 * p,
    );
    camera.rotation.set(
      0.055 + 0.09 * open + 0.05 * speed + 0.075 * finish,
      0.1 * bend + drift * 0.035,
      0.09 * bend,
      'YXZ',
    );
    const dist =
      (narrow ? 2.45 : 1.86) + open * 5.8 + speed * 2.2 - 2.2 * smooth(p, 1.3, 2) + finish * 2;
    const half = dist * Math.tan((camera.fov * Math.PI) / 360);
    const x = narrow
      ? 0.13 - 0.26 * open + 0.2 * finish + 0.2 * bend
      : 0.38 - 0.34 * open - 0.22 * Math.exp(-((p - 1) ** 2) * 7) + 0.26 * bend + 0.22 * finish;
    const y = (narrow ? 0.18 : -0.31) * (1 - open) + 0.08 * open - 0.18 * speed;
    actor.position
      .set(x * half * camera.aspect, y * half + 0.055 * Math.sin(t * 1.1), -dist)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    actor.rotation.set(
      -0.08 + 0.32 * open + 1.07 * speed + 0.07 * Math.sin(t * 0.65),
      0.41 + 2.59 * open - 0.89 * Math.exp(-((p - 1) ** 2) * 7) + 0.44 * bend + 0.3 * drift,
      -0.13 + 0.24 * open + 0.34 * bend + 0.05 * Math.sin(t * 0.55),
      'YXZ',
    );
    mixer.setTime(t);
    for (const { side, arm, leg, shoulder, knee } of limbs) {
      if (arm) shoulder.copy(arm.quaternion);
      if (leg) knee.copy(leg.quaternion);
      arm?.rotateZ(side * (speed * 0.68 + open * (0.18 + 0.1 * Math.sin(t + side))));
      leg?.rotateX((speed * 0.55 + 0.13 * open) * (side === 1 ? 1 : 0.3));
    }

    rim.intensity = 5 + finish * 5;
    moon.intensity = 1.65 + finish * 2;
    clouds.material.color.setRGB(0.67 + finish * 1.8, 0.82 + finish * 0.7, 1 + finish * 0.55);
    for (const layer of [grain, bloom]) {
      const uniforms = layer.material.uniforms as Record<
        'clock' | 'pixel' | 'exposure',
        T.Uniform<number>
      >;
      uniforms['clock'].value = t;
      uniforms['exposure'].value = finish;
      uniforms['pixel'].value = renderer.getPixelRatio();
    }
    bloom.visible = finish > 0;
    const clock = (sea.material as T.ShaderMaterial).uniforms['clock'];
    if (clock) clock.value = t;
    renderer.render(scene, camera);
    // Restore the sampled pose even when a clip has no keyframes for these joints.
    for (const { arm, leg, shoulder, knee } of limbs) {
      arm?.quaternion.copy(shoulder);
      leg?.quaternion.copy(knee);
    }
  };
}
