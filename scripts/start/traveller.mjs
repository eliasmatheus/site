import * as T from 'three';
import { validateBytes } from 'gltf-validator';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// Run node scripts/start/traveller.mjs to rebuild, or pass --validate to check the shipped file.
// The base is the original rig from 76f08c3. Its accessor and joint indices are fixed.
// Edit the binary views directly to preserve the other clips, materials and extensions.
const target = new URL('../../public/models/start/traveller.glb', import.meta.url);
async function validate(bytes) {
  const { issues } = await validateBytes(bytes);
  for (const issue of issues.messages)
    if (issue.severity <= 1) console.warn(issue.pointer, issue.message);
  console.log(
    'Traveller GLB',
    bytes.length,
    'bytes,',
    issues.numErrors,
    'errors,',
    issues.numWarnings,
    issues.numWarnings === 1 ? 'warning' : 'warnings',
  );
  if (issues.numErrors) throw new Error('Invalid traveller GLB');
}
if (process.argv.includes('--validate')) {
  await validate(fs.readFileSync(target));
  process.exit(0);
}
const b = fs.readFileSync(new URL('./traveller-base.glb', import.meta.url)),
  gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))),
  bin = b.subarray(28 + b.readUInt32LE(12)),
  accessor = (i) => {
    const a = gltf.accessors[i],
      v = gltf.bufferViews[a.bufferView];
    return new { 5126: Float32Array, 5121: Uint8Array, 5123: Uint16Array }[a.componentType](
      bin.buffer,
      bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0),
      a.count * { VEC3: 3, VEC4: 4, MAT4: 16, SCALAR: 1 }[a.type],
    );
  };
const model = await new GLTFLoader().parseAsync(
  b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
  '',
);
const scene = model.scene,
  mixer = new T.AnimationMixer(scene);
let bones = [];
scene.updateMatrixWorld();
scene.traverse((o) => {
  if (o.isSkinnedMesh) bones = o.skeleton.bones;
});
const Vector3 = T.Vector3,
  Quaternion = T.Quaternion,
  clamp = (x) => Math.min(1, Math.max(0, x)),
  views = gltf.bufferViews.map((v) => bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)),
  raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
function addAccessor(a, type, componentType = 5126) {
  const bufferView = views.push(raw(a)) - 1;
  gltf.bufferViews.push({ buffer: 0, target: type === 'SCALAR' ? 34963 : 34962 });
  const ac = {
    bufferView,
    componentType,
    type,
    count: a.length / { SCALAR: 1, VEC3: 3, VEC2: 2, VEC4: 4 }[type],
  };
  if (type === 'VEC3') {
    for (const [op, key] of [
      [Math.min, 'min'],
      [Math.max, 'max'],
    ])
      ac[key] = [0, 1, 2].map((d) => op(...a.filter((_, i) => i % 3 === d)));
  }
  return gltf.accessors.push(ac) - 1;
}
function addPrimitive(geo, skinJoints, skinWeights, material, uv) {
  geo.computeVertexNormals();
  const attributes = {
    POSITION: addAccessor(geo.attributes.position.array, 'VEC3'),
    NORMAL: addAccessor(geo.attributes.normal.array, 'VEC3'),
    JOINTS_0: addAccessor(new Uint8Array(skinJoints), 'VEC4', 5121),
    WEIGHTS_0: addAccessor(new Float32Array(skinWeights), 'VEC4'),
  };
  if (uv) attributes.TEXCOORD_0 = addAccessor(new Float32Array(uv), 'VEC2');
  gltf.meshes[0].primitives.push({
    attributes,
    indices: addAccessor(geo.index.array, 'SCALAR', 5123),
    material,
  });
}
// The pack shell is rigid on Spine2. Its orange socket rim was weighted across
// both shoulders. The chest hardware also inherited a left shoulder influence.
// Identify that shared binding on the base rig before adding new primitives.
const spine = bones.findIndex((bone) => bone.name === 'mixamorigSpine2');
if (spine !== 13) throw new Error('Unexpected base skeleton');
for (const { attributes, material } of gltf.meshes[0].primitives) {
  const p = accessor(attributes.POSITION),
    joints = accessor(attributes.JOINTS_0),
    weights = accessor(attributes.WEIGHTS_0);
  for (let i = 0; i < p.length / 3; i++) {
    const x = Math.abs(p[i * 3]),
      y = p[i * 3 + 1],
      z = p[i * 3 + 2],
      offset = i * 4;
    // The sole and upper must flex on the same crease as the toes roll.
    if (y < 0.15 && z > 0.075) {
      const foot = p[i * 3] < 0 ? 8 : 3;
      const flex = clamp((z - 0.095) / 0.19);
      joints.set([flex === 1 ? 0 : foot, flex === 0 ? 0 : foot + 1, 0, 0], offset);
      weights.set([1 - flex, flex, 0, 0], offset);
      continue;
    }
    const pack = z < -0.115 && y > 0.94;
    const controls =
      joints[offset] === 12 &&
      joints[offset + 3] === 14 &&
      Math.round(weights[offset] * 100) === 35;
    // The two metal hose ferrules have different source weights. Both
    // seat in the rigid collars, while the hoses below them still bend.
    const ferrule = material === 5 && x < 0.162 && y > 1.096 && y < 1.15 && z > 0.225;
    // Ease into the chest mount across the hose ends and the surrounding cloth.
    const mount =
      (material === 4 || material === 0) && z > 0.12
        ? clamp((0.194 - x) / 0.06) *
          clamp((y - 1.03) / 0.09) *
          clamp((1.49 - y) / 0.08) *
          clamp((z - 0.12) / 0.055)
        : 0;
    const t = pack || controls || ferrule ? 1 : mount;
    if (!t) continue;
    if (t === 1) {
      joints.set([spine, 0, 0, 0], offset);
      weights.set([1, 0, 0, 0], offset);
    } else {
      let slot = offset;
      for (let k = offset; k < offset + 4; k++) {
        if (joints[k] === spine) {
          slot = k;
          break;
        }
        if (weights[k] < weights[slot]) slot = k;
      }
      for (let k = offset; k < offset + 4; k++) weights[k] *= 1 - t;
      joints[slot] = spine;
      weights[slot] += t;
    }
  }
}
// Remove the four isolated orange studs around the socket. They sit on
// the continuous pack panel, separate from the switch and lower fasteners.
const orange = gltf.meshes[0].primitives[6];
const orangePositions = accessor(orange.attributes.POSITION);
const stud = (i) => {
  const [x, y, z] = orangePositions.subarray(3 * i, 3 * i + 3);
  return Math.abs(x) < 0.12 && y > 1.31 && y < 1.43 && z < -0.264 && z > -0.272;
};
const original = accessor(orange.indices);
const removed = new Set();
for (let i = 0; i < original.length; i += 3) {
  const triangle = original.subarray(i, i + 3);
  if (!triangle.some(stud)) continue;
  if (!triangle.every(stud)) throw new Error('Partial stud triangle');
  for (const vertex of triangle) removed.add(vertex);
}
if (removed.size !== 100) throw new Error('Unexpected pack fasteners');
const kept = original.filter((i) => !removed.has(i));
const indexAccessor = gltf.accessors[orange.indices];
views[indexAccessor.bufferView] = raw(kept);
indexAccessor.count = kept.length;

const positions = [],
  skinJoints = [],
  skinWeights = [],
  triangles = [];
// Each row is a ring in bind space, in millimetres. The last four values select
// two bones, the second bone's influence and the slope of the ring across x.
function addBellows(rows, segments = 12) {
  const base = positions.length / 3;
  for (const [i, [x, y, z, rx, rz, b1, b2, w, tilt = 0]] of rows.entries())
    for (let k = 0; k < segments; k++) {
      const t = (2 * Math.PI * k) / segments,
        u = rx * Math.cos(t),
        v = rz * Math.sin(t);
      positions.push((x + u) / 1000, (y + tilt * u) / 1000, (z + v) / 1000);
      skinJoints.push(w === 1 ? 0 : b1, w === 0 ? 0 : b2, 0, 0);
      skinWeights.push(1 - w, w, 0, 0);
      if (i) {
        const a = base + i * segments + k,
          c = base + i * segments + ((k + 1) % segments);
        triangles.push(a - segments, a, c, c, c - segments, a - segments);
      }
    }
}
for (const d of [-1, 1]) {
  const arm = d < 0 ? 22 : 15,
    leg = d < 0 ? 6 : 1;
  // Shoulder
  addBellows(
    [
      [1190, 310, 58, 0],
      [1240, 302, 87, 0.1],
      [1260, 293, 94, 0.2],
      [1275, 283, 87, 0.31],
      [1290, 273, 99, 0.42],
      [1310, 261, 96, 0.55],
      [1328, 250, 105, 0.69],
      [1365, 226, 96, 0.9],
      [1410, 198, 62, 1],
    ].map(([y, x, r, w]) => [d * x, y, 76, r * 0.91, r, arm, arm - 1, w, d * 0.36]),
  );
  // Elbow
  addBellows(
    [
      [1030, 469, 49],
      [1090, 432, 68],
      [1110, 422, 75],
      [1126, 414, 69],
      [1141, 406, 77],
      [1160, 398, 70],
      [1210, 372, 58],
    ].map(([y, x, r]) => [
      d * x,
      y,
      127 - (y - 1125) * 0.22,
      r,
      r,
      arm + 1,
      arm,
      clamp((y - 1060) / 135),
      d * 0.44,
    ]),
  );
  // Hip
  addBellows(
    [
      [640, 139, 70],
      [715, 136, 100],
      [740, 123, 114],
      [757, 120, 109],
      [779, 116, 118],
      [800, 109, 113],
      [842, 99, 119],
      [909, 86, 92],
    ].map(([y, x, r]) => [d * x, y, 87, r * 0.84, r * 0.91, leg, 0, clamp((y - 690) / 160)]),
  );
  // Knee
  addBellows(
    [
      [382, 76],
      [448, 86],
      [472, 91],
      [492, 83],
      [513, 93],
      [539, 85],
      [584, 82],
    ].map(([y, r]) => [d * 172, y, 97, r, r * 1.08, leg + 1, leg, clamp((y - 420) / 135)]),
  );
}
// Waist
addBellows(
  [
    [838, 160, 96],
    [911, 173, 113],
    [941, 190, 140],
    [961, 181, 135],
    [981, 192, 145],
    [1005, 187, 140],
    [1040, 202, 147],
    [1130, 204, 130],
  ].map(([y, x, r]) => [0, y, 52, x, r, 0, 11, clamp((y - 830) / 175)]),
  18,
);
// Backpack lining
addBellows(
  [
    [957, 135, 42],
    [990, 186, 70],
    [1030, 193, 77],
    [1060, 189, 72],
    [1095, 195, 80],
    [1200, 202, 87],
    [1330, 206, 90],
    [1420, 173, 77],
    [1460, 140, 54],
  ].map(([y, x, r]) => [0, y, -79, x, r, 12, 13, clamp((y - 975) / 300)]),
  16,
);
// The boot cuff can separate from the shin when the foot rolls forward.
for (const side of [-1, 1]) {
  const shin = side < 0 ? 7 : 2;
  addBellows(
    [
      [115, 53],
      [147, 63],
      [172, 66],
      [192, 64],
      [209, 68],
      [242, 58],
    ].map(([y, r]) => [
      side * (214 - (y - 145) * 0.12),
      y,
      54,
      r,
      r * 1.17,
      shin + 1,
      shin,
      clamp((y - 125) / 105),
    ]),
  );
}
function geometry(positions, triangles) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(triangles);
  return geo;
}
addPrimitive(geometry(positions, triangles), skinJoints, skinWeights, 4);
// Closed profiles in the XY plane, ordered from back to front in metres.
// A circular cap seats inside the pack rim. A rounded rectangular fabric
// flange overlaps the control box and the suit down to the hose sockets.
function mountProfile(rows, material, exponent = 1, segments = 32, cx = 0) {
  const vertices = [],
    faces = [],
    joints = [],
    weights = [];
  const curve = (v) => Math.sign(v) * Math.abs(v) ** exponent;
  for (const [ring, [cy, z, rx, ry]] of rows.entries()) {
    for (let k = 0; k < segments; k++) {
      const angle = (k * 2 * Math.PI) / segments;
      vertices.push(cx + rx * curve(Math.cos(angle)), cy + ry * curve(Math.sin(angle)), z);
      joints.push(spine, 0, 0, 0);
      weights.push(1, 0, 0, 0);
      const a = ring * segments + k,
        b = ring * segments + ((k + 1) % segments);
      if (ring) faces.push(a - segments, b - segments, a, a, b - segments, b);
    }
  }
  const last = (rows.length - 1) * segments;
  for (let k = 1; k < segments - 1; k++) faces.push(0, k + 1, k, last, last + k, last + k + 1);
  addPrimitive(geometry(vertices, faces), joints, weights, material);
}
mountProfile(
  [
    [-0.323, 0.041],
    [-0.322, 0.046],
    [-0.318, 0.049],
    [-0.318, 0.058],
    [-0.321, 0.061],
    [-0.321, 0.064],
    [-0.317, 0.068],
    [-0.291, 0.068],
  ].map(([z, r]) => [1.425, z, r, r]),
  3,
);
mountProfile(
  [
    [1.255, 0.116, 0.133, 0.148],
    [1.255, 0.175, 0.155, 0.151],
    [1.255, 0.197, 0.151, 0.149],
    [1.255, 0.202, 0.146, 0.143],
    [1.255, 0.208, 0.148, 0.145],
    [1.255, 0.219, 0.139, 0.139],
    [1.255, 0.227, 0.121, 0.129],
    [1.255, 0.233, 0.098, 0.119],
  ],
  4,
  0.38,
  24,
);
// Seat each elbow fitting in a rubber collar proud of the cloth.
for (const side of [-1, 1])
  mountProfile(
    [
      [0.176, 0.048],
      [0.214, 0.052],
      [0.228, 0.05],
      [0.242, 0.045],
      [0.244, 0.038],
      [0.241, 0.033],
    ].map(([z, r]) => [1.155, z, r, r]),
    0,
    1,
    20,
    side * 0.104,
  );

// The rig stops at the wrist. Curl the rubber vertices and their normals in bind space.
for (let i = 0, p = accessor(0), n = accessor(1); i < p.length; i += 3) {
  const d = Math.sign(p[i]),
    x = p[i] * d,
    y = p[i + 1],
    z = p[i + 2];
  if (x < 0.44 || y > 0.949 || y < 0.79) continue;
  const thumb = clamp((0.552 - x) / 0.042) * clamp((z - 0.23) / 0.028),
    k = clamp((0.916 - y) / 0.106),
    ang = k * (0.63 + clamp((0.25 - z) / 0.1) * 0.3),
    a = ang * 0.52 * (1 - thumb);
  const h = Math.max(0, 0.916 - y),
    dx = x - 0.58;
  p[i] = d * (x - h * Math.sin(a) + dx * (Math.cos(a) - 1) + 0.015 * thumb * k);
  p[i + 1] += h * (1 - Math.cos(a)) - dx * Math.sin(a);
  p[i + 2] -= 0.021 * thumb * k;
  const X = n[i] * d,
    Y = n[i + 1];
  n[i] = d * (X * Math.cos(ang) + Y * Math.sin(ang));
  n[i + 1] = Y * Math.cos(ang) - X * Math.sin(ang);
}
// Apply the swing in world space, then convert back into each parent bone's frame.
for (const [clipIndex, clip] of model.animations.entries()) {
  const a = gltf.animations[clipIndex],
    action = mixer.clipAction(clip).play();
  for (const d of [-1, 1])
    for (const [index, id] of (d < 0 ? [22, 23, 24] : [15, 16, 17]).entries()) {
      const o = bones[id],
        channel = a.channels.find(
          (c) => c.target.node === gltf.skins[0].joints[id] && c.target.path === 'rotation',
        ),
        sampler = a.samplers[channel.sampler],
        out = accessor(sampler.output),
        times = accessor(sampler.input);
      for (const [i, t] of times.entries()) {
        mixer.setTime(t);
        scene.updateMatrixWorld();
        const phase = (t / clip.duration) * 2 * Math.PI,
          swing = clip.name === 'Stride' ? -d * Math.sin(phase - 0.55) : 0,
          lag = clip.name === 'Stride' ? -d * Math.sin(phase - 1.25) : 0;
        const q = o.parent.getWorldQuaternion(new Quaternion()),
          delta = new Quaternion().setFromEuler(
            new T.Euler(
              [-0.035 * swing, -0.1 - 0.09 * swing, 0.09 + 0.14 * lag][index],
              0,
              d * [-(clip.name === 'Stride' ? 0.092 : 0.085), 0.038, -0.095][index],
            ),
          );
        const rot = new Quaternion()
          .fromArray(out, i * 4)
          .premultiply(q.clone().invert().multiply(delta).multiply(q))
          .normalize();
        rot.toArray(out, i * 4);
      }
    }
  action.stop();
}
// Keep the embroidered texture as pixels so font rendering cannot change the output.
const png = fs.readFileSync(new URL('./brazil.png', import.meta.url));
gltf.images = [{ mimeType: 'image/png', bufferView: views.push(png) - 1 }];
gltf.bufferViews.push({ buffer: 0 });
gltf.textures = [{ source: 0 }];
const mat = structuredClone(gltf.materials[10]);
mat.name = 'Embroidered_patch';
mat.pbrMetallicRoughness.baseColorTexture = { index: 0 };
mat.emissiveTexture = { index: 0 };
mat.emissiveFactor = [0.38, 0.38, 0.38];
// Project the flag onto both the badge and the fabric on the right arm.
// Interpolate the skin weights of every triangle hit, keeping the four strongest.
const badge = new T.Mesh(
  geometry(accessor(50), Array.from(accessor(54))),
  new T.MeshBasicMaterial({ side: T.DoubleSide }),
);
const fabric = geometry(accessor(20), Array.from(accessor(24))),
  suit = new T.Mesh(fabric, new T.MeshBasicMaterial({ side: T.DoubleSide }));
const points = [],
  indices = [],
  weights = [],
  joint = [],
  coords = [];
for (let y = 0; y <= 8; y++)
  for (let x = 0; x <= 12; x++) {
    const a = (x / 12 - 0.5) * 0.118 + 0.038,
      h = (y / 8 - 0.5) * 0.083 - 0.006;
    const dir = new Vector3(-0.866, 0.5, 0)
      .multiplyScalar(Math.cos(a / 0.105))
      .add(new Vector3(0, 0, Math.sin(a / 0.105)))
      .normalize();
    const start = new Vector3(-0.25 + 0.5 * h, 1.344 + 0.866 * h, 0.072).addScaledVector(dir, 0.21);
    const hit = new T.Raycaster(start, dir.clone().negate()).intersectObjects([badge, suit])[0];
    if (!hit) throw new Error(`Patch misses addBellows at ${x}, ${y}`);
    const { point, face, barycoord } = hit,
      map = {};
    for (const [index, v] of [face.a, face.b, face.c].entries())
      for (let k = 0; k < 4; k++) {
        const k0 = hit.object === badge ? 52 : 22,
          id = accessor(k0)[v * 4 + k];
        map[id] = (map[id] || 0) + barycoord.getComponent(index) * accessor(k0 + 1)[v * 4 + k];
      }
    const entries = Object.entries(map)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      sum = entries.reduce((scene, v) => scene + v[1], 0);
    for (let k = 0; k < 4; k++) {
      joint.push(+(entries[k]?.[0] || 0));
      weights.push((entries[k]?.[1] || 0) / sum);
    }
    points.push(...point.addScaledVector(dir, 0.006).toArray());
    coords.push(x / 12, 0.5 + (0.5 - y / 8) * 0.72);
    const t = y * 13 + x;
    if (x && y) indices.push(t - 14, t - 13, t, t, t - 1, t - 14);
  }
const patchMaterial = gltf.materials.push(mat) - 1;
addPrimitive(geometry(points, indices), joint, weights, patchMaterial, coords);
for (const [op, key] of [
  [Math.min, 'min'],
  [Math.max, 'max'],
])
  gltf.accessors[0][key] = [0, 1, 2].map((d) => op(...accessor(0).filter((_, i) => i % 3 === d)));
// Align the JSON and binary chunks to four bytes, per glTF 2.0.
let size = 0;
const parts = [];
for (const [i, v] of views.entries()) {
  Object.assign(gltf.bufferViews[i], { byteLength: v.length, byteOffset: size });
  const pad = Buffer.alloc(-v.length & 3);
  parts.push(v, pad);
  size += v.length + pad.length;
}
gltf.buffers[0].byteLength = size;
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
const output = Buffer.concat([
  raw(new Uint32Array([0x46546c67, 2, 28 + size + json.length, json.length, 0x4e4f534a])),
  json,
  raw(new Uint32Array([size, 0x004e4942])),
  ...parts,
]);
await validate(output);
fs.writeFileSync(target, output);
