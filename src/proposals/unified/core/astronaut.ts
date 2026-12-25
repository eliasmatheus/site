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
    /**
     * How far he arches his back (radians), with `lift`, so the helmet looks where he goes
     * (core/flight.ts, `Pose.arch`).
     */
    arch?: number;
    /** How far he lifts his head, the helmet on the neck (radians). */
    lift?: number;
    /** Bank into the turn (radians, + to his left): the inside arm drops, the outside one lifts. */
    bank?: number;
    reach?: number;
    /** His legs trailing up behind him, towards his back, in flight (0 to 1). */
    legs?: number;
  }): void;
}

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

/** Share of the arch carried by each bone of the back, from the waist up. */
const ARCH_SHARE: readonly number[] = [0.42, 0.34, 0.24];
/**
 * Where a piece of the suit counts as the helmet (its centre, metres, feet at 0, +z his front):
 * above the collar ring (1.52 at its centre), in front of the pack, between the shoulders.
 */
const HELMET_ABOVE = 1.555;
const HELMET_FRONT = -0.05;
const HELMET_HALF_WIDTH = 0.2;

/** Right hand reaching towards the bridge during the dive. */
const REACH = new THREE.Vector3(-0.36, 0.48, 0.8).normalize();
/** The right arm holding something under his chin: upper arm down and forward, forearm up. */
const HOLD_UPPER = new THREE.Vector3(-0.12, -0.3, 0.95).normalize();
const HOLD_FORE = new THREE.Vector3(0.62, 0.74, 0.25).normalize();

/**
 * Passes the helmet's pieces of `geometry` from the chest bone (`chest`) to the neck bone (`neck`).
 * A piece is a connected part of the mesh (vertices at the same place count as joined, across UV
 * seams); it moves as a whole when it hangs on the chest alone and sits on the head: above the
 * collar, in front of the pack and between the shoulders. Rigid, so nothing stretches.
 */
function moveHelmetToNeck(geometry: THREE.BufferGeometry, chest: number, neck: number): void {
  const pos = geometry.getAttribute('position');
  const idx = geometry.getAttribute('skinIndex');
  const wt = geometry.getAttribute('skinWeight');
  const index = geometry.getIndex();
  if (!pos || !idx || !wt || !index) return;
  const n = pos.count;
  const parent = new Int32Array(n);
  for (let v = 0; v < n; v++) parent[v] = v;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      const p = parent[parent[x] ?? x] ?? x;
      parent[x] = p;
      x = p;
    }
    return x;
  };
  const join = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let t = 0; t + 2 < index.count; t += 3) {
    join(index.getX(t), index.getX(t + 1));
    join(index.getX(t), index.getX(t + 2));
  }
  const at = new Map<string, number>();
  for (let v = 0; v < n; v++) {
    const key = `${pos.getX(v).toFixed(4)},${pos.getY(v).toFixed(4)},${pos.getZ(v).toFixed(4)}`;
    const other = at.get(key);
    if (other === undefined) at.set(key, v);
    else join(v, other);
  }
  // Per piece: centre, and whether every vertex hangs on the chest alone.
  const sum = new Map<number, { x: number; y: number; z: number; n: number; chest: boolean }>();
  for (let v = 0; v < n; v++) {
    const r = find(v);
    let p = sum.get(r);
    if (!p) {
      p = { x: 0, y: 0, z: 0, n: 0, chest: true };
      sum.set(r, p);
    }
    p.x += pos.getX(v);
    p.y += pos.getY(v);
    p.z += pos.getZ(v);
    p.n++;
    let w = 0;
    if (idx.getX(v) === chest) w += wt.getX(v);
    if (idx.getY(v) === chest) w += wt.getY(v);
    if (idx.getZ(v) === chest) w += wt.getZ(v);
    if (idx.getW(v) === chest) w += wt.getW(v);
    if (w < 0.98) p.chest = false;
  }
  let moved = false;
  for (let v = 0; v < n; v++) {
    const p = sum.get(find(v));
    if (!p || !p.chest) continue;
    const y = p.y / p.n;
    const z = p.z / p.n;
    const x = p.x / p.n;
    if (y < HELMET_ABOVE || z < HELMET_FRONT || Math.abs(x) > HELMET_HALF_WIDTH) continue;
    idx.setXYZW(v, neck, 0, 0, 0);
    wt.setXYZW(v, 1, 0, 0, 0);
    moved = true;
  }
  if (moved) {
    idx.needsUpdate = true;
    wt.needsUpdate = true;
  }
}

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
  /** His feet: pointed in flight, along the shin, not at a right angle as when he stands. */
  const feet: { shin: THREE.Object3D; foot: THREE.Object3D; toe: THREE.Object3D }[] = [];
  /** Spine, Spine1, Spine2: the back he arches to look ahead. */
  const back: THREE.Object3D[] = [];
  const neckRest = new THREE.Quaternion();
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
          void faceAssets.then(async (assets) => {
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

            // The helmet rides the neck: in flight he lifts his head to where he goes (the suit's
            // helmet was weighted to the chest alone). Whole pieces of the mesh pass to the neck,
            // never part of one, so the helmet turns rigidly (shell, visor, lamps and the face
            // inside); the collar and the pack stay on the chest.
            const neck = bones.get('Neck') ?? null;
            model.traverse((o) => {
              const ch = chest as THREE.Object3D | null;
              if (!(o instanceof THREE.SkinnedMesh) || !neck || !ch) return;
              const ni = o.skeleton.bones.indexOf(neck as THREE.Bone);
              const si = o.skeleton.bones.indexOf(ch as THREE.Bone);
              if (ni < 0 || si < 0) return;
              moveHelmetToNeck(o.geometry, si, ni);
            });
            if (neck) {
              back.push(neck);
              // Its rest turn, so the breathing clip does not carry the helmet away from the suit.
              neckRest.copy(neck.quaternion);
            }

            // The lamps: the centre of their part of the mesh, carried by the helmet.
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
            const holder = neck ?? (chest as THREE.Object3D | null) ?? model;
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
            // In flight his body is one long line, chest a little up: the arms (in the frame of
            // his chest) along his sides, hands near the hips, the legs (in the frame of his hips)
            // long behind him, together, knees soft, the right a little more bent.
            limb('LeftArm', 'LeftForeArm', 0.3, -0.92, -0.1);
            limb('LeftForeArm', 'LeftHand', 0.2, -0.95, 0.1);
            limb('RightArm', 'RightForeArm', -0.28, -0.93, -0.08);
            limb('RightForeArm', 'RightHand', -0.18, -0.95, 0.12);
            rightHand = bones.get('RightHand') ?? null;
            limb('LeftUpLeg', 'LeftLeg', 0.07, -1, -0.1);
            limb('LeftLeg', 'LeftFoot', 0.04, -1, -0.2);
            limb('RightUpLeg', 'RightLeg', -0.06, -1, -0.06);
            limb('RightLeg', 'RightFoot', -0.03, -1, -0.28);
            for (const side of ['Left', 'Right']) {
              const shin = bones.get(`${side}Leg`);
              const foot = bones.get(`${side}Foot`);
              const toe = bones.get(`${side}ToeBase`);
              if (shin && foot && toe) feet.push({ shin, foot, toe });
            }
            for (const id of ['Spine', 'Spine1', 'Spine2']) {
              const bone = bones.get(id);
              if (bone) back.splice(back.length - (neck ? 1 : 0), 0, bone);
            }

            if (gltf.animations.length) {
              mixer = new THREE.AnimationMixer(model);
              const clip =
                gltf.animations.find((c) => c.name === 'Breathing') ?? gltf.animations[0];
              if (clip) mixer.clipAction(clip).play();
            }

            // A task of its own for the reflection (its generator compiles and draws): the gate
            // stays answerable between the two.
            await new Promise((done) => setTimeout(done, 0));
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
  const chestQ = new THREE.Quaternion();
  const side = new THREE.Vector3();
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
      arch = 0,
      lift = 0,
      bank = 0,
      reach = 0,
      legs = 0,
    }) {
      mixer?.update(dt);
      // The helmet rides the neck now: hold it at rest, as it was on the chest.
      const neckBone = back[ARCH_SHARE.length];
      if (neckBone) neckBone.quaternion.copy(neckRest);
      root.updateMatrixWorld(true);
      root.getWorldQuaternion(rootQ);
      // The back arches about his own left-right axis, so the helmet comes up to where he goes.
      if ((arch > 0.001 || lift > 0.001) && back.length) {
        side.set(1, 0, 0).applyQuaternion(rootQ);
        for (const [i, bone] of back.entries()) {
          // Spine, Spine1 and Spine2 share the arch; the neck (last) lifts the helmet.
          const turn = i < ARCH_SHARE.length ? arch * (ARCH_SHARE[i] ?? 0) : lift;
          q.setFromAxisAngle(side, -turn);
          bone.getWorldQuaternion(qb);
          qb.premultiply(q);
          (bone.parent ?? root).getWorldQuaternion(qp);
          bone.quaternion.copy(qp.invert().multiply(qb));
          bone.updateMatrixWorld(true);
        }
      }
      // The arms hang from the arched chest, the legs from the hips.
      chestQ.setFromAxisAngle(side.set(1, 0, 0).applyQuaternion(rootQ), -arch).multiply(rootQ);
      // Ease the limbs into the float, as far as he flies; the right arm up to his chin to hold.
      if (fly > 0.01 || hold > 0.01 || hover > 0.01) {
        for (const [i, l] of limbs.entries()) {
          l.bone.getWorldPosition(bw);
          l.child.getWorldPosition(cw);
          cur.subVectors(cw, bw).normalize();
          const held = i === 2 ? HOLD_UPPER : i === 3 ? HOLD_FORE : null;
          const arm = i < 4;
          // A slow drift, so he is never a statue; in flight the legs keep a soft, uneven
          // flutter and the arms trim the turn (the inside one drops, the outside one lifts).
          const left = i === 0 || i === 1 || i === 4 || i === 5;
          const flutter = arm ? 0 : Math.sin(time * 1.7 + (left ? 0 : 2.1)) * 0.05 * fly;
          const trim = arm ? (left ? -bank : bank) * 0.55 * fly : 0;
          want
            .copy(l.float)
            // Towards his back (-z in his own frame): the legs trail higher behind him.
            .add(bw.set(0, 0, arm ? 0 : -legs))
            .normalize()
            .lerp(HOVER[i] ?? l.float, hover)
            .lerp(held ?? l.float, hold)
            .lerp(REACH, held ? reach : 0)
            .add(
              bw.set(
                Math.sin(time * 0.6 + l.float.x * 5) * 0.06,
                trim,
                Math.cos(time * 0.5) * 0.05 + flutter,
              ),
            )
            .normalize()
            .applyQuaternion(arm ? chestQ : rootQ);
          q.setFromUnitVectors(cur, want);
          // Towards identity by what is left of the weight. (slerpQuaternions(ident, q, w) would
          // copy ident into q before reading it: every limb pose came out as no rotation at all.)
          q.slerp(ident, 1 - Math.min(1, Math.max(fly, hover, held ? hold : 0)));
          l.bone.getWorldQuaternion(qb);
          qb.premultiply(q);
          (l.bone.parent ?? root).getWorldQuaternion(qp);
          l.bone.quaternion.copy(qp.invert().multiply(qb));
          l.bone.updateMatrixWorld(true);
        }
      }
      // The feet: in flight pointed, nearly in line with the shin (that is what sells the flight,
      // Elias); hanging, half relaxed; standing, as they are.
      const point = Math.max(fly * 0.97, hover * 0.45);
      if (point > 0.01) {
        for (const f of feet) {
          f.shin.getWorldPosition(bw);
          f.foot.getWorldPosition(cw);
          want.subVectors(cw, bw).normalize();
          f.toe.getWorldPosition(bw);
          cur.subVectors(bw, cw).normalize();
          // A little short of straight: a foot, not a stick.
          want.multiplyScalar(0.82).addScaledVector(cur, 0.18).normalize();
          q.setFromUnitVectors(cur, want);
          q.slerp(ident, 1 - point);
          f.foot.getWorldQuaternion(qb);
          qb.premultiply(q);
          (f.foot.parent ?? root).getWorldQuaternion(qp);
          f.foot.quaternion.copy(qp.invert().multiply(qb));
          f.foot.updateMatrixWorld(true);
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
