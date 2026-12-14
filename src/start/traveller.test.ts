import { readFileSync, statSync } from 'node:fs';
import {
  AnimationMixer,
  Box3,
  Matrix4,
  PropertyBinding,
  Quaternion,
  Vector3,
  type Bone,
  type SkinnedMesh,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';

// The Start's traveller is a binary exported from Blender. src/start/main.ts finds its clips,
// bones and materials by name, so a re-export that renames one leaves him standing still or
// unworn without an error. This reads the GLB's JSON chunk and holds it to those names.
const FILE = new URL('../../public/models/start/traveller.glb', import.meta.url);
/**
 * Fetched when the Start comes near, never by the landing. About 2.69 MB since the pack and
 * chest repairs (scripts/start/traveller.mjs), so the ceiling leaves only some 12 KB.
 */
const MAX_BYTES = 2_700_000;

interface Gltf {
  nodes: { name?: string }[];
  materials: { name?: string }[];
  meshes: { primitives: Primitive[] }[];
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset?: number }[];
  animations?: { name?: string; channels: { target: { node?: number } }[] }[];
  skins?: { joints: number[] }[];
  extensionsRequired?: string[];
}

interface Primitive {
  attributes: Record<string, number>;
  indices: number;
  material: number;
}

const readGltf = (): Gltf => {
  const glb = readFileSync(FILE);
  expect(glb.toString('ascii', 0, 4)).toBe('glTF');
  const length = glb.readUInt32LE(12);
  expect(glb.toString('ascii', 16, 20)).toBe('JSON');
  return JSON.parse(glb.toString('utf8', 20, 20 + length)) as Gltf;
};

describe('the Start traveller model', () => {
  const gltf = readGltf();
  // Three's GLTFLoader names objects the same way ("mixamorig:Hips" becomes "mixamorigHips").
  const nodes = gltf.nodes.map((n) => PropertyBinding.sanitizeNodeName(n.name ?? ''));
  const materials = gltf.materials.map((m) => m.name ?? '');
  const clips = (gltf.animations ?? []).map((a) => a.name ?? '');

  it('stays under its byte ceiling', () => {
    expect(statSync(FILE).size).toBeLessThanOrEqual(MAX_BYTES);
  });

  it('needs no extension the loader is not set up for', () => {
    expect(gltf.extensionsRequired ?? []).toEqual([]);
  });

  it('has the clips the idle loop and the walk play', () => {
    for (const name of ['Breathing', 'Neutral', 'LookAround']) expect(clips).toContain(name);
    expect(clips.some((c) => c === 'Stride' || c === 'Walk')).toBe(true);
  });

  it('animates the bones of its skin', () => {
    const joints = new Set(gltf.skins?.[0]?.joints ?? []);
    expect(joints.size).toBeGreaterThan(0);
    for (const clip of gltf.animations ?? []) {
      for (const { target } of clip.channels) expect(joints.has(target.node ?? -1)).toBe(true);
    }
  });

  it('has the bones that turn towards the visitor and centre him', () => {
    expect(nodes).toContain('mixamorigSpine2');
    expect(nodes).toContain('mixamorigHips');
  });

  it('names the materials that get the wear and the dimmed lamps', () => {
    for (const part of ['Suit', 'Shell', 'Harness', 'Rubber']) {
      expect(materials.some((m) => m.includes(part))).toBe(true);
    }
    expect(materials.some((m) => m.includes('lamps'))).toBe(true);
  });
});

// The pack and chest repairs (scripts/start/traveller.mjs). Everything on the pack rides
// mixamorigSpine2 alone, so nothing on it can open a gap or let the body show through when the
// shoulders move. Positions are the bind pose in metres: +y up, +z towards the chest.
const GLB = readFileSync(FILE);
const JSON_LENGTH = GLB.readUInt32LE(12);
const BIN = GLB.subarray(28 + JSON_LENGTH);
const ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

interface Vertex {
  x: number;
  y: number;
  z: number;
  joints: number[];
  weights: number[];
}
interface Part {
  material: string;
  vertices: Vertex[];
  triangles: number[][];
}

const readParts = (gltf: Gltf): Part[] => {
  const read = (index: number | undefined): number[] => {
    const a = index === undefined ? undefined : gltf.accessors[index];
    const view = a && gltf.bufferViews[a.bufferView];
    const Type = a && ARRAYS[a.componentType as keyof typeof ARRAYS];
    const width = a && WIDTH[a.type];
    if (!a || !view || !Type || !width) throw new Error(`Unreadable accessor ${index}`);
    const start = BIN.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const end = start + a.count * width * Type.BYTES_PER_ELEMENT;
    return Array.from(new Type(BIN.buffer.slice(start, end)));
  };
  const group = (values: number[], size: number): number[][] =>
    Array.from({ length: values.length / size }, (_, i) => values.slice(i * size, i * size + size));
  return (gltf.meshes[0]?.primitives ?? []).map(({ attributes, indices, material }) => {
    const positions = group(read(attributes.POSITION), 3);
    const joints = group(read(attributes.JOINTS_0), 4);
    const weights = group(read(attributes.WEIGHTS_0), 4);
    return {
      material: gltf.materials[material]?.name ?? '',
      vertices: positions.map(([x = 0, y = 0, z = 0], i) => ({
        x,
        y,
        z,
        joints: joints[i] ?? [],
        weights: weights[i] ?? [],
      })),
      triangles: group(read(indices), 3),
    };
  });
};

// Node has no image decoder. Drop the patch's textures so GLTFLoader can pose the rig here;
// geometry, skin and clips are untouched.
const loadPosable = () => {
  // A reviver that returns undefined leaves the key out, here every texture slot of a material.
  const json = JSON.parse(GLB.toString('utf8', 20, 20 + JSON_LENGTH), (key, value: unknown) =>
    key.endsWith('Texture') ? undefined : value,
  ) as object;
  // The images themselves, at the top level only: each clip has samplers of its own.
  Object.assign(json, { images: undefined, textures: undefined, samplers: undefined });
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const rest = GLB.subarray(20 + JSON_LENGTH);
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + text.length + rest.length, 8);
  header.writeUInt32LE(text.length, 12);
  header.write('JSON', 16);
  const glb = Buffer.concat([header, text, rest]);
  return new GLTFLoader().parseAsync(
    glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length),
    '',
  );
};

describe('the Start traveller pack and chest', () => {
  const gltf = readGltf();
  const parts = readParts(gltf);
  const spine = (gltf.skins?.[0]?.joints ?? []).findIndex(
    (node) => PropertyBinding.sanitizeNodeName(gltf.nodes[node]?.name ?? '') === 'mixamorigSpine2',
  );
  /** No weight on any bone but Spine2. */
  const rigid = (v: Vertex) => v.weights.every((w, k) => w === 0 || v.joints[k] === spine);
  const select = (
    test: (v: Vertex, material: string) => boolean,
  ): { vertex: Vertex; material: string }[] =>
    parts.flatMap(({ material, vertices }) =>
      vertices.filter((v) => test(v, material)).map((vertex) => ({ vertex, material })),
    );

  it('weights every vertex to a whole', () => {
    expect(spine).toBeGreaterThanOrEqual(0);
    for (const { vertices } of parts) {
      for (const v of vertices) {
        expect(Math.abs(v.weights.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-3);
      }
    }
  });

  it('holds every piece of the pack to Spine2 alone', () => {
    // The pack is everything behind the back above the hips. The suit's own back folds,
    // which sit under it, are cloth and still bend with the spine.
    const pack = select((v, m) => v.z < -0.115 && v.y > 0.94 && !m.includes('Suit'));
    expect(pack.length).toBeGreaterThan(3500);
    expect(new Set(pack.map(({ material }) => material)).size).toBeGreaterThanOrEqual(8);
    const loose = pack.filter(({ vertex }) => !rigid(vertex));
    expect(loose).toEqual([]);
  });

  it('holds the chest box and both hose ferrules to Spine2', () => {
    const box = select(
      (v, m) =>
        /Shell|Displays/.test(m) && Math.abs(v.x) < 0.15 && v.y > 1.2 && v.y < 1.48 && v.z > 0.15,
    );
    expect(box.length).toBeGreaterThan(500);
    expect(box.filter(({ vertex }) => !rigid(vertex))).toEqual([]);
    const ferrules = select(
      (v, m) =>
        m.includes('Hardware') && Math.abs(v.x) < 0.162 && v.y > 1.096 && v.y < 1.15 && v.z > 0.225,
    );
    expect(ferrules.length).toBeGreaterThan(150);
    for (const side of [-1, 1]) {
      expect(ferrules.some(({ vertex }) => Math.sign(vertex.x) === side)).toBe(true);
    }
    expect(ferrules.filter(({ vertex }) => !rigid(vertex))).toEqual([]);
  });

  it('has the socket cap, the chest flange and both hose collars, all rigid', () => {
    const bounds = ({ vertices }: Part) => {
      const box = new Box3();
      for (const { x, y, z } of vertices) box.expandByPoint(new Vector3(x, y, z));
      return box;
    };
    const near = (box: Box3, min: number[], max: number[]) =>
      box.min.toArray().every((value, d) => Math.abs(value - (min[d] ?? NaN)) < 0.005) &&
      box.max.toArray().every((value, d) => Math.abs(value - (max[d] ?? NaN)) < 0.005);
    const find = (material: string, min: number[], max: number[]) =>
      parts.filter((part) => part.material.includes(material) && near(bounds(part), min, max));
    const added = [
      find('Gunmetal', [-0.068, 1.357, -0.323], [0.068, 1.493, -0.291]),
      find('Suit', [-0.155, 1.104, 0.116], [0.155, 1.406, 0.233]),
      find('Rubber', [-0.156, 1.103, 0.176], [-0.052, 1.207, 0.244]),
      find('Rubber', [0.052, 1.103, 0.176], [0.156, 1.207, 0.244]),
    ];
    for (const found of added) {
      expect(found).toHaveLength(1);
      for (const part of found) {
        expect(part.vertices.length).toBeGreaterThan(100);
        expect(part.vertices.every(rigid)).toBe(true);
      }
    }
  });

  it('closes the pack socket: the cap is wider than the opening in the orange rim', () => {
    // The socket sits on the pack's back at (0, 1.425). Without the cap, the body showed
    // through the ring.
    const radius = ({ x, y }: Vertex) => Math.hypot(x, y - 1.425);
    const rim = select((v, m) => m.includes('orange') && v.z < -0.25 && radius(v) < 0.12);
    expect(rim.length).toBeGreaterThan(50);
    const opening = Math.min(...rim.map(({ vertex }) => radius(vertex)));
    const cap = select(
      (v, m) => m.includes('Gunmetal') && v.z < -0.29 && radius(v) < 0.1 && rigid(v),
    );
    expect(cap.length).toBeGreaterThan(100);
    expect(Math.max(...cap.map(({ vertex }) => radius(vertex)))).toBeGreaterThanOrEqual(opening);
  });

  it('does not bring back the four loose studs around the socket', () => {
    const orange = parts.find((part) => part.material.includes('orange'));
    expect(orange).toBeDefined();
    const stud = (v: Vertex | undefined) =>
      !!v && Math.abs(v.x) < 0.12 && v.y > 1.31 && v.y < 1.43 && v.z < -0.264 && v.z > -0.272;
    const triangles = orange?.triangles ?? [];
    // The rest of the orange on the pack (the rim, the switch, the lower fasteners) is still there.
    const onPack = triangles.filter((t) => t.every((i) => (orange?.vertices[i]?.z ?? 0) < -0.2));
    expect(onPack.length).toBeGreaterThan(300);
    expect(triangles.filter((t) => t.some((i) => stud(orange?.vertices[i])))).toEqual([]);
  });

  it('bends the boots on their own foot and joins them to the shin with the suit', () => {
    const bones = (gltf.skins?.[0]?.joints ?? []).map((node) =>
      PropertyBinding.sanitizeNodeName(gltf.nodes[node]?.name ?? ''),
    );
    const own = (x: number, ...names: string[]) =>
      names.map((name) => bones.indexOf(`mixamorig${x < 0 ? 'Right' : 'Left'}${name}`));
    const only = (v: Vertex, allowed: number[]) =>
      v.weights.every((w, k) => w === 0 || allowed.includes(v.joints[k] ?? -1));
    // The front of each boot rolls on the toe crease and nothing else.
    const soles = select((v, m) => !m.includes('Suit') && v.y < 0.15 && v.z > 0.075);
    expect(soles.length).toBeGreaterThan(2000);
    expect(soles.filter(({ vertex: v }) => !only(v, own(v.x, 'Foot', 'ToeBase')))).toEqual([]);
    // Cloth at the ankle, the cuff folds among it, follows its own leg only and bridges the
    // shin and the foot, so the boot cannot part from the leg as the foot rolls.
    const ankles = select((v, m) => m.includes('Suit') && v.y < 0.25);
    expect(ankles.length).toBeGreaterThan(400);
    expect(ankles.filter(({ vertex: v }) => !only(v, own(v.x, 'Leg', 'Foot', 'ToeBase')))).toEqual(
      [],
    );
    for (const side of [-1, 1]) {
      const [leg = -1, foot = -1] = own(side, 'Leg', 'Foot');
      const bridging = ankles.filter(
        ({ vertex: v }) =>
          Math.sign(v.x) === side &&
          v.weights.some((w, k) => w > 0 && v.joints[k] === leg) &&
          v.weights.some((w, k) => w > 0 && v.joints[k] === foot),
      );
      expect(bridging.length).toBeGreaterThan(60);
    }
  });

  it('keeps the body in front of the pack in every clip', async () => {
    const { scene, animations } = await loadPosable();
    const meshes: SkinnedMesh[] = [];
    scene.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh);
    });
    const bones = meshes[0]?.skeleton.bones ?? [];
    const bone: Bone | undefined = bones.find((b) => b.name === 'mixamorigSpine2');
    expect(bone).toBeDefined();
    if (!bone) return;
    const index = bones.indexOf(bone);
    // Spine2's frame without the rig's scale, so distances stay in metres.
    const toSpine = new Matrix4();
    const at = new Vector3();
    const visit = (fn: (stuck: boolean, panel: boolean, at: Vector3) => void) => {
      scene.updateMatrixWorld(true);
      const position = new Vector3();
      const turn = new Quaternion();
      bone.matrixWorld.decompose(position, turn, new Vector3());
      toSpine.compose(position, turn, new Vector3(1, 1, 1)).invert();
      for (const mesh of meshes) {
        const { position: p, skinIndex, skinWeight } = mesh.geometry.attributes;
        if (!p || !skinIndex || !skinWeight) continue;
        const shell = String((mesh.material as { name?: string }).name).includes('Shell');
        for (let i = 0; i < p.count; i++) {
          let stuck = true;
          for (let k = 0; k < 4; k++) {
            if (skinWeight.getComponent(i, k) > 0 && skinIndex.getComponent(i, k) !== index) {
              stuck = false;
            }
          }
          const panel = shell && stuck && p.getZ(i) < -0.2;
          at.fromBufferAttribute(p, i);
          mesh.applyBoneTransform(i, at);
          fn(stuck, panel, at.applyMatrix4(mesh.matrixWorld).applyMatrix4(toSpine));
        }
      }
    };
    // The pack's back panel, as Spine2 carries it: its footprint and its inner face.
    const panel = new Box3();
    let count = 0;
    visit((_, isPanel, p) => {
      if (!isPanel) return;
      panel.expandByPoint(p);
      count++;
    });
    expect(count).toBeGreaterThan(500);
    const front = panel.max.z;
    const inside = (p: Vector3) =>
      p.x > panel.min.x + 0.03 &&
      p.x < panel.max.x - 0.03 &&
      p.y > panel.min.y + 0.03 &&
      p.y < panel.max.y - 0.03;
    const mixer = new AnimationMixer(scene);
    expect(animations.length).toBeGreaterThanOrEqual(4);
    for (const clip of animations) {
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      for (let f = 0; f <= 12; f++) {
        mixer.setTime((clip.duration * f) / 12);
        let behind = 0,
          watched = 0;
        visit((stuck, _, p) => {
          if (stuck || !inside(p)) return;
          watched++;
          if (p.z <= front) behind++;
        });
        expect(watched, `${clip.name} frame ${f}`).toBeGreaterThan(1000);
        expect(behind, `${clip.name} frame ${f}`).toBe(0);
      }
    }
  });
});
