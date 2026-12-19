/**
 * Volcanic basalt canyon, coastal portrait sea-stacks, portal-base rocks, and floating parallax
 * basalt shards for the Eclipse Basin opening and In circles. Built from two low-poly instanced
 * meshes sharing one dark wet MeshStandardMaterial so Astra's circle light and sky bounce catch
 * crisp stepped columnar basalt faces at 2 draw calls total and zero shadow passes.
 *
 * Owner: Neon (the opening landscape and flight parallax).
 */
import * as THREE from 'three';
import { wetBasalt } from '../image/basalt';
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

/** Flat-topped hexagonal volcanic basalt column (Giant's Causeway stepped prism, base at y = 0). */
function createColumnGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.92, 1.04, 1.0, 6, 2, false);
  geo.translate(0, 0.5, 0);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ang = Math.atan2(z, x);
    // Subtle fractured vertical cleavage with flat stepped plateau top (never pointy spikes).
    const rib = 1 + 0.09 * Math.sin(ang * 3 + y * 1.4) + 0.05 * Math.cos(ang * 5);
    const topSlope = y > 0.9 ? 0.04 * Math.sin(ang + 0.4) : 0;
    p.setXYZ(i, x * rib, y + topSlope, z * rib);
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
    const k = 0.82 + 0.32 * Math.abs(Math.sin(x * 7.3 + y * 5.1 + z * 9.7));
    p.setXYZ(i, x * k, y * k * 0.78, z * k * 1.12);
  }
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  geo.dispose();
  return flat;
}

export interface BasaltLandscape {
  group: THREE.Group;
  update(f: Frame, canyonVis: number, basinVis: number, shardVis: number): void;
}

export function createBasaltLandscape(opts: {
  mobile: boolean;
  reduced: boolean;
  portals: readonly PortalAnchor[];
}): BasaltLandscape {
  const { mobile, reduced, portals } = opts;
  const rand = mulberry(20261219);
  const group = new THREE.Group();

  // Dark wet volcanic basalt: low roughness catches molten-orange specular highlights from Astra's
  // circle light and cold steel-blue sky bounce with zero extra shadow casters.
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x161f2a,
    roughness: 0.36,
    metalness: 0.16,
    flatShading: true,
  });
  attachInsideOutside(basaltMat);
  wetBasalt(basaltMat);

  const colGeo = createColumnGeometry();
  const shardGeo = createShardGeometry();

  const canyonMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const pushCluster = (
    list: THREE.Matrix4[],
    x: number,
    z: number,
    w: number,
    h: number,
    ry: number,
  ) => {
    // Primary stepped basalt pillar
    dummy.position.set(x, -0.5, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(w, h, w * 0.92);
    dummy.updateMatrix();
    list.push(dummy.matrix.clone());
    // Stepped companion terrace hugging its base so cliffs read as layered basalt, not spikes.
    const ang = ry + 1.1;
    dummy.position.set(x + Math.cos(ang) * w * 0.82, -0.5, z + Math.sin(ang) * w * 0.82);
    dummy.rotation.set(0, ry + 0.5, 0);
    dummy.scale.set(w * 0.78, h * 0.54, w * 0.74);
    dummy.updateMatrix();
    list.push(dummy.matrix.clone());
  };

  // Opening canyon centerline runs from [0, 0] through lift [-9, -14.3] toward bay [-14, -39].
  const axis = new THREE.Vector2(-9.0, -14.3).normalize();
  const right = new THREE.Vector2(-axis.y, axis.x);

  // 1. Portrait far-left coastal sea-stacks (strictly outside x < -14.8 so the full r=4 submerged
  // circle at [-9, 3.3, -14.3] is 100% unobstructed on desktop and mobile!).
  pushCluster(canyonMatrices, -16.8, -10.8, 1.9, 3.8, 0.3);
  pushCluster(canyonMatrices, -15.6, -14.6, 2.2, 4.8, 1.1);
  pushCluster(canyonMatrices, -17.4, -18.2, 2.5, 6.2, 2.0);
  // Subtle low distant rock shelf to the right-rear of the circle (never behind Elias on mobile!).
  pushCluster(canyonMatrices, -3.2, -22.5, 1.6, 2.3, 0.8);

  // 2. Approach & crossing basalt canyon walls (along = 12..36 m, clearance >= 8.2 m from the
  // centerline so the full r=4 circle arch stays cleanly visible between towering dark cliffs!).
  const wallSteps = mobile ? 9 : 13;
  for (let i = 0; i < wallSteps; i++) {
    const along = 12.0 + (i / (wallSteps - 1)) * 24.5;
    const cx = axis.x * along;
    const cz = axis.y * along;
    for (const side of [-1, 1]) {
      // Keep the astronaut's portrait backdrop on mobile (right side, along < 17) completely clear.
      if (side > 0 && along < 17.5) continue;
      const clearance = 8.4 + rand() * 3.8;
      const px = cx + right.x * side * clearance;
      const pz = cz + right.y * side * clearance;
      const rise = THREE.MathUtils.smoothstep(along, 11, 22);
      const height = (2.6 + rise * 6.4) * (0.76 + rand() * 0.5);
      const width = 1.5 + rand() * 1.4;
      pushCluster(canyonMatrices, px, pz, width, height, rand() * Math.PI * 2);
    }
  }

  const canyonMesh = new THREE.InstancedMesh(colGeo, basaltMat, canyonMatrices.length);
  canyonMatrices.forEach((m, i) => canyonMesh.setMatrixAt(i, m));
  canyonMesh.instanceMatrix.needsUpdate = true;
  canyonMesh.frustumCulled = false;
  group.add(canyonMesh);

  // 3. Basin rocks cradling the bases of the 4 pure-light portals + distant basin rim outcrops.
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
    for (const side of [-1, 1]) {
      const off = 3.1 + rand() * 0.65;
      const fwd = (rand() - 0.35) * 0.9;
      pushCluster(
        basinMatrices,
        px + rx * side * off + nx * fwd,
        pz + rz * side * off + nz * fwd,
        1.05 + rand() * 0.45,
        1.65 + rand() * 1.35,
        rand() * Math.PI * 2,
      );
    }
  }

  // Low dark basalt outcrops around the distant rim of the dark mirror basin (radius 32..41 m).
  const rimCenter = new THREE.Vector2(-1.5, -63);
  const rimCount = mobile ? 8 : 13;
  for (let i = 0; i < rimCount; i++) {
    const ang = (i / rimCount) * Math.PI * 2 + 0.15;
    const distNorth = Math.abs(
      Math.atan2(Math.sin(ang + Math.PI / 2), Math.cos(ang + Math.PI / 2)),
    );
    if (distNorth < 0.48) continue;
    const rad = 33 + rand() * 8;
    const rx = rimCenter.x + Math.cos(ang) * rad;
    const rz = rimCenter.y + Math.sin(ang) * rad;
    pushCluster(
      basinMatrices,
      rx,
      rz,
      2.2 + rand() * 1.8,
      2.2 + rand() * 3.8,
      rand() * Math.PI * 2,
    );
  }

  const basinMesh = new THREE.InstancedMesh(colGeo, basaltMat, basinMatrices.length);
  basinMatrices.forEach((m, i) => basinMesh.setMatrixAt(i, m));
  basinMesh.instanceMatrix.needsUpdate = true;
  basinMesh.frustumCulled = false;
  group.add(basinMesh);

  // 4. Floating volcanic basalt shards in foreground parallax (starting past the portrait stone).
  const shardCount = mobile ? 20 : 40;
  const shards: FloatingShard[] = [];
  for (let i = 0; i < shardCount; i++) {
    const isCanyon = i < Math.floor(shardCount * 0.55);
    if (isCanyon) {
      const along = 7.0 + rand() * 26;
      const side = i % 2 === 0 ? 1 : -1;
      const lateral = 3.2 + rand() * 4.5;
      const bx = axis.x * along + right.x * side * lateral;
      const bz = axis.y * along + right.y * side * lateral;
      const by = 0.9 + rand() * 4.8;
      const s = 0.11 + rand() * 0.24;
      shards.push({
        base: new THREE.Vector3(bx, by, bz),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
        scale: new THREE.Vector3(s, s * (0.7 + rand() * 0.6), s * (0.8 + rand() * 0.5)),
        phase: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.5,
        isCanyon: true,
      });
    } else {
      const ang = rand() * Math.PI * 2;
      const rad = 12 + rand() * 15;
      const bx = rimCenter.x + Math.cos(ang) * rad;
      const bz = rimCenter.y + Math.sin(ang) * rad;
      const by = 0.9 + rand() * 4.2;
      const s = 0.12 + rand() * 0.24;
      shards.push({
        base: new THREE.Vector3(bx, by, bz),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
        scale: new THREE.Vector3(s, s * (0.7 + rand() * 0.6), s * (0.8 + rand() * 0.5)),
        phase: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.42,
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
    update(f, canyonVis, basinVis, shardVis) {
      canyonMesh.visible = canyonVis > 0.01;
      if (canyonMesh.visible) {
        canyonMesh.position.y = -(1 - canyonVis) * 8.5;
      }

      basinMesh.visible = basinVis > 0.01;
      if (basinMesh.visible) {
        basinMesh.position.y = -(1 - basinVis) * 8.5;
      }

      const anyVis = Math.max(canyonVis, basinVis) * shardVis;
      shardMesh.visible = anyVis > 0.01;
      if (!shardMesh.visible) return;

      const t = reduced ? 0 : f.time;
      const ptrActive = reduced ? 0 : f.pointer.active;
      const ptrRadius = Math.max(2.5, f.pointer.radius);

      for (let i = 0; i < shards.length; i++) {
        const sh = shards[i];
        if (!sh) continue;
        const vis = (sh.isCanyon ? canyonVis : basinVis) * shardVis;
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
        const nearFade = THREE.MathUtils.smoothstep(camDist, 1.5, 2.5);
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
