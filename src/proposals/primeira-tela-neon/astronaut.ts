/**
 * Grounded astronaut (traveller.glb) for Neon Lab R2:
 *  - ZERO face shown in opening or close-up (Elias R2 feedback): dark obsidian reflective glass
 *    visor mirroring the pre-dawn coastal sky and the warm alabaster architectural portal slit.
 *  - Exact skinned-boot vertex seating locked per frame onto TERRACE_Y with real soft shadow
 *    casting and dual sole contact-occlusion decals (zero floating).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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

export function createGroundedAstronaut(
  renderer: THREE.WebGLRenderer,
  skyTex: THREE.Texture,
): GroundedAstronaut {
  const root = new THREE.Group();
  root.name = 'grounded-astronaut';

  const contactGroup = new THREE.Group();
  contactGroup.name = 'boot-contact-ao';

  const aoUniforms = { uOpacity: { value: 0.9 } };
  const aoGeo = new THREE.PlaneGeometry(0.48, 0.64);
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
  let envMap: THREE.Texture | null = null;
  let leftFoot: THREE.Object3D | null = null;
  let rightFoot: THREE.Object3D | null = null;
  let leftToe: THREE.Object3D | null = null;
  let rightToe: THREE.Object3D | null = null;
  const limbs: Limb[] = [];
  const feetBones: { shin: THREE.Object3D; foot: THREE.Object3D; toe: THREE.Object3D }[] = [];
  const lampMats: THREE.MeshStandardMaterial[] = [];

  const spot = new THREE.SpotLight(0xd4e6fa, 0, 68, 0.56, 0.68, 1.4);
  const spotTarget = new THREE.Object3D();
  spot.target = spotTarget;
  root.add(spot, spotTarget);
  spot.position.set(0, 1.72, 0.35);
  spotTarget.position.set(0, 1.55, 8.0);

  const ready = new Promise<void>((resolve, reject) => {
    new GLTFLoader().load(
      '/models/start/traveller.glb',
      (gltf) => {
        model = gltf.scene;
        const bones = new Map<string, THREE.Object3D>();

        // Pre-dawn coastal PMREM environment map for realistic metallic buckles & dark mirrored visor.
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0x16202e);
        const skyShell = new THREE.Mesh(
          new THREE.SphereGeometry(12, 24, 16),
          new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide }),
        );
        // Subtle architectural portal slit light reflected in the dark curved visor glass.
        const slitRefl = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, 3.8),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(2.4, 1.75, 1.25),
            side: THREE.DoubleSide,
          }),
        );
        slitRefl.position.set(-4.5, 1.1, 6.2);
        slitRefl.lookAt(0, 0, 0);
        envScene.add(skyShell, slitRefl);

        const pmrem = new THREE.PMREMGenerator(renderer);
        envMap = pmrem.fromScene(envScene, 0.02).texture;
        pmrem.dispose();
        skyShell.geometry.dispose();
        (skyShell.material as THREE.Material).dispose();
        slitRefl.geometry.dispose();
        (slitRefl.material as THREE.Material).dispose();

        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mat = obj.material as THREE.MeshStandardMaterial;
            if (mat.name.includes('lamps')) lampMats.push(mat);
            mat.envMap = envMap;

            if (mat.name.includes('Visor')) {
              // Dark smoked obsidian-mirror visor reflecting the pre-dawn sky & portal (ZERO face).
              mat.color.set(0x0b1018);
              mat.roughness = 0.06;
              mat.metalness = 0.94;
              mat.envMapIntensity = 1.9;
              mat.customProgramCacheKey = () => 'neon-r2-dark-mirror-visor';
              mat.onBeforeCompile = (shader) => {
                shader.uniforms['uVisorSky'] = { value: skyTex };
                shader.fragmentShader =
                  'uniform sampler2D uVisorSky;\n' +
                  shader.fragmentShader.replace(
                    '#include <opaque_fragment>',
                    `vec3 vDir = normalize(vViewPosition);
                    vec3 rn = reflect(-vDir, normalize(normal));
                    float fres = pow(1.0 - max(dot(vDir, normalize(normal)), 0.0), 3.2);
                    vec2 envUv = clamp(vec2(0.5 + rn.x * 0.44, 0.16 + clamp(rn.y * 0.55 + 0.35, 0.0, 0.82)), 0.01, 0.99);
                    vec3 skyRef = pow(max(texture2D(uVisorSky, envUv).rgb, vec3(0.0)), vec3(1.4)) * vec3(0.46, 0.56, 0.72);
                    // Crisp architectural portal-frame reflection bent softly across the dark visor glass.
                    vec2 p = rn.xy - vec2(-0.18, 0.06);
                    float boxD = max(abs(p.x) - 0.16, abs(p.y) - 0.22);
                    float frameLine = exp(-abs(boxD) * 65.0) * smoothstep(-0.24, -0.18, p.y);
                    vec3 portalGlint = vec3(1.15, 0.82, 0.55) * frameLine * 0.75;
                    vec3 darkGlass = vec3(0.008, 0.013, 0.022) + skyRef * (0.28 + 0.72 * fres) + portalGlint;
                    outgoingLight = mix(outgoingLight * 0.35, darkGlass, 0.82) + vec3(0.45, 0.62, 0.85) * fres * 0.22;
                    #include <opaque_fragment>`,
                  );
              };
            } else {
              mat.roughness = Math.max(mat.roughness, 0.68);
              mat.envMapIntensity = 0.52;
            }
          }
          if (obj.name.startsWith('mixamorig')) {
            bones.set(obj.name.slice(9), obj);
          }
        });

        leftFoot = bones.get('LeftFoot') ?? null;
        rightFoot = bones.get('RightFoot') ?? null;
        leftToe = bones.get('LeftToeBase') ?? null;
        rightToe = bones.get('RightToeBase') ?? null;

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
            mixer.clipAction(clip).play();
            mixer.update(0.25);
          }
        }

        root.add(model);
        const minY = measureSkinnedFootMinY(model);
        model.position.y -= minY - root.position.y + 0.008;

        resolve();
      },
      undefined,
      (err) => reject(err instanceof Error ? err : new Error('traveller load failed')),
    );
  });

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

  let baseFootBoneY: number | null = null;
  let baseModelY = 0;

  return {
    root,
    contactGroup,
    ready,
    update({ dt, time, fly, reduced, lamp, standingX, standingZ }) {
      if (!model) return;
      mixer?.update(reduced ? 0 : dt);
      root.updateMatrixWorld(true);

      // Lock both boots flush onto TERRACE_Y so Breathing never creates an air gap.
      if (fly < 0.02 && leftFoot && rightFoot && leftToe && rightToe) {
        leftFoot.getWorldPosition(footWorldL);
        rightFoot.getWorldPosition(footWorldR);
        leftToe.getWorldPosition(toeWorldL);
        rightToe.getWorldPosition(toeWorldR);
        const lowestBone = Math.min(footWorldL.y, footWorldR.y, toeWorldL.y, toeWorldR.y);
        if (baseFootBoneY === null) {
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
          model.position.y = baseModelY - (lowestBone - baseFootBoneY);
        }
      }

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

      const groundPresence = 1 - THREE.MathUtils.smoothstep(fly, 0.0, 0.25);
      contactGroup.visible = groundPresence > 0.01;
      aoUniforms.uOpacity.value = 0.88 * groundPresence;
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

      for (const m of lampMats) {
        m.emissive.setRGB(0.8, 0.9, 1.0);
        m.emissiveIntensity = 0.08 + lamp * 1.85;
      }
      spot.intensity = lamp * 160;
    },
    dispose() {
      aoGeo.dispose();
      aoMat.dispose();
      envMap?.dispose();
    },
  };
}
