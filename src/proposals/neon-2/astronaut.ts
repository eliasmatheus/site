/**
 * Loads Elias's official rigged astronaut (/models/start/traveller.glb, Brazilian flag patch on
 * the right arm, fabric-covered joints, reflective gold visor) and drives him continuously
 * from grounded stance on the coastal cliff into low-gravity canyon drift, heroic zero-G
 * forward flight along the Lightline, and serene three-quarter arrival at the final horizon.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface AstronautRig {
  readonly group: THREE.Group;
  readonly ready: Promise<void>;
  update(params: {
    dt: number;
    time: number;
    t: number;
    velocity: number;
    pointer: THREE.Vector2;
    position: THREE.Vector3;
    tangent: THREE.Vector3;
    bank: number;
    guts: number;
    reduced: boolean;
  }): void;
  getWorldAnchor(out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

export function createAstronaut(onProgress?: (fraction: number) => void): AstronautRig {
  const group = new THREE.Group();
  const rigRoot = new THREE.Group();
  group.add(rigRoot);

  // Subtle thruster / energy wake halo behind his backpack during Stage 03 flight.
  const wakeGeo = new THREE.ConeGeometry(0.28, 1.9, 16, 1, true);
  wakeGeo.rotateX(-Math.PI / 2);
  wakeGeo.translate(0, 0, -0.95);
  const wakeUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uColorA: { value: new THREE.Color('#ffd37a') },
    uColorB: { value: new THREE.Color('#3ee8ff') },
  };
  const wakeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: wakeUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uIntensity;
      uniform vec3 uColorA, uColorB;
      varying vec2 vUv;
      void main() {
        float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float pulse = 0.72 + 0.28 * sin(vUv.y * 18.0 - uTime * 14.0);
        vec3 col = mix(uColorB, uColorA, smoothstep(0.2, 0.9, vUv.y));
        float a = along * pulse * uIntensity * 0.55;
        gl_FragColor = vec4(col * a, a);
      }
    `,
  });
  const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
  wakeMesh.position.set(0, 1.28, -0.25);
  rigRoot.add(wakeMesh);

  let mixer: THREE.AnimationMixer | null = null;
  let modelRoot: THREE.Object3D | null = null;
  const bones = new Map<string, THREE.Object3D>();
  const lampMaterials: THREE.MeshStandardMaterial[] = [];
  const suitMaterials: THREE.MeshStandardMaterial[] = [];
  let visorMat: THREE.MeshStandardMaterial | null = null;

  const qTmp = new THREE.Quaternion();
  const qTarget = new THREE.Quaternion();
  const eTmp = new THREE.Euler(0, 0, 0, 'YXZ');
  const lookMat = new THREE.Matrix4();
  const upVec = new THREE.Vector3(0, 1, 0);
  const zeroVec = new THREE.Vector3();
  const aimDir = new THREE.Vector3();
  const currentQuat = new THREE.Quaternion();
  let hasInitialOrientation = false;

  const ready = new Promise<void>((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      '/models/start/traveller.glb',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const raw of mats) {
              const m = raw as THREE.MeshStandardMaterial;
              if (!m || !m.isMeshStandardMaterial) continue;
              if (m.name.includes('Helmet_lamps')) {
                m.emissive = new THREE.Color('#c8f1ff');
                m.emissiveIntensity = 1.1;
                lampMaterials.push(m);
              } else if (m.name.includes('Visor')) {
                m.metalness = 0.94;
                m.roughness = 0.08;
                m.envMapIntensity = 2.0;
                visorMat = m;
              } else if (/Suit|Shell|Harness|Safety/.test(m.name)) {
                m.envMapIntensity = 1.15;
                suitMaterials.push(m);
              }
            }
          }
          if (obj.name.startsWith('mixamorig')) {
            const key = obj.name.replace(/^mixamorig:?/, '');
            bones.set(key, obj);
          }
        });

        // Normalize feet to y = 0 in rigRoot local space.
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        model.position.y -= box.min.y;
        modelRoot = model;
        rigRoot.add(model);

        if (gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          const breathing =
            gltf.animations.find((a) => a.name === 'Breathing') ?? gltf.animations[0];
          if (breathing) {
            mixer.clipAction(breathing).play();
          }
        }
        onProgress?.(1);
        resolve();
      },
      (evt) => {
        if (evt.total > 0) {
          onProgress?.(Math.min(0.95, evt.loaded / evt.total));
        }
      },
      () => {
        // Fallback so the experience still runs gracefully if the GLB fails to load.
        onProgress?.(1);
        resolve();
      },
    );
  });

  const applyBoneEuler = (name: string, rx: number, ry: number, rz: number): void => {
    const b = bones.get(name);
    if (!b) return;
    eTmp.set(rx, ry, rz, 'XYZ');
    qTmp.setFromEuler(eTmp);
    b.quaternion.multiply(qTmp);
  };

  return {
    group,
    ready,
    update({ dt, time, t, velocity, pointer, position, tangent, bank, guts, reduced }) {
      group.position.copy(position);

      // Phase weights across the 4 stages:
      // Stage 01 (0..0.15): grounded hero on cliff facing 3/4 towards viewer/horizon
      // Stage 02 (0.16..0.44): gentle low-gravity canyon drift
      // Stage 03 (0.45..0.85): heroic zero-G flight along the Lightline
      // Stage 04 (0.86..1.0): serene level hover facing 3/4 towards the viewer beside the ring
      const driftWeight = smoothstep(0.11, 0.24, t) * (1 - smoothstep(0.84, 0.94, t));
      const flyWeight = smoothstep(0.42, 0.56, t) * (1 - smoothstep(0.82, 0.93, t));
      const arrivalWeight = smoothstep(0.84, 0.96, t);
      const speedBoost = Math.min(1, Math.abs(velocity) * 20);

      // Compute desired world orientation of the astronaut's root.
      if (flyWeight > 0.01 || driftWeight > 0.01) {
        aimDir.copy(tangent).normalize();
        // Mixamo forward is +Z, while lookAt points -Z towards target, so look at -aimDir.
        lookMat.lookAt(zeroVec, aimDir.clone().negate(), upVec);
        qTarget.setFromRotationMatrix(lookMat);
      }

      // Grounded stance orientation on cliff: facing slightly right-front (shows right arm Brazilian flag!).
      const cliffQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.62, 0));
      // Final arrival orientation: serene 3/4 towards camera, showing right arm flag & visor!
      const arriveQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.52, 0));

      const desired = cliffQuat.clone();
      if (driftWeight > 0) {
        desired.slerp(qTarget, driftWeight);
      }
      if (arrivalWeight > 0) {
        desired.slerp(arriveQuat, arrivalWeight);
      }

      if (!hasInitialOrientation) {
        currentQuat.copy(desired);
        hasInitialOrientation = true;
      } else {
        currentQuat.slerp(desired, reduced ? 1 : Math.min(1, dt * 6));
      }
      group.quaternion.copy(currentQuat);

      // Pitch the body forward into flight and bank into spline curves.
      const hoverBob = reduced
        ? 0
        : (Math.sin(time * 1.45) * 0.07 + Math.cos(time * 0.8) * 0.03) *
          (driftWeight + arrivalWeight);
      const flightPitch =
        flyWeight * (0.98 + speedBoost * 0.24) + driftWeight * (1 - flyWeight) * 0.22;
      const flightRoll = -bank * (0.45 + flyWeight * 0.9);
      rigRoot.position.set(0, hoverBob, 0);
      rigRoot.rotation.set(flightPitch, 0, flightRoll);

      // Update idle Breathing clip first, then layer procedural zero-G poses on top.
      if (mixer) {
        mixer.update(reduced ? 0 : Math.min(dt, 0.05));
      }

      if (modelRoot) {
        // Subtle head / upper chest pointer tracking when grounded or arrived.
        const calmWatch = Math.max(1 - driftWeight, arrivalWeight);
        if (calmWatch > 0.01) {
          const px = reduced ? 0 : pointer.x;
          const py = reduced ? 0 : pointer.y;
          applyBoneEuler('Spine2', py * 0.08 * calmWatch, px * 0.18 * calmWatch, 0);
          applyBoneEuler('Head', py * 0.14 * calmWatch, px * 0.28 * calmWatch, 0);
        }

        // During flight: head tilts up to look forward along the trajectory; arms sweep gently back;
        // knees softly tuck for natural zero-G weightlessness.
        if (flyWeight > 0.005 || driftWeight > 0.005) {
          const f = flyWeight;
          const d = driftWeight * (1 - flyWeight);
          const sway = reduced ? 0 : Math.sin(time * 1.7) * 0.05;

          applyBoneEuler('Spine', -0.1 * f, 0, 0);
          applyBoneEuler('Spine2', -0.24 * f, 0, 0);
          applyBoneEuler('Neck', -0.25 * f, 0, 0);
          applyBoneEuler('Head', -0.35 * f, 0, 0);

          // Arms: relaxed out in drift, swept sleekly along sides in flight.
          applyBoneEuler('LeftArm', 0.15 * f + sway * d, 0.12 * f, -0.35 * f - 0.14 * d);
          applyBoneEuler('RightArm', 0.15 * f - sway * d, -0.12 * f, 0.35 * f + 0.14 * d);
          applyBoneEuler('LeftForeArm', 0.25 * f + 0.15 * d, 0, 0.18 * f);
          applyBoneEuler('RightForeArm', 0.25 * f + 0.15 * d, 0, -0.18 * f);

          // Legs: natural asymmetric floating bend.
          applyBoneEuler('LeftUpLeg', 0.12 * f + 0.22 * d + sway * 0.6, 0, 0.04 * f);
          applyBoneEuler('RightUpLeg', -0.04 * f + 0.12 * d - sway * 0.6, 0, -0.04 * f);
          applyBoneEuler('LeftLeg', 0.24 * f + 0.28 * d, 0, 0);
          applyBoneEuler('RightLeg', 0.14 * f + 0.18 * d, 0, 0);
        }
      }

      // Helmet lamps glow brighter inside the dark concrete canyon and soften in bright space.
      const canyonDark = smoothstep(0.12, 0.28, t) * (1 - smoothstep(0.48, 0.65, t));
      const lampGlow = 0.8 + canyonDark * 2.4 + guts * 1.5;
      for (const m of lampMaterials) {
        m.emissiveIntensity = lampGlow;
      }
      if (visorMat) {
        visorMat.envMapIntensity = 1.6 + smoothstep(0.45, 0.85, t) * 1.3;
      }

      // Thruster light-wake glows behind him during high-energy flight (Stage 03).
      wakeUniforms.uTime.value = time;
      wakeUniforms.uIntensity.value = flyWeight * (0.45 + speedBoost * 0.9);
      wakeMesh.visible = flyWeight > 0.02;
    },
    getWorldAnchor(out: THREE.Vector3) {
      out.copy(group.position);
      out.y += 1.05;
      return out;
    },
    dispose() {
      wakeGeo.dispose();
      wakeMat.dispose();
      suitMaterials.length = 0;
      lampMaterials.length = 0;
    },
  };
}
