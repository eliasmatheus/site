/**
 * Grounded astronaut (traveller.glb) with zero-float skinned boot seating, real soft shadow
 * casting onto the wet basalt terrace, dual sole contact-occlusion decals, and Elias's sanctioned
 * face behind the curved helmet visor (src/proposals/unified/image/visor.ts).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fitVisor, loadVisorAssets, type VisorFace } from '../unified/image/visor';
import { TERRACE_Y } from './constants';

interface Limb {
  bone: THREE.Object3D;
  child: THREE.Object3D;
  flightDir: THREE.Vector3;
}

const CONTACT_AO_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const CONTACT_AO_FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float r = length(vUv * vec2(1.0, 0.72));
  float soft = exp(-r * r * 3.8) * (1.0 - smoothstep(0.65, 1.0, r));
  gl_FragColor = vec4(0.01, 0.014, 0.02, soft * uOpacity);
}`;

/**
 * Measures the true world-space lowest vertex Y of the skinned meshes after the current bone pose
 * is evaluated, sampling all vertices whose bind Y is in the lower boot zone (< 0.30 m).
 */
function measureSkinnedFootMinY(model: THREE.Object3D): number {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let minY = Infinity;
  model.traverse((obj) => {
    if (!(obj instanceof THREE.SkinnedMesh)) return;
    const pos = obj.geometry.getAttribute('position');
    if (!pos) return;
    obj.skeleton.update();
    for (let i = 0; i < pos.count; i++) {
      // Only sample vertices in the boot / sole zone in bind space for speed and accuracy.
      if (pos.getY(i) > 0.28) continue;
      v.fromBufferAttribute(pos, i);
      obj.applyBoneTransform(i, v);
      v.applyMatrix4(obj.matrixWorld);
      if (v.y < minY) minY = v.y;
    }
  });
  return Number.isFinite(minY) ? minY : 0;
}

export interface GroundedAstronaut {
  root: THREE.Group;
  contactGroup: THREE.Group;
  ready: Promise<void>;
  readonly hasFace: boolean;
  setSeal(v: number): void;
  setFaceLight(v: number): void;
  update(opts: {
    dt: number;
    time: number;
    fly: number;
    reduced: boolean;
    lamp: number;
    standingX: number;
    standingZ: number;
  }): void;
  dispose(): void;
}

export function createGroundedAstronaut(renderer: THREE.WebGLRenderer): GroundedAstronaut {
  const root = new THREE.Group();
  root.name = 'grounded-astronaut';

  const contactGroup = new THREE.Group();
  contactGroup.name = 'boot-contact-ao';

  // Two soft contact-occlusion shadow decals locked to LeftFoot and RightFoot on y = TERRACE_Y.
  const aoUniforms = { uOpacity: { value: 0.88 } };
  const aoGeo = new THREE.PlaneGeometry(0.46, 0.62);
  aoGeo.rotateX(-Math.PI / 2);
  const aoMat = new THREE.ShaderMaterial({
    vertexShader: CONTACT_AO_VERTEX,
    fragmentShader: CONTACT_AO_FRAGMENT,
    uniforms: aoUniforms,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const leftAo = new THREE.Mesh(aoGeo, aoMat);
  const rightAo = new THREE.Mesh(aoGeo, aoMat);
  leftAo.renderOrder = 2;
  rightAo.renderOrder = 2;
  contactGroup.add(leftAo, rightAo);

  let model: THREE.Group | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let face: VisorFace | null = null;
  let envMap: THREE.Texture | null = null;
  let leftFoot: THREE.Object3D | null = null;
  let rightFoot: THREE.Object3D | null = null;
  let leftToe: THREE.Object3D | null = null;
  let rightToe: THREE.Object3D | null = null;
  let rightArm: THREE.Object3D | null = null;
  let rightForeArm: THREE.Object3D | null = null;
  const limbs: Limb[] = [];
  const feetBones: { shin: THREE.Object3D; foot: THREE.Object3D; toe: THREE.Object3D }[] = [];
  const lampMats: THREE.MeshStandardMaterial[] = [];

  // Subtle helmet spot that wakes only as he crosses through the ring into the church mist.
  const spot = new THREE.SpotLight(0xd9e9ff, 0, 68, 0.56, 0.68, 1.4);
  const spotTarget = new THREE.Object3D();
  spot.target = spotTarget;
  root.add(spot, spotTarget);
  spot.position.set(0, 1.72, 0.35);
  spotTarget.position.set(0, 1.55, 8.0);

  const faceAssetsPromise = loadVisorAssets();

  const ready = new Promise<void>((resolve, reject) => {
    new GLTFLoader().load(
      '/models/start/traveller.glb',
      (gltf) =>
        void faceAssetsPromise.then((assets) => {
          model = gltf.scene;
          const bones = new Map<string, THREE.Object3D>();
          model.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.frustumCulled = false;
              obj.castShadow = true;
              obj.receiveShadow = true;
              const mat = obj.material as THREE.MeshStandardMaterial;
              if (mat.name.includes('lamps')) lampMats.push(mat);
              if (mat.name.includes('Visor')) {
                mat.roughness = Math.min(mat.roughness, 0.1);
                mat.metalness = Math.max(mat.metalness, 0.78);
                mat.envMapIntensity = 1.65;
              } else {
                // Slightly richer fabric roughness so the white suit feels tactile, never plastic.
                mat.roughness = Math.max(mat.roughness, 0.64);
                mat.envMapIntensity = 0.55;
              }
            }
            if (obj.name.startsWith('mixamorig')) {
              bones.set(obj.name.slice(9), obj);
            }
          });

          if (assets) face = fitVisor(model, assets);

          // Crisp twilight PMREM environment map so the helmet visor and suit metallic buckles
          // reflect the blue-hour horizon and warm tungsten ring accurately.
          const envScene = new THREE.Scene();
          envScene.background = new THREE.Color(0x0b121c);
          const horizonBand = new THREE.Mesh(
            new THREE.CylinderGeometry(10, 10, 2.2, 32, 1, true),
            new THREE.MeshBasicMaterial({ color: 0x263242, side: THREE.BackSide }),
          );
          const warmArc = new THREE.Mesh(
            new THREE.TorusGeometry(2.6, 0.22, 10, 32),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.45, 0.68) }),
          );
          warmArc.position.set(-4.5, 1.2, 6.5);
          warmArc.lookAt(0, 0, 0);
          envScene.add(horizonBand, warmArc);
          const pmrem = new THREE.PMREMGenerator(renderer);
          envMap = pmrem.fromScene(envScene, 0.025).texture;
          pmrem.dispose();
          horizonBand.geometry.dispose();
          (horizonBand.material as THREE.Material).dispose();
          warmArc.geometry.dispose();
          (warmArc.material as THREE.Material).dispose();

          model.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              const mat = obj.material as THREE.MeshStandardMaterial;
              mat.envMap = envMap;
            }
          });

          leftFoot = bones.get('LeftFoot') ?? null;
          rightFoot = bones.get('RightFoot') ?? null;
          leftToe = bones.get('LeftToeBase') ?? null;
          rightToe = bones.get('RightToeBase') ?? null;
          rightArm = bones.get('RightArm') ?? null;
          rightForeArm = bones.get('RightForeArm') ?? null;

          const addLimb = (a: string, b: string, x: number, y: number, z: number): void => {
            const bone = bones.get(a);
            const child = bones.get(b);
            if (bone && child) {
              limbs.push({ bone, child, flightDir: new THREE.Vector3(x, y, z).normalize() });
            }
          };
          addLimb('LeftArm', 'LeftForeArm', 0.28, -0.92, -0.1);
          addLimb('LeftForeArm', 'LeftHand', 0.18, -0.95, 0.12);
          addLimb('RightArm', 'RightForeArm', -0.28, -0.92, -0.08);
          addLimb('RightForeArm', 'RightHand', -0.18, -0.95, 0.12);
          addLimb('LeftUpLeg', 'LeftLeg', 0.06, -1.0, -0.14);
          addLimb('LeftLeg', 'LeftFoot', 0.04, -1.0, -0.26);
          addLimb('RightUpLeg', 'RightLeg', -0.06, -1.0, -0.08);
          addLimb('RightLeg', 'RightFoot', -0.03, -1.0, -0.32);

          for (const side of ['Left', 'Right']) {
            const shin = bones.get(`${side}Leg`);
            const foot = bones.get(`${side}Foot`);
            const toe = bones.get(`${side}ToeBase`);
            if (shin && foot && toe) feetBones.push({ shin, foot, toe });
          }

          if (gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            const clip = gltf.animations.find((c) => c.name === 'Breathing') ?? gltf.animations[0];
            if (clip) {
              const action = mixer.clipAction(clip);
              action.play();
              mixer.update(0.25);
            }
          }

          root.add(model);
          // Measure true skinned lowest sole vertex and plant firmly (-6 mm micro-seat into the wet stone).
          const minY = measureSkinnedFootMinY(model);
          model.position.y -= minY - root.position.y + 0.006;

          resolve();
        }),
      undefined,
      (err) => reject(err instanceof Error ? err : new Error('traveller load failed')),
    );
  });

  // Reusable scratch vectors (zero per-frame heap allocations).
  const footWorldL = new THREE.Vector3();
  const toeWorldL = new THREE.Vector3();
  const footWorldR = new THREE.Vector3();
  const toeWorldR = new THREE.Vector3();
  const bw = new THREE.Vector3();
  const cw = new THREE.Vector3();
  const cur = new THREE.Vector3();
  const want = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const qp = new THREE.Quaternion();
  const rootQ = new THREE.Quaternion();
  const ident = new THREE.Quaternion();
  const armAxis = new THREE.Vector3();
  const armTwist = new THREE.Quaternion();

  // Calibrate the standing sole offset once on the first animated update so Breathing never lifts a heel.
  let baseFootBoneY: number | null = null;
  let baseModelY = 0;

  return {
    root,
    contactGroup,
    ready,
    get hasFace() {
      return face !== null;
    },
    setSeal(v) {
      face?.setSeal(v);
    },
    setFaceLight(v) {
      face?.setLight(v);
    },
    update({ dt, time, fly, reduced, lamp, standingX, standingZ }) {
      if (!model) return;
      mixer?.update(reduced ? 0 : dt);

      // Subtle Brazilian-flag shoulder turn toward camera while standing.
      if (rightArm && rightForeArm && fly < 0.95) {
        const w = 1 - THREE.MathUtils.smoothstep(fly, 0.05, 0.7);
        armAxis.copy(rightForeArm.position).normalize();
        armTwist.setFromAxisAngle(armAxis, -0.34 * w);
        rightArm.quaternion.multiply(armTwist);
        rightForeArm.quaternion.premultiply(armTwist.invert());
      }

      root.updateMatrixWorld(true);

      // Lock standing boots flush on TERRACE_Y so Breathing never creates even a 2 mm air gap!
      if (fly < 0.02 && leftFoot && rightFoot && leftToe && rightToe) {
        leftFoot.getWorldPosition(footWorldL);
        rightFoot.getWorldPosition(footWorldR);
        leftToe.getWorldPosition(toeWorldL);
        rightToe.getWorldPosition(toeWorldR);
        const lowestBone = Math.min(footWorldL.y, footWorldR.y, toeWorldL.y, toeWorldR.y);
        if (baseFootBoneY === null) {
          // Exact skinned mesh seating check on the actual terrace height.
          const trueMinY = measureSkinnedFootMinY(model);
          model.position.y += TERRACE_Y - trueMinY - 0.008;
          model.updateMatrixWorld(true);
          leftFoot.getWorldPosition(footWorldL);
          rightFoot.getWorldPosition(footWorldR);
          leftToe.getWorldPosition(toeWorldL);
          rightToe.getWorldPosition(toeWorldR);
          baseFootBoneY = Math.min(footWorldL.y, footWorldR.y, toeWorldL.y, toeWorldR.y);
          baseModelY = model.position.y;
        } else {
          // Compensate tiny vertical bob from the Breathing animation clip.
          const drift = lowestBone - baseFootBoneY;
          model.position.y = baseModelY - drift;
        }
      }

      // Ease limbs into weightless flight posture as he rises off the stone.
      if (fly > 0.01) {
        root.getWorldQuaternion(rootQ);
        for (const [i, l] of limbs.entries()) {
          l.bone.getWorldPosition(bw);
          l.child.getWorldPosition(cw);
          cur.subVectors(cw, bw).normalize();
          const flutter = i >= 4 ? Math.sin(time * 1.8 + (i % 2 === 0 ? 0 : 2.1)) * 0.04 * fly : 0;
          want
            .copy(l.flightDir)
            .add(bw.set(Math.sin(time * 0.6 + i) * 0.04, 0, flutter))
            .normalize()
            .applyQuaternion(rootQ);
          q.setFromUnitVectors(cur, want);
          q.slerp(ident, 1 - fly);
          l.bone.getWorldQuaternion(qb);
          qb.premultiply(q);
          (l.bone.parent ?? root).getWorldQuaternion(qp);
          l.bone.quaternion.copy(qp.invert().multiply(qb));
          l.bone.updateMatrixWorld(true);
        }
        for (const f of feetBones) {
          f.shin.getWorldPosition(bw);
          f.foot.getWorldPosition(cw);
          want.subVectors(cw, bw).normalize();
          f.toe.getWorldPosition(bw);
          cur.subVectors(bw, cw).normalize();
          want.multiplyScalar(0.82).addScaledVector(cur, 0.18).normalize();
          q.setFromUnitVectors(cur, want);
          q.slerp(ident, 1 - fly * 0.92);
          f.foot.getWorldQuaternion(qb);
          qb.premultiply(q);
          (f.foot.parent ?? root).getWorldQuaternion(qp);
          f.foot.quaternion.copy(qp.invert().multiply(qb));
          f.foot.updateMatrixWorld(true);
        }
      }

      // Track contact-occlusion shadow decals right under both boot soles on TERRACE_Y.
      const groundPresence = 1 - THREE.MathUtils.smoothstep(fly, 0.0, 0.25);
      contactGroup.visible = groundPresence > 0.01;
      aoUniforms.uOpacity.value = 0.86 * groundPresence;
      if (contactGroup.visible && leftFoot && rightFoot && leftToe && rightToe) {
        root.updateMatrixWorld(true);
        leftFoot.getWorldPosition(footWorldL);
        leftToe.getWorldPosition(toeWorldL);
        rightFoot.getWorldPosition(footWorldR);
        rightToe.getWorldPosition(toeWorldR);

        leftAo.position.set(
          (footWorldL.x + toeWorldL.x) * 0.5,
          TERRACE_Y + 0.0025,
          (footWorldL.z + toeWorldL.z) * 0.5,
        );
        leftAo.rotation.y = Math.atan2(toeWorldL.x - footWorldL.x, toeWorldL.z - footWorldL.z);

        rightAo.position.set(
          (footWorldR.x + toeWorldR.x) * 0.5,
          TERRACE_Y + 0.0025,
          (footWorldR.z + toeWorldR.z) * 0.5,
        );
        rightAo.rotation.y = Math.atan2(toeWorldR.x - footWorldR.x, toeWorldR.z - footWorldR.z);
      } else if (contactGroup.visible) {
        leftAo.position.set(standingX - 0.14, TERRACE_Y + 0.0025, standingZ);
        rightAo.position.set(standingX + 0.14, TERRACE_Y + 0.0025, standingZ);
      }

      // Helmet lamps wake softly as he crosses the ring into the church threshold.
      for (const m of lampMats) {
        m.emissive.setRGB(0.78, 0.88, 1.0);
        m.emissiveIntensity = 0.08 + lamp * 1.85;
      }
      spot.intensity = lamp * 165;
    },
    dispose() {
      aoGeo.dispose();
      aoMat.dispose();
      envMap?.dispose();
    },
  };
}
