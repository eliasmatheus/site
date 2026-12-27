/**
 * His boots on the ground: while he stands, the body is set down so the soles rest on what is
 * under them, and each boot leaves a soft contact shadow there. Ground is whatever a stage marks
 * with `userData.ground = true` (the portrait's stone), so a new stone, a new pose or a new route
 * height keeps the contact without retuning anything.
 *
 * The soles are read from the suit itself: the vertices at the bottom of each boot, skinned as the
 * renderer skins them, so they follow the breathing and the turn on the stone.
 */
import * as THREE from 'three';

/** Farther than this above the ground (m), he is not standing on it: nothing is done. */
const REACH = 0.45;
/** Up to this gap (m), the body is set down all the way; it lets go smoothly by REACH. */
const HOLD = 0.25;
/** Cells per side of the grid that sorts a ground's triangles by where they lie. */
const CELLS = 32;

interface Boot {
  /** The vertices of its sole (indices into the suit's skinned mesh). */
  sole: number[];
  heel: number;
  toe: number;
  shadow: THREE.Mesh;
}

/** The ground under a sole (world). */
interface Under {
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

/**
 * A ground mesh's triangles (in its own space), sorted into a grid over its x and z, so a ray
 * straight down tests the few triangles under it and not all of them: the stone has thousands, and
 * this runs every frame while the camera flies.
 */
interface Grid {
  tri: Float32Array;
  minX: number;
  minZ: number;
  cell: number;
  cells: number[][];
}

function gridOf(geometry: THREE.BufferGeometry): Grid {
  const pos = geometry.getAttribute('position');
  const index = geometry.index;
  const count = (index ? index.count : pos.count) / 3;
  const tri = new Float32Array(count * 9);
  for (let f = 0; f < count; f++) {
    for (let k = 0; k < 3; k++) {
      const i = index ? index.getX(f * 3 + k) : f * 3 + k;
      tri.set([pos.getX(i), pos.getY(i), pos.getZ(i)], f * 9 + k * 3);
    }
  }
  geometry.computeBoundingBox();
  const box = geometry.boundingBox as THREE.Box3;
  const cell = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 1e-6) / CELLS;
  const grid: Grid = { tri, minX: box.min.x, minZ: box.min.z, cell, cells: [] };
  for (let i = 0; i < CELLS * CELLS; i++) grid.cells.push([]);
  for (let f = 0; f < count; f++) {
    const o = f * 9;
    const xs = [tri[o] as number, tri[o + 3] as number, tri[o + 6] as number];
    const zs = [tri[o + 2] as number, tri[o + 5] as number, tri[o + 8] as number];
    const [x0, x1] = cellSpan(grid, Math.min(...xs), Math.max(...xs), grid.minX);
    const [z0, z1] = cellSpan(grid, Math.min(...zs), Math.max(...zs), grid.minZ);
    for (let cz = z0; cz <= z1; cz++)
      for (let cx = x0; cx <= x1; cx++) grid.cells[cz * CELLS + cx]?.push(o);
  }
  return grid;
}

/** The cells from `a` to `b` along one axis, clamped to the grid. */
function cellSpan(grid: Grid, a: number, b: number, min: number): [number, number] {
  const at = (u: number): number =>
    Math.min(CELLS - 1, Math.max(0, Math.floor((u - min) / grid.cell)));
  return [at(a), at(b)];
}

export interface Contact {
  group: THREE.Group;
  /** `standing`: 0 to 1, how much he stands (not flying, not hanging). Call after the pose. */
  update(standing: number): void;
}

export function createContact(root: THREE.Object3D, scene: THREE.Scene): Contact {
  const group = new THREE.Group();
  group.name = 'contact';
  const uOpacity = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { uOpacity },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float a = pow(1.0 - smoothstep(0.0, 1.0, length(vUv)), 1.6);
        gl_FragColor = vec4(0.0, 0.0, 0.0, a * uOpacity);
      }`,
  });
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.rotateX(-Math.PI / 2);

  let mesh: THREE.SkinnedMesh | null = null;
  let boots: Boot[] | null = null;
  const grounds: THREE.Mesh[] = [];
  const grids = new WeakMap<THREE.BufferGeometry, Grid>();
  const ray = new THREE.Ray();
  const inv = new THREE.Matrix4();
  const end = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const tri = new THREE.Triangle();
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const low = [new THREE.Vector3(), new THREE.Vector3()];
  const heel = new THREE.Vector3();
  const toe = new THREE.Vector3();
  const under: Under[] = [0, 1].map(() => ({
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(),
  }));
  const found = [false, false];
  const along = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const x = new THREE.Vector3();
  const z = new THREE.Vector3();
  const m = new THREE.Matrix4();

  /** The soles, from the suit's bind pose (feet at its bottom): once, when the model is in. */
  function findBoots(): Boot[] | null {
    let lowest = Infinity;
    root.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
        if (v.y < lowest) {
          lowest = v.y;
          mesh = o;
        }
      }
    });
    const sk = mesh as THREE.SkinnedMesh | null;
    if (!sk) return null;
    const pos = sk.geometry.getAttribute('position');
    const out: Boot[] = [];
    for (const left of [true, false]) {
      // Within 2.5 cm of the bottom, on this side of the body (+x his left).
      const sole: number[] = [];
      let heelI = -1;
      let toeI = -1;
      let zMin = Infinity;
      let zMax = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(sk.bindMatrix);
        if (v.y > lowest + 0.025 || v.x > 0 !== left) continue;
        sole.push(i);
        if (v.z < zMin) [zMin, heelI] = [v.z, i];
        if (v.z > zMax) [zMax, toeI] = [v.z, i];
      }
      if (!sole.length) return null;
      const shadow = new THREE.Mesh(plane, material);
      shadow.renderOrder = 1;
      shadow.frustumCulled = false;
      group.add(shadow);
      out.push({ sole, heel: heelI, toe: toeI, shadow });
    }
    return out;
  }

  /** Vertex `i` of the suit where the renderer draws it (world). */
  function skinned(i: number, out: THREE.Vector3): THREE.Vector3 {
    const sk = mesh as THREE.SkinnedMesh;
    out.fromBufferAttribute(sk.geometry.getAttribute('position'), i);
    sk.applyBoneTransform(i, out);
    return out.applyMatrix4(sk.matrixWorld);
  }

  /** The nearest ground straight under `l`, within REACH of it (as a raycast, on the grid). */
  function groundUnder(l: THREE.Vector3, out: Under): boolean {
    const from = v.copy(l).addScaledVector(up, 0.6);
    const far = 0.6 + REACH;
    let best = far;
    for (const g of grounds) {
      if (!g.visible) continue;
      let grid = grids.get(g.geometry);
      if (!grid) grids.set(g.geometry, (grid = gridOf(g.geometry)));
      inv.copy(g.matrixWorld).invert();
      ray.set(from, down).applyMatrix4(inv);
      end.copy(from).addScaledVector(down, far).applyMatrix4(inv);
      const [x0, x1] = cellSpan(
        grid,
        Math.min(ray.origin.x, end.x),
        Math.max(ray.origin.x, end.x),
        grid.minX,
      );
      const [z0, z1] = cellSpan(
        grid,
        Math.min(ray.origin.z, end.z),
        Math.max(ray.origin.z, end.z),
        grid.minZ,
      );
      for (let cz = z0; cz <= z1; cz++) {
        for (let cx = x0; cx <= x1; cx++) {
          for (const o of grid.cells[cz * CELLS + cx] ?? []) {
            a.fromArray(grid.tri, o);
            b.fromArray(grid.tri, o + 3);
            c.fromArray(grid.tri, o + 6);
            if (!ray.intersectTriangle(a, b, c, false, end)) continue;
            end.applyMatrix4(g.matrixWorld);
            const d = end.distanceTo(from);
            if (d > best) continue;
            best = d;
            out.point.copy(end);
            tri.set(a, b, c).getNormal(out.normal).transformDirection(g.matrixWorld);
            if (out.normal.y < 0) out.normal.negate();
          }
        }
      }
    }
    return best < far;
  }

  function hide(): void {
    group.visible = false;
  }

  return {
    group,
    update(standing) {
      if (standing < 0.01) return hide();
      if (!grounds.length) {
        scene.traverse((o) => {
          if (o.userData['ground'] && o instanceof THREE.Mesh) grounds.push(o);
        });
      }
      boots ??= findBoots();
      if (!boots || !mesh || !grounds.length) return hide();

      // The lowest point of each sole as posed now, and the ground straight under it.
      root.updateMatrixWorld(true);
      let gap = Infinity;
      boots.forEach((b, i) => {
        const l = low[i] as THREE.Vector3;
        l.set(0, Infinity, 0);
        for (const j of b.sole) if (skinned(j, v).y < l.y) l.copy(v);
        const u = under[i] as Under;
        found[i] = groundUnder(l, u);
        if (found[i]) gap = Math.min(gap, l.y - u.point.y);
      });
      if (!Number.isFinite(gap)) return hide();

      // Set him down (or up, out of the stone) by the gap of the lower sole.
      const reach = 1 - THREE.MathUtils.smoothstep(gap, HOLD, REACH);
      root.position.y -= gap * reach * standing;
      root.updateMatrixWorld(true);

      // A soft dark print under each boot, heel to toe, on the ground's own slope.
      group.visible = true;
      uOpacity.value = 0.85 * standing * reach;
      boots.forEach((b, i) => {
        const u = under[i] as Under;
        if (!found[i]) {
          b.shadow.visible = false;
          return;
        }
        b.shadow.visible = true;
        skinned(b.heel, heel);
        skinned(b.toe, toe);
        normal.copy(u.normal);
        along.subVectors(toe, heel).setY(0);
        const len = along.length();
        if (len > 1e-4) along.divideScalar(len);
        else along.set(0, 0, 1);
        x.crossVectors(normal, along).normalize();
        z.crossVectors(x, normal).normalize();
        m.makeBasis(x, normal, z);
        b.shadow.quaternion.setFromRotationMatrix(m);
        b.shadow.position
          .addVectors(heel, toe)
          .multiplyScalar(0.5)
          .setY(u.point.y)
          .addScaledVector(normal, 0.004);
        b.shadow.scale.set(0.3, 1, Math.max(0.34, len + 0.2));
      });
    },
  };
}
