/**
 * The astronaut: the site's own suit (public/models/start/traveller.glb, adapted from "Astronaut"
 * by Jungle Jim, CC BY 4.0, Brazilian flag on the right arm), breathing, and when he flies, his
 * limbs eased into a float. His helmet lamps are the light of the whole story: a spot light, a
 * beam you see in the fog, and the point the light trail is drawn from.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dressSuit } from '../image/look';
import { attachInsideOutside } from '../stages/inside-outside';
import { fitVisor, loadVisorAssets, type VisorFace } from '../image/visor';

interface Limb {
  bone: THREE.Object3D;
  child: THREE.Object3D;
  /** Where it points when he floats, in his own frame (+z ahead, +y up, +x his left). */
  float: THREE.Vector3;
}

const BEAM_VERTEX = /* glsl */ `
varying float vAlong;
varying vec3 vN;
varying vec3 vView;
varying vec3 vWorld;
void main() {
  vAlong = uv.y;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const BEAM_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength, uTime;
uniform vec3 uLampPos, uLampDir;
varying float vAlong;
varying vec3 vN;
varying vec3 vView;
varying vec3 vWorld;
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  // vAlong is 1 at the lamp, 0 at the far end.
  float along = pow(clamp(vAlong, 0.0, 1.0), 1.6);
  float edge = pow(abs(dot(normalize(vN), normalize(vView))), 1.4);
  // Dust in the beam: slow, fine.
  float dust = 0.85 + 0.15 * sin(vWorld.x * 3.1 + uTime * 0.7) * sin(vWorld.y * 2.7 - uTime * 0.5) * sin(vWorld.z * 3.3);
  // Looking into the lamp, the beam would be a wall of light: only its edge shows.
  float facing = max(dot(uLampDir, normalize(cameraPosition - uLampPos)), 0.0);
  float a = along * edge * uStrength * dust * (1.0 - 0.97 * pow(facing, 1.2));
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

export interface Astronaut {
  root: THREE.Group;
  /** Where the lamps are and where they point (world), for the trail, the sea and the clouds. */
  lampPos: THREE.Vector3;
  lampDir: THREE.Vector3;
  /** Lamp offset from his waist in his own frame, once loaded. */
  lampLocal: THREE.Vector3;
  /** His right hand (world), once loaded. */
  handPos: THREE.Vector3;
  ready: Promise<void>;
  /** Elias's face loaded behind the visor (image/visor.ts). */
  readonly hasFace: boolean;
  /** 0: the visor clear, his face behind it. 1: sealed for the flight. Without the face, sealed. */
  setSeal(v: number): void;
  /** Light on his face behind the visor, 0 (almost dark) to 1 (image/visor.ts). */
  setFaceLight(v: number): void;
  update(o: {
    dt: number;
    fly: number;
    lamp: number;
    color: THREE.Color;
    fog: number;
    time: number;
    /** The camera's position: lamps seen head-on are held back so the helmet keeps its outline. */
    eye: THREE.Vector3;
    /** Where a stage wants the lamps to point (world direction), and how much (0 to 1). */
    aim?: THREE.Vector3;
    aimWeight?: number;
    /** 0 to 1: his right hand comes up under his chin, holding something small (the ad). */
    hold?: number;
    /**
     * 0 to 1: hanging in the air, mid-step (Neon's frames, Elias's choice): upright and loose,
     * legs apart with the knees bent and one foot ahead, arms down and away, hands open.
     */
    hover?: number;
    /** 0 to 1: the conductor's raised right hand, reaching towards what he keeps in time. */
    raise?: number;
  }): void;
}

/** The right arm holding something under his chin: upper arm down and forward, forearm up. */
/** The hover, limb by limb (in his own frame: +x his left, +y up, +z his front). */
const HOVER: readonly THREE.Vector3[] = [
  new THREE.Vector3(0.62, -0.76, 0.1).normalize(),
  new THREE.Vector3(0.38, -0.82, 0.34).normalize(),
  new THREE.Vector3(-0.62, -0.76, 0.06).normalize(),
  new THREE.Vector3(-0.4, -0.8, 0.3).normalize(),
  new THREE.Vector3(0.34, -0.84, 0.42).normalize(),
  new THREE.Vector3(0.12, -0.7, -0.7).normalize(),
  new THREE.Vector3(-0.32, -0.92, -0.1).normalize(),
  new THREE.Vector3(-0.1, -0.66, -0.74).normalize(),
];

/** The raised right arm of the conductor: up, forward and a little out. */
const RAISE_UPPER = new THREE.Vector3(-0.38, 0.62, 0.68).normalize();
const RAISE_FORE = new THREE.Vector3(-0.12, 0.9, 0.42).normalize();

const HOLD_UPPER = new THREE.Vector3(-0.12, -0.3, 0.95).normalize();
const HOLD_FORE = new THREE.Vector3(0.62, 0.74, 0.25).normalize();

export function createAstronaut(renderer: THREE.WebGLRenderer): Astronaut {
  const root = new THREE.Group();
  const lampPos = new THREE.Vector3();
  const lampDir = new THREE.Vector3(0, 0, -1);
  const lampLocal = new THREE.Vector3(0, 0.75, 0.2);
  const handPos = new THREE.Vector3();
  let rightHand: THREE.Object3D | null = null;
  const anchor = new THREE.Object3D();
  const aimAt = new THREE.Object3D();
  let mixer: THREE.AnimationMixer | null = null;
  const limbs: Limb[] = [];
  const lampMats: THREE.MeshStandardMaterial[] = [];

  // The lamp: a narrow spot that lights the world, and the beam you see in the air.
  const spot = new THREE.SpotLight(0xdfe9ff, 0, 80, 0.5, 0.6, 1.5);
  spot.castShadow = false;
  const beamGeo = new THREE.CylinderGeometry(0.06, 3.4, 16, 28, 1, true);
  // Along -y in the geometry: lamp at the top (uv.y 1). Turn it to point along +z.
  beamGeo.translate(0, -8, 0).rotateX(-Math.PI / 2);
  const beamUniforms = {
    uColor: { value: new THREE.Color() },
    uStrength: { value: 0 },
    uTime: { value: 0 },
    uLampPos: { value: new THREE.Vector3() },
    uLampDir: { value: new THREE.Vector3() },
  };
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      uniforms: beamUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  beam.frustumCulled = false;
  // The lamp itself, seen from the front.
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.15, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(c);
  })();
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  glow.scale.setScalar(0.3);

  // His light comes from image/look.ts (rig), which travels with him.
  let face: VisorFace | null = null;
  const faceAssets = loadVisorAssets();

  const ready = new Promise<void>((resolve, reject) => {
    const load = (tries: number): void => {
      new GLTFLoader().load(
        '/models/start/traveller.glb',
        (gltf) =>
          void faceAssets.then((assets) => {
            const model = gltf.scene;
            dressSuit(model);
            if (assets) face = fitVisor(model, assets);
            // Inside / Outside reaches the suit too: its seams and grid under the fabric.
            const wired = new Set<THREE.Material>();
            model.traverse((o) => {
              if (!(o instanceof THREE.Mesh)) return;
              const m = o.material as THREE.Material;
              if (m instanceof THREE.MeshStandardMaterial && !wired.has(m)) {
                wired.add(m);
                attachInsideOutside(m);
              }
            });
            let hips: THREE.Object3D | null = null;
            let chest: THREE.Object3D | null = null;
            const bones = new Map<string, THREE.Object3D>();
            let lampMesh: THREE.Mesh | null = null;
            model.traverse((o) => {
              if (o instanceof THREE.Mesh) {
                o.frustumCulled = false;
                const mat = o.material as THREE.MeshStandardMaterial;
                if (mat.name.includes('lamps')) {
                  lampMats.push(mat);
                  lampMesh = o;
                }
                if (mat.name.includes('Visor')) {
                  mat.envMapIntensity = 1.6;
                  mat.roughness = Math.min(mat.roughness, 0.12);
                }
              }
              if (o.name.startsWith('mixamorig')) bones.set(o.name.slice(9), o);
              if (o.name === 'mixamorigHips') hips = o;
              if (o.name === 'mixamorigSpine2') chest = o;
            });
            model.updateMatrixWorld(true);
            const hipsY = hips
              ? (hips as THREE.Object3D).getWorldPosition(new THREE.Vector3()).y
              : 1;
            model.position.y = -hipsY;
            root.add(model);
            model.updateMatrixWorld(true);

            // The lamps: the centre of their part of the mesh, carried by the chest (the helmet
            // is fixed to the torso, as in a real suit).
            const centre = new THREE.Vector3(0, 1.7, 0.19);
            const lm = lampMesh as THREE.Mesh | null;
            if (lm) {
              lm.geometry.computeBoundingBox();
              const bb = lm.geometry.boundingBox;
              // Skinned: its geometry is in the model's own frame (metres, feet at 0).
              if (bb) bb.getCenter(centre);
            }
            model.localToWorld(centre);
            root.updateMatrixWorld(true);
            lampLocal.copy(root.worldToLocal(centre.clone()));
            const holder = (chest as THREE.Object3D | null) ?? model;
            holder.add(anchor);
            anchor.position.copy(holder.worldToLocal(centre.clone()));
            // Forward in the holder's frame.
            const wq = holder.getWorldQuaternion(new THREE.Quaternion()).invert();
            const rq = root.getWorldQuaternion(new THREE.Quaternion());
            const f = new THREE.Vector3(0, -0.18, 1)
              .normalize()
              .applyQuaternion(rq)
              .applyQuaternion(wq);
            anchor.add(aimAt);
            aimAt.position.copy(f);
            restAim.copy(f);
            anchor.add(spot);
            // The light starts a little ahead of the helmet, so it never burns his own suit.
            spot.position.copy(f).multiplyScalar(0.55);
            spot.target = aimAt;
            anchor.add(glow);
            glow.position.copy(f).multiplyScalar(0.06);
            anchor.add(beam);
            beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f);

            const limb = (a: string, b: string, x: number, y: number, z: number): void => {
              const bone = bones.get(a);
              const child = bones.get(b);
              if (bone && child)
                limbs.push({ bone, child, float: new THREE.Vector3(x, y, z).normalize() });
            };
            // In flight (head first, along where he goes) the limbs trail back, streamlined: arms
            // along the body a little open, legs long and together, knees barely bent.
            limb('LeftArm', 'LeftForeArm', 0.34, -0.9, -0.12);
            limb('LeftForeArm', 'LeftHand', 0.16, -0.95, -0.2);
            limb('RightArm', 'RightForeArm', -0.34, -0.9, -0.12);
            limb('RightForeArm', 'RightHand', -0.16, -0.95, -0.2);
            rightHand = bones.get('RightHand') ?? null;
            limb('LeftUpLeg', 'LeftLeg', 0.07, -1, -0.04);
            limb('LeftLeg', 'LeftFoot', 0.04, -1, -0.18);
            limb('RightUpLeg', 'RightLeg', -0.07, -1, -0.02);
            limb('RightLeg', 'RightFoot', -0.04, -1, -0.12);

            if (gltf.animations.length) {
              mixer = new THREE.AnimationMixer(model);
              const clip =
                gltf.animations.find((c) => c.name === 'Breathing') ?? gltf.animations[0];
              if (clip) mixer.clipAction(clip).play();
            }

            // A night for the visor to reflect: dark, a horizon line, a few warm lights.
            const env = new THREE.Scene();
            env.background = new THREE.Color(0x020306);
            const band = new THREE.Mesh(
              new THREE.CylinderGeometry(10, 10, 1.2, 32, 1, true),
              new THREE.MeshBasicMaterial({ color: 0x1a2030, side: THREE.BackSide }),
            );
            env.add(band);
            for (let i = 0; i < 9; i++) {
              const s = new THREE.Mesh(
                new THREE.SphereGeometry(0.12, 8, 8),
                new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.4, 0.7) }),
              );
              const ang = -0.9 + i * 0.22;
              s.position.set(Math.sin(ang) * 9, 0.1 + (i % 3) * 0.08, -Math.cos(ang) * 9);
              env.add(s);
            }
            const pmrem = new THREE.PMREMGenerator(renderer);
            const envMap = pmrem.fromScene(env, 0.02).texture;
            model.traverse((o) => {
              if (o instanceof THREE.Mesh) {
                const mat = o.material as THREE.MeshStandardMaterial;
                mat.envMap = envMap;
                if (!mat.name.includes('Visor')) mat.envMapIntensity = 0.5;
              }
            });
            pmrem.dispose();
            resolve();
          }),
        undefined,
        (err) => {
          if (tries > 1) setTimeout(() => load(tries - 1), 700);
          else reject(err instanceof Error ? err : new Error('model'));
        },
      );
    };
    load(3);
  });

  const toEye = new THREE.Vector3();
  const restAim = new THREE.Vector3(0, 0, 1);
  const localAim = new THREE.Vector3();
  const anchorQ = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const cur = new THREE.Vector3();
  const want = new THREE.Vector3();
  const bw = new THREE.Vector3();
  const cw = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const qp = new THREE.Quaternion();
  const rootQ = new THREE.Quaternion();
  const ident = new THREE.Quaternion();

  return {
    root,
    lampPos,
    lampDir,
    lampLocal,
    handPos,
    ready,
    get hasFace() {
      return face !== null;
    },
    setFaceLight(v) {
      face?.setLight(v);
    },
    setSeal(v) {
      face?.setSeal(v);
    },
    update({
      dt,
      fly,
      lamp,
      color,
      fog,
      time,
      eye,
      aim,
      aimWeight = 0,
      hold = 0,
      hover = 0,
      raise = 0,
    }) {
      mixer?.update(dt);
      root.updateMatrixWorld(true);
      // Ease the limbs into the float, as far as he flies; the right arm up to his chin to hold.
      if (fly > 0.01 || hold > 0.01 || hover > 0.01 || raise > 0.01) {
        root.getWorldQuaternion(rootQ);
        for (const [i, l] of limbs.entries()) {
          l.bone.getWorldPosition(bw);
          l.child.getWorldPosition(cw);
          cur.subVectors(cw, bw).normalize();
          const held = i === 2 ? HOLD_UPPER : i === 3 ? HOLD_FORE : null;
          // A slow drift, so he is never a statue.
          want
            .copy(l.float)
            .lerp(HOVER[i] ?? l.float, hover)
            .lerp(held ?? l.float, hold)
            .lerp(
              i === 2 ? RAISE_UPPER : i === 3 ? RAISE_FORE : l.float,
              i === 2 || i === 3 ? raise : 0,
            )
            .add(
              bw.set(Math.sin(time * 0.6 + l.float.x * 5) * 0.06, 0, Math.cos(time * 0.5) * 0.05),
            )
            .normalize()
            .applyQuaternion(rootQ);
          q.setFromUnitVectors(cur, want);
          // Towards identity by what is left of the weight. (slerpQuaternions(ident, q, w) would
          // copy ident into q before reading it: every limb pose came out as no rotation at all.)
          q.slerp(ident, 1 - Math.min(1, Math.max(fly, hover, held ? Math.max(hold, raise) : 0)));
          l.bone.getWorldQuaternion(qb);
          qb.premultiply(q);
          (l.bone.parent ?? root).getWorldQuaternion(qp);
          l.bone.quaternion.copy(qp.invert().multiply(qb));
          l.bone.updateMatrixWorld(true);
        }
      }
      // Seen head-on, and more so in fog, the lamps would bloom over the whole helmet.
      toEye.subVectors(eye, lampPos).normalize();
      const facing = Math.max(0, lampDir.dot(toEye));
      const glare = Math.pow(facing, 1.5) * (0.8 + 0.2 * Math.min(1, fog * 18));
      for (const m of lampMats) {
        m.emissive.copy(color);
        m.emissiveIntensity = 0.1 + lamp * 3.5 * (1 - 0.8 * glare);
      }
      spot.color.copy(color);
      // Aimed at the frame a few metres away, the same lamp would burn it white.
      spot.intensity = lamp * 2600 * (1 - 0.88 * Math.min(1, aimWeight));
      beamUniforms.uColor.value.copy(color);
      beamUniforms.uStrength.value = lamp * (0.2 + fog * 5);
      beamUniforms.uTime.value = time;
      glow.material.color.copy(color).multiplyScalar(0.5 + lamp * 1.2);
      glow.material.opacity = Math.min(1, lamp) * (1 - 0.9 * glare);
      glow.scale.setScalar(0.3 * (1 - 0.5 * glare));
      anchor.getWorldPosition(lampPos);
      // The lamps point where the helmet faces, or, when a stage asks, where it asks.
      anchor.updateMatrixWorld(true);
      anchor.getWorldQuaternion(anchorQ);
      lampDir.copy(restAim).applyQuaternion(anchorQ).normalize();
      if (aim && aimWeight > 0.001) {
        lampDir.lerp(aim, Math.min(1, aimWeight)).normalize();
        localAim.copy(lampDir).applyQuaternion(anchorQ.invert());
        aimAt.position.copy(localAim);
        spot.position.copy(localAim).multiplyScalar(0.55);
        beam.quaternion.setFromUnitVectors(Z, localAim);
      } else if (!aimAt.position.equals(restAim)) {
        aimAt.position.copy(restAim);
        spot.position.copy(restAim).multiplyScalar(0.55);
        beam.quaternion.setFromUnitVectors(Z, restAim);
      }
      beamUniforms.uLampPos.value.copy(lampPos);
      beamUniforms.uLampDir.value.copy(lampDir);
      rightHand?.getWorldPosition(handPos);
    },
  };
}
