/**
 * Volcanic basalt canyon, opening portrait sea-stacks, portal-base rocks, and floating parallax
 * basalt shards for the Eclipse Basin opening and In circles. Built from two low-poly instanced
 * meshes sharing one dark wet MeshStandardMaterial so Astra's circle light and sky bounce catch
 * crisp faceted edges at 2 draw calls total and zero shadow passes.
 *
 * Owner: Neon (the opening landscape and flight parallax).
 */
import * as THREE from 'three';
import { attachInsideOutside } from './inside-outside';
import type { Frame } from '../core/stage';

export interface PortalAnchor {
  readonly pos: readonly [number, number];
  readonly face: readonly [number, number];
}

interface FloatingShard {
  base: THREE.Vector3;
  rot: THREE.Euler;
  scale: THREE.Vector3;
  phase: number;
  spin: number;
  isCanyon: boolean;
}

/** Deterministic PRNG so the basalt formations never shift across reloads. */
function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fractured hexagonal volcanic basalt column with tapered top crown (base at y = 0). */
function createColumnGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.68, 1.0, 1.0, 6, 3, false);
  geo.translate(0, 0.5, 0);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ang = Math.atan2(z, x);
    // Crisp basalt fracture planes along the vertical ribs and angled top crown.
    const rib = 1 + 0.14 * Math.sin(ang * 3 + y * 2.4) + 0.08 * Math.cos(ang * 5 - y * 3.1);
    const crown = y > 0.85 ? 0.14 * Math.sin(ang * 2 + 0.7) : 0;
    p.setXYZ(i, x * rib, y + crown, z * rib);
  }
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  geo.dispose();
  return flat;
}

/** Angular fractured volcanic pebble for foreground parallax near the lens. */
function createShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 0.82 + 0.34 * Math.abs(Math.sin(x * 7.3 + y * 5.1 + z * 9.7));
    p.setXYZ(i, x * k, y * k * 0.78, z * k * 1.12);
  }
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  geo.dispose();
  return flat;
}

export interface BasaltLandscape {
  group: THREE.Group;
  update(f: Frame, canyonVis: number, basinVis: number): void;
}

export function createBasaltLandscape(opts: {
  mobile: boolean;
  reduced: boolean;
  portals: readonly PortalAnchor[];
}): BasaltLandscape {
  const { mobile, reduced, portals } = opts;
  const rand = mulberry(20261219);
  const group = new THREE.Group();

  // Dark wet volcanic basalt: catches molten-orange rim light from Astra's circle light and cold
  // steel-blue moonlit sky highlights without adding shadow casters.
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x19232f,
    roughness: 0.34,
    metalness: 0.16,
    flatShading: true,
  });
  attachInsideOutside(basaltMat);

  const colGeo = createColumnGeometry();
  const shardGeo = createShardGeometry();

  // 1. Canyon & opening sea-stack columns (visible from portrait through the gate into bay).
  const canyonMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const pushCol = (
    list: THREE.Matrix4[],
    x: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry: number,
    tiltX = 0,
    tiltZ = 0,
  ) => {
    dummy.position.set(x, -0.45, z);
    dummy.rotation.set(tiltX, ry, tiltZ);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    list.push(dummy.matrix.clone());
  };

  // Opening canyon centerline runs from [0, 0] through lift [-9, -14.3] toward bay [-14, -36].
  // Place staggered wet volcanic cliffs along both sides (lateral clearance 6.4..13 m so neither
  // portrait copy, the r=4 submerged circle, body nor camera are ever obstructed).
  const axis = new THREE.Vector2(-9.0, -14.3).normalize();
  const right = new THREE.Vector2(-axis.y, axis.x); // perpendicular right in XZ

  // Foreground portrait framing sea-stacks on the far left and right flank of the circle.
  pushCol(canyonMatrices, -14.6, -9.2, 2.3, 4.6, 2.2, 0.4, 0.04, -0.08);
  pushCol(canyonMatrices, -13.1, -11.4, 1.8, 3.1, 1.9, 1.2, -0.03, -0.05);
  pushCol(canyonMatrices, -15.8, -14.5, 2.8, 6.4, 2.6, 2.1, 0.05, -0.06);
  pushCol(canyonMatrices, -14.2, -17.2, 2.2, 4.9, 2.1, 0.9, 0.03, -0.04);
  pushCol(canyonMatrices, -4.4, -17.8, 1.5, 2.5, 1.5, 1.7, -0.04, 0.06);
  pushCol(canyonMatrices, -3.2, -15.4, 1.2, 1.8, 1.3, 0.6, 0.02, 0.05);

  // Staggered columnar basalt walls framing the approach and crossing corridor (s = 5..34 m).
  const wallSteps = mobile ? 11 : 16;
  for (let i = 0; i < wallSteps; i++) {
    const along = 5.5 + (i / (wallSteps - 1)) * 29.5;
    const cx = axis.x * along;
    const cz = axis.y * along;
    for (const side of [-1, 1]) {
      // Keep the astronaut's right-foreground side near the portrait stone (along < 12, side > 0)
      // low and wide so the portrait framing stays clean and open.
      if (side > 0 && along < 11.5) continue;
      const clearance = 6.6 + (along > 14 && along < 21 ? 1.4 : 0) + rand() * 3.8;
      const px = cx + right.x * side * clearance;
      const pz = cz + right.y * side * clearance;
      const distFactor = THREE.MathUtils.smoothstep(along, 5, 18);
      const height = (2.8 + distFactor * 6.8) * (0.72 + rand() * 0.62);
      const width = 1.6 + rand() * 1.9;
      pushCol(
        canyonMatrices,
        px,
        pz,
        width,
        height,
        width * (0.85 + rand() * 0.3),
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.08,
        -side * (0.04 + rand() * 0.08),
      );
      // Secondary stepped inner basalt shelf catching bright orange rim light near the water.
      if (i % 2 === 0 && clearance > 7.4) {
        const inner = clearance - 1.5 - rand() * 0.6;
        pushCol(
          canyonMatrices,
          cx + right.x * side * inner,
          cz + right.y * side * inner,
          1.1 + rand() * 0.8,
          1.4 + rand() * 2.4,
          1.1 + rand() * 0.8,
          rand() * Math.PI * 2,
          (rand() - 0.5) * 0.06,
          -side * 0.05,
        );
      }
    }
  }

  const canyonMesh = new THREE.InstancedMesh(colGeo, basaltMat, canyonMatrices.length);
  canyonMatrices.forEach((m, i) => canyonMesh.setMatrixAt(i, m));
  canyonMesh.instanceMatrix.needsUpdate = true;
  canyonMesh.frustumCulled = false;
  group.add(canyonMesh);

  // 2. Basin rocks cradling the bases of the 4 pure-light portals + outer rim outcrops.
  const basinMatrices: THREE.Matrix4[] = [];
  for (const portal of portals) {
    const px = portal.pos[0];
    const pz = portal.pos[1];
    const fx = portal.face[0] - px;
    const fz = portal.face[1] - pz;
    const fLen = Math.hypot(fx, fz) || 1;
    const nx = fx / fLen;
    const nz = fz / fLen;
    const rx = -nz;
    const rz = nx;
    // Two jagged wet basalt rocks flanking the base of each portal, catching its light.
    for (const side of [-1, 1]) {
      const off = 2.75 + rand() * 0.7;
      const fwd = (rand() - 0.4) * 1.1;
      pushCol(
        basinMatrices,
        px + rx * side * off + nx * fwd,
        pz + rz * side * off + nz * fwd,
        1.15 + rand() * 0.55,
        1.9 + rand() * 1.7,
        1.05 + rand() * 0.5,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.1,
        -side * (0.06 + rand() * 0.08),
      );
    }
  }

  // Low dark basalt outcrops around the distant rim of the dark mirror basin (radius 30..40 m).
  const rimCenter = new THREE.Vector2(0, -64);
  const rimCount = mobile ? 10 : 16;
  for (let i = 0; i < rimCount; i++) {
    const ang = (i / rimCount) * Math.PI * 2 + 0.15;
    // Leave the northern exit toward the church island (-Z, ang ~ -PI/2) completely open.
    const distNorth = Math.abs(
      Math.atan2(Math.sin(ang + Math.PI / 2), Math.cos(ang + Math.PI / 2)),
    );
    if (distNorth < 0.42) continue;
    const rad = 31 + rand() * 9;
    const rx = rimCenter.x + Math.cos(ang) * rad;
    const rz = rimCenter.y + Math.sin(ang) * rad;
    pushCol(
      basinMatrices,
      rx,
      rz,
      2.6 + rand() * 2.2,
      2.6 + rand() * 4.4,
      2.4 + rand() * 2.0,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.06,
      (rand() - 0.5) * 0.06,
    );
  }

  const basinMesh = new THREE.InstancedMesh(colGeo, basaltMat, basinMatrices.length);
  basinMatrices.forEach((m, i) => basinMesh.setMatrixAt(i, m));
  basinMesh.instanceMatrix.needsUpdate = true;
  basinMesh.frustumCulled = false;
  group.add(basinMesh);

  // 3. Floating volcanic basalt shards in foreground parallax (kept > 2.2 m clear of flight line).
  const shardCount = mobile ? 22 : 44;
  const shards: FloatingShard[] = [];
  for (let i = 0; i < shardCount; i++) {
    const isCanyon = i < Math.floor(shardCount * 0.55);
    if (isCanyon) {
      const along = 3.5 + rand() * 28;
      const side = i % 2 === 0 ? 1 : -1;
      const lateral = 2.6 + rand() * 4.2;
      const bx = axis.x * along + right.x * side * lateral;
      const bz = axis.y * along + right.y * side * lateral;
      const by = 0.8 + rand() * 5.2;
      const s = 0.12 + rand() * 0.28;
      shards.push({
        base: new THREE.Vector3(bx, by, bz),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
        scale: new THREE.Vector3(s, s * (0.7 + rand() * 0.6), s * (0.8 + rand() * 0.5)),
        phase: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.55,
        isCanyon: true,
      });
    } else {
      const ang = rand() * Math.PI * 2;
      const rad = 11 + rand() * 14;
      const bx = rimCenter.x + Math.cos(ang) * rad;
      const bz = rimCenter.y + Math.sin(ang) * rad;
      const by = 0.9 + rand() * 4.5;
      const s = 0.14 + rand() * 0.28;
      shards.push({
        base: new THREE.Vector3(bx, by, bz),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
        scale: new THREE.Vector3(s, s * (0.7 + rand() * 0.6), s * (0.8 + rand() * 0.5)),
        phase: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.45,
        isCanyon: false,
      });
    }
  }

  const shardMesh = new THREE.InstancedMesh(shardGeo, basaltMat, shardCount);
  shardMesh.frustumCulled = false;
  group.add(shardMesh);

  const tmpPos = new THREE.Vector3();
  const toPtr = new THREE.Vector3();

  return {
    group,
    update(f, canyonVis, basinVis) {
      canyonMesh.visible = canyonVis > 0.01;
      if (canyonMesh.visible) {
        canyonMesh.position.y = -(1 - canyonVis) * 8.5;
      }

      basinMesh.visible = basinVis > 0.01;
      if (basinMesh.visible) {
        basinMesh.position.y = -(1 - basinVis) * 8.5;
      }

      const anyVis = Math.max(canyonVis, basinVis);
      shardMesh.visible = anyVis > 0.01;
      if (!shardMesh.visible) return;

      const t = reduced ? 0 : f.time;
      const ptrActive = reduced ? 0 : f.pointer.active;
      const ptrRadius = Math.max(2.5, f.pointer.radius);

      for (let i = 0; i < shards.length; i++) {
        const sh = shards[i];
        if (!sh) continue;
        const vis = sh.isCanyon ? canyonVis : basinVis;
        if (vis <= 0.01) {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          shardMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        tmpPos.copy(sh.base);
        if (!reduced) {
          tmpPos.y += Math.sin(t * 0.65 + sh.phase) * 0.22;
          tmpPos.x += Math.cos(t * 0.42 + sh.phase) * 0.14;
        }
        // Subtle pointer displacement & tilt when the hand brushes near a floating stone.
        let tilt = 0;
        if (ptrActive > 0.02) {
          toPtr.subVectors(tmpPos, f.pointer.world);
          const dist = toPtr.length();
          if (dist < ptrRadius && dist > 0.01) {
            const k = (1 - dist / ptrRadius) * ptrActive;
            tmpPos.addScaledVector(toPtr.normalize(), k * 0.65);
            tilt = k * 0.45;
          }
        }
        // Hard exclusion shield around the lens so no floating pebble ever clips camera.near.
        const camDist = tmpPos.distanceTo(f.camera.position);
        const nearFade = THREE.MathUtils.smoothstep(camDist, 1.35, 2.35);
        dummy.position.copy(tmpPos);
        dummy.rotation.set(
          sh.rot.x + t * sh.spin + tilt,
          sh.rot.y + t * sh.spin * 0.8,
          sh.rot.z + tilt * 0.6,
        );
        dummy.scale.copy(sh.scale).multiplyScalar(vis * nearFade);
        dummy.updateMatrix();
        shardMesh.setMatrixAt(i, dummy.matrix);
      }
      shardMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
