/**
 * The launch site, from real assets: the rocket on its pad beside the launch tower, lit white
 * by floodlights and venting vapour, a deep-space dish on the plain, scanned desert rocks and
 * plants around the traveller.
 *
 * Lab copies live in public/models/lab (not in git). Sources and credits:
 * reference/inspiration/2026-11-26-earth-start/models/CREDITS.txt.
 */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { fbm, heightAt } from './terrain';

const params = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (params.has(k) ? Number(params.get(k)) : d);

const loader = new GLTFLoader().setDRACOLoader(
  new DRACOLoader().setDecoderPath('/models/lab/draco/'),
);
const load = (url: string): Promise<GLTF> => loader.loadAsync(url);

/** Where the pad stands: about a kilometre ahead, left of the frame. */
export const PAD_AT = new THREE.Vector3(-300, 0, -1050);
/** The dish, on the plain to the right. */
export const DISH_AT = new THREE.Vector3(90, 0, -760);

const hash = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function shadows(o: THREE.Object3D, cast = true): void {
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = cast;
      c.receiveShadow = true;
    }
  });
}

/** Vapour around the base of the rocket: soft billboards lit by the floodlights. */
export function createVapour(at: THREE.Vector3, count = 60) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const map = new THREE.CanvasTexture(canvas);
  const group = new THREE.Group();
  const puffs: { s: THREE.Sprite; seed: number }[] = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map,
      color: 0xdfe6f2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    });
    const s = new THREE.Sprite(mat);
    group.add(s);
    puffs.push({ s, seed: Math.random() });
  }
  group.position.copy(at);
  return {
    object: group,
    update(t: number) {
      for (const { s, seed } of puffs) {
        // Each puff rises and drifts with the wind, grows and fades, then starts again.
        const life = (t * 0.05 + seed) % 1;
        const side = (seed - 0.5) * 2;
        s.position.set(
          side * 30 + life * 60,
          4 + life * 45 + seed * 10,
          (hash(seed, 3) - 0.5) * 30,
        );
        const size = 14 + life * 55;
        s.scale.set(size, size, 1);
        s.material.opacity = Math.sin(life * Math.PI) * 0.22;
      }
    },
  };
}

export interface LaunchSite {
  group: THREE.Group;
  ready: Promise<void>;
  update(t: number): void;
}

export function createLaunchSite(): LaunchSite {
  const group = new THREE.Group();
  const vapourAt = PAD_AT.clone().setY(heightAt(PAD_AT.x, PAD_AT.z) + 18);
  const vapour = createVapour(vapourAt);
  group.add(vapour.object);

  const pad = new THREE.Group();
  pad.position.set(PAD_AT.x, heightAt(PAD_AT.x, PAD_AT.z), PAD_AT.z);
  // Tower on the right of the rocket as seen from the camera.
  pad.rotation.y = num('padrot', 1.1);
  group.add(pad);

  // Floodlights: poles around the pad with hard white lamps, and the beams that light the
  // rocket from below.
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6.2, 6.6) });
  for (const [x, z] of [
    [-90, 60],
    [80, 90],
    [-70, -80],
    [95, -60],
  ] as const) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.2, 70, 6),
      new THREE.MeshStandardMaterial({ color: 0x2a2c30 }),
    );
    pole.position.set(x, 35, z);
    pad.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 6), lamp);
    head.position.set(x, 71, z);
    pad.add(head);
    const beam = new THREE.SpotLight(0xe8f0ff, 1.2e5, 600, 0.3, 0.6, 2);
    beam.position.set(x, 72, z);
    beam.target.position.set(0, 60, 0);
    pad.add(beam, beam.target);
  }

  const ready = Promise.all([
    load('/models/lab/saturn-v.glb'),
    load('/models/lab/mobile-launcher.glb'),
    load('/models/lab/dish-70m.glb'),
  ]).then(([rocket, tower, dish]) => {
    // The rocket: 110 m tall. Its decals (flags and lettering) are dropped: no national or
    // agency marks on our launcher.
    rocket.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats as THREE.MeshStandardMaterial[]) {
        if (m.map) {
          m.map = null;
          m.color.set(0xf2f2f0);
          m.needsUpdate = true;
        }
        m.roughness = Math.max(m.roughness, 0.45);
      }
    });
    rocket.scene.scale.setScalar(110 / 12.85);
    // The tower: about 115 m to the top of its mast.
    tower.scene.scale.setScalar(115 / 246.4 / 0.01);
    pad.add(tower.scene);
    rocket.scene.position.set(0, 23, 0);
    pad.add(rocket.scene);
    shadows(pad);

    // The dish, pointing up at the sky.
    dish.scene.scale.setScalar(0.76);
    dish.scene.position.set(DISH_AT.x, heightAt(DISH_AT.x, DISH_AT.z), DISH_AT.z);
    dish.scene.rotation.y = -0.6;
    shadows(dish.scene);
    group.add(dish.scene);
  });

  return {
    group,
    ready: ready.then(() => undefined),
    update(t) {
      vapour.update(t);
    },
  };
}

/** Scanned rocks and desert plants, scattered on the plain (instanced). */
export async function createScatter(): Promise<THREE.Group> {
  const group = new THREE.Group();
  const [b2, b4, rocks, trunk, bush] = await Promise.all([
    load('/models/lab/namaqualand_boulder_02/namaqualand_boulder_02.gltf'),
    load('/models/lab/namaqualand_boulder_04/namaqualand_boulder_04.gltf'),
    load('/models/lab/namaqualand_rocks_01/namaqualand_rocks_01.gltf'),
    load('/models/lab/dead_quiver_trunk/dead_quiver_trunk.gltf'),
    load('/models/lab/othonna_cerarioides/othonna_cerarioides.gltf'),
  ]);
  const meshes = (g: GLTF): THREE.Mesh[] => {
    const out: THREE.Mesh[] = [];
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) out.push(o);
    });
    return out;
  };

  const scatter = (
    source: THREE.Mesh,
    count: number,
    place: (i: number) => { x: number; z: number; s: number } | null,
  ): void => {
    const geo = source.geometry.clone();
    geo.computeBoundingBox();
    const inst = new THREE.InstancedMesh(geo, source.material, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let n = 0;
    for (let i = 0; i < count * 6 && n < count; i++) {
      const p = place(i);
      if (!p) continue;
      q.setFromEuler(new THREE.Euler(0, hash(i, 9) * Math.PI * 2, 0));
      const y = heightAt(p.x, p.z) - p.s * 0.08;
      m.compose(new THREE.Vector3(p.x, y, p.z), q, new THREE.Vector3(p.s, p.s, p.s));
      inst.setMatrixAt(n++, m);
    }
    inst.count = n;
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  };

  // Keep a clear lane between the camera and the traveller, and around him.
  const clear = (x: number, z: number): boolean =>
    Math.hypot(x - 1.7, z + 1.5) < 2.5 || (Math.abs(x) < 3.5 && z > -4 && z < 12);

  const near =
    (seedA: number, spread: number, depth: number, size: number, sizeVar: number) =>
    (i: number) => {
      const x = (hash(i, seedA) - 0.5) * spread;
      const z = 8 - Math.pow(hash(i, seedA + 1), 1.6) * depth;
      if (clear(x, z)) return null;
      // Clumps: rocks gather where the ground noise says so.
      if (fbm(x * 0.05 + seedA, z * 0.05) < 0.45) return null;
      return { x, z, s: size + Math.pow(hash(i, seedA + 2), 3) * sizeVar };
    };

  for (const [g, count, seed, size, vary] of [
    [b2, 30, 11, 0.25, 0.9],
    [b4, 30, 21, 0.25, 0.8],
  ] as const) {
    const mesh = meshes(g)[0];
    if (mesh) scatter(mesh, count, near(seed, 160, 220, size, vary));
  }
  for (const [k, mesh] of meshes(rocks).entries())
    scatter(mesh, 140, near(31 + k * 7, 60, 70, 1.2, 2.5));
  for (const [k, mesh] of meshes(bush).entries()) {
    if (k > 3) break;
    scatter(mesh, 18, near(51 + k * 5, 120, 160, 0.35, 0.4));
  }
  const tree = params.has('tree') ? meshes(trunk)[0] : undefined;
  if (tree) {
    // One dead tree on the left, against the sky.
    const t = tree.clone();
    t.position.set(-9, heightAt(-9, -14) - 0.1, -14);
    t.scale.setScalar(2.4);
    t.rotation.y = 1.1;
    t.castShadow = true;
    group.add(t);
  }
  return group;
}
