/**
 * The visitor's own legs in the first person at E (review of #137): the lower half of the
 * Start's traveller ("Astronaut" by Jungle Jim, CC BY 4.0, modified), cut out with its rig by
 * scripts/passage-legs.py into public/models/passage/legs.glb (about 10 200 triangles, 344 KiB).
 * Asked for only when the tesseract's renderer is built (from C on, on /journey), never on /.
 *
 * Drawn after the lattice in a scene of their own, over a cleared depth, with their own light:
 * warm from the side the rooms are on, a weak cold fill, so the boots keep their texture in
 * the dark. They hang under the camera, the hips out of the frame, the thighs cut by its
 * bottom edge, the knees in the lower third and the toes where the plan puts them, and they
 * move only by the clock (pose.ts, `legsAt`).
 */
import {
  AmbientLight,
  Bone,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PropertyBinding,
  Quaternion,
  Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Legs } from './pose';

export interface LegsView {
  /** Pose and place them for this frame; false while they are not in view (or not loaded). */
  update(cam: PerspectiveCamera, legs: Legs, gain: number, aspect: number): boolean;
  render(renderer: WebGLRenderer, cam: PerspectiveCamera): void;
  dispose(): void;
}

/** The materials' roughness, by the source's names (plan: fabric, enamel, rubber, tape, metal). */
const ROUGH: Record<string, number> = {
  '01': 0.85,
  '02': 0.43,
  '04': 0.75,
  '05': 0.9,
  '06': 0.32,
};

const rad = (d: number): number => (d * Math.PI) / 180;
/** The model's hips over its feet (metres). */
const HIP_Y = 0.79;
/**
 * The frame at E, per format, fitted on the drawn picture so the toes land where the plan puts
 * them, (40%, 60%) and (61%, 56%) wide, (33%, 67%) and (68%, 63%) upright, the knees in the
 * lower third and the thighs cut by the bottom edge: how far the legs rise into the view, where
 * the hips sit under the eye, how much the hips take of the knees' bend, the legs apart, the
 * knee's hinge turned with the thigh, the right leg's extra lift, and how this rig's knee
 * answers the plan's angles (its 18 to 28° are kept as the shape of the move).
 */
interface Frame {
  rise: number;
  hipY: number;
  hipZ: number;
  hip: number;
  apart: number;
  hinge: number;
  lift: number;
  knee: number;
}
const WIDE: Frame = {
  rise: 21.2,
  hipY: -0.65,
  hipZ: -0.55,
  hip: 2.21,
  apart: 9.7,
  hinge: 2.12,
  lift: 3.5,
  knee: 2.91,
};
const TALL: Frame = {
  rise: 16.6,
  hipY: -0.83,
  hipZ: -0.56,
  hip: 1.67,
  apart: 15,
  hinge: 2.17,
  lift: 11.4,
  knee: 2.57,
};
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/**
 * Fabric, not plastic: on the woven suit a fine crossed grain bends the light a little; on
 * every part the creases darken (a cavity term from how fast the normal turns on screen), the
 * folds that the plain model lost to decimation.
 */
function weave(m: MeshStandardMaterial, fabric: boolean): void {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
${
  fabric
    ? `normal = normalize(normal + vec3(sin(vViewPosition.y * 520.0) * sin(vViewPosition.x * 37.0), sin(vViewPosition.x * 520.0), 0.0) * 0.06);`
    : ''
}`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        `float cavity = clamp(length(fwidth(normal)) * 4.0, 0.0, 1.0);
diffuseColor.rgb *= 1.0 - 0.45 * cavity;
#include <lights_fragment_begin>`,
      );
  };
  m.customProgramCacheKey = () => (fabric ? 'legs-fabric' : 'legs');
}

export function createLegs(): LegsView {
  const scene = new Scene();
  const rig = new Group();
  scene.add(rig);
  // Warm from the rooms at the side, a weak cold fill from above, a little ambient.
  const warm = new DirectionalLight(0xffc489, 2.4);
  warm.position.set(-1.2, 0.4, -0.6);
  // Cold, from the crack's side (below and to the left of the view at D).
  const cold = new DirectionalLight(0xa9c0e6, 0.55);
  cold.position.set(-1, -0.4, 0.5);
  const ambient = new AmbientLight(0x3a3430, 0.9);
  // A soft fill from the eye and a rim from the far side: the dark knee pads keep their volume.
  const fill = new DirectionalLight(0xd8dde6, 0.7);
  fill.position.set(0.2, 0.5, 1);
  const rim = new DirectionalLight(0xffd9a8, 1.1);
  rim.position.set(0.8, -0.2, -1.2);
  rig.add(warm, cold, fill, rim, warm.target, cold.target, fill.target, rim.target);
  scene.add(ambient);
  const body = new Group();
  rig.add(body);
  let ready = false;
  const bones = new Map<string, { bone: Bone; rest: Quaternion }>();
  const materials: MeshStandardMaterial[] = [];
  const bone = (name: string) => bones.get(PropertyBinding.sanitizeNodeName(name));

  new GLTFLoader().load('/models/passage/legs.glb', (gltf) => {
    gltf.scene.traverse((o) => {
      if (o instanceof Bone) bones.set(o.name, { bone: o, rest: o.quaternion.clone() });
      if (o instanceof Mesh) {
        o.frustumCulled = false;
        const m = o.material as MeshStandardMaterial;
        const key = m.name.slice(0, 2);
        if (ROUGH[key] !== undefined) m.roughness = ROUGH[key];
        m.metalness = key === '06' || key === '13' ? 0.6 : 0;
        // The rubber a little lighter than black, so it shows its shape in the dark.
        if (key === '04') m.color.multiplyScalar(2.4);
        weave(m, key === '01');
        materials.push(m);
      }
    });
    body.add(gltf.scene);
    ready = true;
  });

  /**
   * Turn a joint round one of the body's own axes (X across it, Y along it, Z out of its
   * front), whatever the rig's local axes: the axis is taken to the bone's frame first. Called
   * from the hips down, each joint from its rest pose.
   */
  const bodyQ = new Quaternion();
  const boneQ = new Quaternion();
  const turn = (name: string, ...turns: [Vector3, number][]): void => {
    const b = bone(name);
    if (!b) return;
    b.bone.quaternion.copy(b.rest);
    b.bone.updateMatrixWorld(true);
    body.getWorldQuaternion(bodyQ);
    b.bone.getWorldQuaternion(boneQ).invert();
    for (const [axis, deg] of turns) {
      const local = axis.clone().applyQuaternion(bodyQ).applyQuaternion(boneQ).normalize();
      b.bone.quaternion.multiply(new Quaternion().setFromAxisAngle(local, rad(deg)));
    }
  };
  const local = new Quaternion();

  return {
    update(cam, legs, gain, aspect) {
      if (!ready || legs.in <= 0.001) return false;
      const tall = aspect < 0.8;
      // The body runs ahead of the eye under the view, the legs rising towards its middle (the
      // camera looks down at them): the standing model turned so its legs point ahead and up
      // by `rise`, its front to the top of the view, the left leg on the left.
      const k = tall ? TALL : WIDE;
      const rise = rad(k.rise);
      local
        .setFromAxisAngle(Z, Math.PI + rad(legs.sway))
        .multiply(new Quaternion().setFromAxisAngle(X, Math.PI / 2 - rise));
      rig.position.copy(cam.position);
      rig.quaternion.copy(cam.quaternion);
      body.quaternion.copy(local);
      // The hips under the frame and a little ahead of the eye; in from under it, hips first.
      const hip = new Vector3(0, HIP_Y, 0).applyQuaternion(local);
      const drop = (1 - legs.in) * 0.9;
      body.position.set(0, k.hipY - drop, k.hipZ).sub(hip);
      rig.updateMatrixWorld(true);
      // Hips and knees bent together (the knees come up, the feet stay ahead), a little
      // apart so the way down between them stays open, the feet turned out.
      // One boot before the other: the later leg still hangs down, out under the frame.
      const hangL = (1 - legs.inL) * 55;
      const hangR = (1 - legs.inR) * 55;
      turn('mixamorig:LeftUpLeg', [X, -legs.kneeL * k.hip + hangL], [Z, -k.apart]);
      turn('mixamorig:RightUpLeg', [X, -(legs.kneeR * k.hip + k.lift) + hangR], [Z, k.apart]);
      turn('mixamorig:LeftLeg', [
        X.clone().applyAxisAngle(Z, rad(k.apart * k.hinge)),
        k.knee * legs.kneeL,
      ]);
      turn('mixamorig:RightLeg', [
        X.clone().applyAxisAngle(Z, -rad(k.apart * k.hinge)),
        k.knee * legs.kneeR,
      ]);
      turn('mixamorig:LeftFoot', [Y, -legs.splayL]);
      turn('mixamorig:RightFoot', [Y, legs.splayR]);
      // At D the only light is the crack's, cold, from its side; by E the lattice's first row
      // lights them warm from below and the rim from the rooms comes back.
      warm.intensity = 2.4 * gain * (0.25 + 0.75 * legs.row);
      cold.intensity = gain * (0.55 + 4 * legs.crack);
      fill.intensity = 0.7 * gain * (0.35 + 0.65 * legs.row);
      rim.intensity = 1.1 * gain * (0.3 + 0.7 * legs.row);
      ambient.intensity = 0.9 * gain * (0.5 + 0.5 * legs.row);
      return true;
    },
    render(renderer, cam) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, cam);
      renderer.autoClear = auto;
    },
    dispose() {
      materials.forEach((m) => m.dispose());
      scene.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose();
      });
    },
  };
}
