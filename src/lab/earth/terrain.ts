/**
 * The launch site: a desert plain of grey sand and red rock, flattened where the traveller
 * stands and where the ship rests, rising into hazy ridges far away. Procedural for now; the
 * real one would be modelled and lit in Blender and baked into its textures.
 */
import * as THREE from 'three';

const hash = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const noise = (x: number, y: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};

export const fbm = (x: number, y: number, octaves = 5): number => {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < octaves; i++) {
    s += a * noise(x, y);
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return s;
};

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const SHIP_AT = new THREE.Vector3(-15, 0, -38);
/** The launch pad (see launchsite.ts): kept flat. */
const PAD = { x: -300, z: -1050 };

/** Ground height at (x, z). */
export function heightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  let h = (fbm(x * 0.035, z * 0.035) - 0.5) * 3.2 + (fbm(x * 0.2, z * 0.2, 3) - 0.5) * 0.5;
  // Ridges on the horizon.
  const ridge = 1 - Math.abs(fbm(x * 0.0011 + 7, z * 0.0011 - 3, 3) * 2 - 1);
  h += smooth(1700, 3200, dist) * (ridge * ridge * 150 + fbm(x * 0.0016, z * 0.0016, 3) * 60);
  // Low swells on the plain.
  h += smooth(60, 400, dist) * (fbm(x * 0.006 + 2, z * 0.006 + 5, 3) - 0.5) * 18;
  // A flat pad for the ship, a gentle patch under the traveller.
  const pad = Math.hypot(x - PAD.x, z - PAD.z);
  h = h * smooth(160, 320, pad);
  const here = Math.hypot(x - 1.7, z + 1.5);
  h *= 0.25 + 0.75 * smooth(1.5, 7, here);
  return h;
}

export function createTerrain(): THREE.Mesh {
  const size = 7000;
  const seg = 420;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  // Denser near the camera: squeeze the grid towards the origin.
  const pos = geo.attributes['position'] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0x8a7a6c);
  const rock = new THREE.Color(0x7c4430);
  const dark = new THREE.Color(0x3a2a24);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const gx = pos.getX(i) / (size / 2);
    const gz = pos.getZ(i) / (size / 2);
    const x = Math.sign(gx) * Math.pow(Math.abs(gx), 3.2) * (size / 2);
    const z = Math.sign(gz) * Math.pow(Math.abs(gz), 3.2) * (size / 2);
    const h = heightAt(x, z);
    pos.setXYZ(i, x, h, z);
    const r = smooth(0.48, 0.68, fbm(x * 0.09 + 11, z * 0.09 - 4, 4));
    const v = fbm(x * 0.6, z * 0.6, 3);
    c.copy(sand)
      .lerp(rock, r * 0.85)
      .lerp(dark, (1 - v) * 0.35);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** Red rocks scattered on the plain, more of them at the sides of the frame. */
export function createRocks(): THREE.InstancedMesh {
  const base = new THREE.IcosahedronGeometry(1, 2);
  const p = base.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const k = 0.7 + 0.6 * fbm(v.x * 1.7 + 3, v.y * 1.7 + v.z * 1.3, 3);
    v.multiplyScalar(k);
    v.y *= 0.6;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  base.computeVertexNormals();
  const count = 260;
  const mesh = new THREE.InstancedMesh(
    base,
    new THREE.MeshStandardMaterial({ color: 0x7a4632, roughness: 0.9, flatShading: true }),
    count,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  let placed = 0;
  for (let i = 0; placed < count && i < 5000; i++) {
    const x = (hash(i, 1) - 0.5) * 120;
    const z = 6 - hash(i, 2) * 90;
    if (Math.hypot(x - 1.7, z + 1.5) < 3 || Math.hypot(x - SHIP_AT.x, z - SHIP_AT.z) < 12) continue;
    if (Math.abs(x) < 4 && z > -6 && hash(i, 5) < 0.8) continue;
    const size = 0.08 + Math.pow(hash(i, 3), 3) * 1.4;
    q.setFromEuler(new THREE.Euler(hash(i, 6) * 0.4, hash(i, 4) * 6.28, hash(i, 7) * 0.4));
    s.set(size * (0.8 + hash(i, 8) * 0.6), size, size * (0.8 + hash(i, 9) * 0.6));
    m.compose(new THREE.Vector3(x, heightAt(x, z) + size * 0.15, z), q, s);
    mesh.setMatrixAt(placed++, m);
  }
  mesh.count = placed;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
