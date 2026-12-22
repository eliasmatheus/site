/**
 * Sculpted volcanic basalt cliffs, coastal portrait headlands, portal-base crags, and floating
 * parallax volcanic stones for the Eclipse Basin opening and In circles. Built from three
 * instanced meshes (eroded cliff massifs, craggy sea outcrops, and floating pebbles) sharing one
 * wet basalt material so Astra's circle light and sky bounce model beveled ridges and weathered
 * rock silhouettes at 3 draw calls total and zero shadow passes.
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

interface CanyonMass {
  x: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  rx: number;
  rz: number;
  /** True for right-hand approach walls kept below the waterline at k = 0 so the portrait sky breathes. */
  portraitClear: boolean;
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

/** Deterministic 3D value noise for procedural volcanic erosion and rock cleavage. */
function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbm3(x: number, y: number, z: number): number {
  return (
    noise3(x, y, z) * 0.55 +
    noise3(x * 2.09 + 11.3, y * 2.09 + 5.7, z * 2.09 + 19.1) * 0.3 +
    noise3(x * 4.21 + 31.7, y * 4.21 + 17.3, z * 4.21 + 7.9) * 0.15
  );
}

function ridged3(x: number, y: number, z: number): number {
  const a = 1 - Math.abs(noise3(x, y, z) * 2 - 1);
  const b = 1 - Math.abs(noise3(x * 2.13 + 7.1, y * 2.13 + 3.4, z * 2.13 + 13.9) * 2 - 1);
  return a * a * 0.62 + b * b * 0.38;
}

/**
 * Heavy eroded volcanic sea-cliff massif (base at y = 0, jagged stepped skyline up to y ~ 1.08,
 * compact footprint |x| <= 0.72, |z| <= 1.25 along the canyon ridge). Built from a subdivided
 * rounded box displaced by stepped terrace shelves, vertical basalt cleavage buttresses, beveled
 * cliff shoulders, and a multi-level broken crestline so cliffs never read as boxes or pyramids.
 */
function createCliffMassGeometry(mobile: boolean): THREE.BufferGeometry {
  const nx = mobile ? 9 : 12;
  const ny = mobile ? 9 : 12;
  const nz = mobile ? 12 : 16;
  const geo = new THREE.BoxGeometry(1.15, 1.0, 2.05, nx, ny, nz);
  geo.translate(0, 0.5, 0);
  const p = geo.getAttribute('position');

  for (let i = 0; i < p.count; i++) {
    const bx = p.getX(i);
    const by = p.getY(i);
    const bz = p.getZ(i);

    // Normalized box coordinates: u in [-1, 1] across thickness, w in [-1, 1] along cliff length.
    const u = bx / 0.575;
    const w = bz / 1.025;
    const h = THREE.MathUtils.clamp(by, 0, 1);

    // Chamfer the 4 vertical box corners into an irregular rounded-faceted headland planform.
    const cornerDist = Math.hypot(u, w);
    const cornerTuck = cornerDist > 0.85 ? 1 - 0.16 * Math.min(1, (cornerDist - 0.85) * 1.4) : 1;

    // Battered volcanic cliff wall (~76 deg): flared base skirt, steep fractured face, beveled rim.
    const skirt = 1 + 0.18 * Math.pow(1 - Math.min(1, h * 3.5), 2);
    const batter = 1.04 - 0.22 * Math.pow(h, 0.9);
    const rimBevel = h > 0.82 ? 1 - 0.14 * Math.pow((h - 0.82) / 0.18, 1.6) : 1;
    const endTaper = 1 - 0.24 * Math.pow(Math.abs(w), 2.4) * (0.4 + 0.6 * h);

    // Deep vertical basalt buttresses and clefts carved along the steep rock walls.
    const buttress = (ridged3(u * 2.2 + 3.7, h * 0.72 + 1.1, w * 3.4 + 6.3) - 0.46) * 0.28;
    // Horizontal volcanic rock ledges / strata breaks along height.
    const strataLedge = Math.sin(h * 16.5 + fbm3(u * 1.8, h * 2.4, w * 2.4) * 3.6) * 0.055;
    // Multi-octave organic weathering so no face stays planar.
    const crag = (fbm3(u * 3.2 + 9.1, h * 3.0 + 2.4, w * 3.8 + 14.2) - 0.5) * 0.22;

    const wallMult = cornerTuck * skirt * batter * rimBevel * (1 + buttress + strataLedge + crag);

    // Asymmetric eroded cliff skyline: multi-level stepped basalt terraces & fractured notches
    // along the cliff length (w in [-1, 1]), breaking cleanly against the sky.
    const terraceA = Math.exp(-Math.pow((w + 0.55) / 0.34, 2)) * 0.2;
    const cleftA = -Math.exp(-Math.pow((w + 0.14) / 0.16, 2)) * 0.24;
    const terraceB = Math.exp(-Math.pow((w - 0.22) / 0.3, 2)) * 0.14;
    const cleftB = -Math.exp(-Math.pow((w - 0.66) / 0.2, 2)) * 0.3;
    const crossStep = u * 0.08 + (ridged3(u * 2.8 + 1.4, 3.1, w * 4.2 + 7.6) - 0.45) * 0.22;
    const crestRaw = 0.84 + terraceA + cleftA + terraceB + cleftB + crossStep;
    // Softly terrace the crest into weathered volcanic rock shelves rather than a smooth ramp.
    const crestTerraced = crestRaw + Math.sin(crestRaw * 18.0) * 0.025;
    // Drop the outer cliff ends gently so each headland steps down naturally into the sea.
    const endDrop = 1 - 0.28 * Math.pow(Math.abs(w), 3.0);

    // Subtle organic wall lean so cliff faces tilt slightly rather than standing ruler-straight.
    const leanX = h * 0.06 * Math.sin(w * 2.1 + 0.5);

    const x = bx * wallMult + leanX;
    const z = bz * cornerTuck * skirt * endTaper * (1 + crag * 0.65);
    const y = h < 0.02 ? -0.08 : h * crestTerraced * endDrop;

    p.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Craggy coastal sea-stack / boulder outcrop (base at y = 0) used to cradle the 4 light portals
 * and form low eroded basalt headlands along the dark mirror basin rim.
 */
function createOutcropGeometry(mobile: boolean): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, mobile ? 1 : 2);
  const p = geo.getAttribute('position');

  for (let i = 0; i < p.count; i++) {
    const sx = p.getX(i);
    const sy = p.getY(i);
    const sz = p.getZ(i);

    const h = Math.max(0, (sy + 0.42) / 1.42);
    const baseFlare = 1 + 0.26 * Math.pow(1 - Math.min(1, h * 2.6), 2);
    const taper = 1.04 - 0.32 * Math.pow(h, 1.1);

    // Sharp volcanic fracture ridges + multi-octave crag displacement (never cubes or smooth domes).
    const ridge = (ridged3(sx * 2.3 + 5.4, sy * 1.9 + 2.8, sz * 2.3 + 9.2) - 0.46) * 0.42;
    const step = Math.sin(h * 11.5 + fbm3(sx * 2.1, sy * 2.0, sz * 2.1) * 3.0) * 0.06;
    const grain = (fbm3(sx * 3.8 + 14.1, sy * 3.5 + 7.5, sz * 3.8 + 3.3) - 0.5) * 0.24;
    const radial = Math.max(0.24, baseFlare * taper * (1 + ridge + step + grain));

    // Broken asymmetric crag skyline with a cleft notch and stepped side shoulder.
    const shoulder =
      0.82 +
      Math.exp(-Math.pow((sx + 0.36) / 0.44, 2)) * 0.28 -
      Math.exp(-Math.pow((sx - 0.14) / 0.22, 2)) * 0.24 +
      Math.exp(-Math.pow((sx - 0.56) / 0.32, 2)) * 0.16 +
      (ridged3(sx * 3.0 + 3.1, 2.2, sz * 3.0 + 11.8) - 0.45) * 0.24;

    const x = sx * 1.24 * radial + h * 0.12;
    const z = sz * 0.9 * radial - h * 0.06;
    const y = sy < -0.42 ? -0.08 * ((-sy - 0.42) / 0.58) : h * shoulder;

    p.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/** Weathered volcanic pebble for foreground parallax near the lens. */
function createShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const r = 0.78 + 0.34 * ridged3(x * 1.8 + 3.2, y * 1.8 + 6.4, z * 1.8 + 1.9);
    const g = (fbm3(x * 3.4, y * 3.4, z * 3.4) - 0.5) * 0.16;
    const k = r + g;
    p.setXYZ(i, x * k * 1.12, y * k * 0.74, z * k * 0.96);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface BasaltLandscape {
  group: THREE.Group;
  update(f: Frame, canyonVis: number, basinVis: number, shardVis: number): void;
}

export function createBasaltLandscape(opts: {
  mobile: boolean;
  reduced: boolean;
  portals: readonly PortalAnchor[];
  basinCenter: readonly [number, number];
  basaltPointCrest: number;
}): BasaltLandscape {
  const { mobile, reduced, portals, basinCenter, basaltPointCrest } = opts;
  const rand = mulberry(20261219);
  const group = new THREE.Group();

  // Dark wet volcanic basalt: smooth-beveled sculpted cliff geometry paired with Astra's wetBasalt
  // strata bump shader so ridges catch warm orange circle rim-light and cold steel-blue sky bounce.
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x161f2a,
    roughness: 0.36,
    metalness: 0.16,
    flatShading: false,
  });
  attachInsideOutside(basaltMat);
  wetBasalt(basaltMat);

  const cliffGeo = createCliffMassGeometry(mobile);
  const outcropGeo = createOutcropGeometry(mobile);
  const shardGeo = createShardGeometry();

  // Opening canyon centerline runs from [0, 0] through lift [-9, -14.3] toward bay [-14, -39].
  const axis = new THREE.Vector2(-9.0, -14.3).normalize();
  const right = new THREE.Vector2(-axis.y, axis.x);
  // Local Z of cliffGeo runs along the long cliff ridge; align local Z with the canyon axis.
  const canyonAngle = Math.atan2(axis.x, axis.y);

  // 1. Few, large, heavy volcanic cliff headlands framing the portrait circle and the approach
  // gorge. Inner wall thickness is ~0.62 * sx so clearances of 11.4..12.8 m leave the r=4 circle
  // ([-9, 3.3, -14.3]) and the central light trail completely unobstructed on desktop and mobile.
  // All right-hand headlands use portraitClear: true so the starry sky behind Elias's helmet stays
  // completely open at k = 0, then rise organically as the camera orbits behind his shoulder.
  const canyonMasses: CanyonMass[] = [
    // Near-left towering foreground headland entering on takeoff (off-left in portrait, bold in approach).
    {
      x: axis.x * 10.0 - right.x * 11.6,
      z: axis.y * 10.0 - right.y * 11.6,
      sx: 4.4,
      sy: 9.6,
      sz: 4.6,
      ry: canyonAngle + 0.12,
      rx: 0.02,
      rz: -0.02,
      portraitClear: false,
    },
    // Mid-left coastal headland framing the left rim of the circle at portrait & approach.
    // Inner face stops around x ~ -15.6, leaving generous open water outside the circle rim (-12.4).
    {
      x: axis.x * 17.6 - right.x * 11.8,
      z: axis.y * 17.6 - right.y * 11.8,
      sx: 4.8,
      sy: 7.8,
      sz: 5.0,
      ry: canyonAngle - 0.1 + Math.PI,
      rx: -0.02,
      rz: 0.02,
      portraitClear: false,
    },
    // Deep-left canyon headland beyond the circle, stepping down toward the dark mirror basin.
    {
      x: axis.x * 25.4 - right.x * 12.2,
      z: axis.y * 25.4 - right.y * 12.2,
      sx: 5.0,
      sy: 6.4,
      sz: 5.2,
      ry: canyonAngle + 0.08,
      rx: 0.02,
      rz: -0.02,
      portraitClear: false,
    },
    // Far-left canyon mouth shoulder tapering toward the horizon.
    {
      x: axis.x * 33.2 - right.x * 12.8,
      z: axis.y * 33.2 - right.y * 12.8,
      sx: 5.2,
      sy: 5.2,
      sz: 5.0,
      ry: canyonAngle - 0.14 + Math.PI,
      rx: -0.01,
      rz: 0.02,
      portraitClear: false,
    },
    // Right-hand approach canyon wall (all portraitClear: true so k = 0 portrait sky behind
    // Elias's helmet and shoulders stays 100% open and calm, rising cleanly by k = 1.08).
    {
      x: axis.x * 10.4 + right.x * 11.6,
      z: axis.y * 10.4 + right.y * 11.6,
      sx: 4.4,
      sy: 9.2,
      sz: 4.6,
      ry: canyonAngle - 0.12 + Math.PI,
      rx: -0.02,
      rz: 0.02,
      portraitClear: true,
    },
    {
      x: axis.x * 18.0 + right.x * 11.8,
      z: axis.y * 18.0 + right.y * 11.8,
      sx: 4.8,
      sy: 7.6,
      sz: 5.0,
      ry: canyonAngle + 0.09,
      rx: 0.02,
      rz: -0.02,
      portraitClear: true,
    },
    {
      x: axis.x * 25.8 + right.x * 12.2,
      z: axis.y * 25.8 + right.y * 12.2,
      sx: 5.0,
      sy: 6.2,
      sz: 5.2,
      ry: canyonAngle - 0.08 + Math.PI,
      rx: -0.02,
      rz: 0.02,
      portraitClear: true,
    },
    {
      x: axis.x * 33.6 + right.x * 12.8,
      z: axis.y * 33.6 + right.y * 12.8,
      sx: 5.2,
      sy: 5.0,
      sz: 5.0,
      ry: canyonAngle + 0.15,
      rx: 0.01,
      rz: -0.02,
      portraitClear: true,
    },
  ];

  // Desktop adds two low coastal framing crags near the left shore of the portrait circle
  // (strictly outside the circle rim) to give the foreground extra stepped rock depth.
  if (!mobile) {
    canyonMasses.push(
      {
        x: -17.6,
        z: -9.8,
        sx: 3.4,
        sy: 4.4,
        sz: 3.0,
        ry: canyonAngle + 0.45,
        rx: 0.03,
        rz: -0.03,
        portraitClear: false,
      },
      {
        x: -16.2,
        z: -16.8,
        sx: 2.6,
        sy: 3.0,
        sz: 2.4,
        ry: canyonAngle - 0.35 + Math.PI,
        rx: -0.02,
        rz: 0.03,
        portraitClear: false,
      },
    );
  }

  const dummy = new THREE.Object3D();
  const canyonMesh = new THREE.InstancedMesh(cliffGeo, basaltMat, canyonMasses.length);
  canyonMasses.forEach((m, i) => {
    dummy.position.set(m.x, -0.35, m.z);
    dummy.rotation.set(m.rx, m.ry, m.rz);
    dummy.scale.set(m.sx, m.sy, m.sz);
    dummy.updateMatrix();
    canyonMesh.setMatrixAt(i, dummy.matrix);
  });
  canyonMesh.instanceMatrix.needsUpdate = true;
  canyonMesh.frustumCulled = false;
  group.add(canyonMesh);

  // 2. Sculpted craggy volcanic outcrops cradling the bases of the 4 pure-light portals plus
  // broad, low eroded basalt headlands along the distant basin rim (same cliff language, zero cubes).
  const basinMatrices: THREE.Matrix4[] = [];
  const pushOutcrop = (
    x: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry: number,
    tilt = 0.08,
  ) => {
    dummy.position.set(x, -0.3, z);
    dummy.rotation.set((rand() - 0.5) * tilt, ry, (rand() - 0.5) * tilt);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    basinMatrices.push(dummy.matrix.clone());
  };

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
      // Heavy eroded sea-crag flanking the portal base without blocking its light silhouette.
      const off = 3.55 + rand() * 0.7;
      const fwd = (rand() - 0.35) * 1.05;
      const bx = px + rx * side * off + nx * fwd;
      const bz = pz + rz * side * off + nz * fwd;
      const w = 1.6 + rand() * 0.6;
      const h = 1.7 + rand() * 1.1;
      pushOutcrop(bx, bz, w, h, w * (0.76 + rand() * 0.24), rand() * Math.PI * 2, 0.14);

      // Low secondary shoreline boulder tucked on the outer side of the primary crag.
      if (!mobile || side > 0) {
        const sOff = off + w * 0.94;
        const sFwd = fwd - 0.5 + rand() * 0.85;
        const sw = w * (0.56 + rand() * 0.2);
        pushOutcrop(
          px + rx * side * sOff + nx * sFwd,
          pz + rz * side * sOff + nz * sFwd,
          sw,
          h * (0.44 + rand() * 0.2),
          sw * 0.84,
          rand() * Math.PI * 2,
          0.18,
        );
      }
    }
  }

  // Central basalt point inside the bay orbit that Elias circles and the rising tide covers
  // (crest at `basaltPointCrest` = 2.25 m; fully covered when tide reaches y = 2.40 m).
  const rimCenter = new THREE.Vector2(basinCenter[0], basinCenter[1]);
  pushOutcrop(rimCenter.x, rimCenter.y, 2.6, basaltPointCrest / 1.08, 2.2, 0.42, 0.04);

  // Broad, low craggy dark volcanic headlands along the distant rim of the dark mirror basin.
  const rimCount = mobile ? 6 : 9;
  for (let i = 0; i < rimCount; i++) {
    const ang = (i / rimCount) * Math.PI * 2 + 0.22;
    const distNorth = Math.abs(
      Math.atan2(Math.sin(ang + Math.PI / 2), Math.cos(ang + Math.PI / 2)),
    );
    if (distNorth < 0.56) continue;
    const rad = 37 + rand() * 8;
    const ox = rimCenter.x + Math.cos(ang) * rad;
    const oz = rimCenter.y + Math.sin(ang) * rad;
    const w = 4.4 + rand() * 3.0;
    const h = 2.1 + rand() * 2.1;
    pushOutcrop(ox, oz, w, h, w * 0.58, ang + Math.PI * 0.5 + (rand() - 0.5) * 0.5, 0.08);
  }

  const basinMesh = new THREE.InstancedMesh(outcropGeo, basaltMat, basinMatrices.length);
  basinMatrices.forEach((m, i) => basinMesh.setMatrixAt(i, m));
  basinMesh.instanceMatrix.needsUpdate = true;
  basinMesh.frustumCulled = false;
  group.add(basinMesh);

  // 3. Floating volcanic basalt pebbles in foreground parallax (starting past the portrait stone).
  const shardCount = mobile ? 18 : 34;
  const shards: FloatingShard[] = [];
  for (let i = 0; i < shardCount; i++) {
    const isCanyon = i < Math.floor(shardCount * 0.55);
    if (isCanyon) {
      const along = 7.5 + rand() * 24;
      const side = i % 2 === 0 ? 1 : -1;
      const lateral = 4.4 + rand() * 4.2;
      const bx = axis.x * along + right.x * side * lateral;
      const bz = axis.y * along + right.y * side * lateral;
      const by = 1.0 + rand() * 4.6;
      const s = 0.11 + rand() * 0.22;
      shards.push({
        base: new THREE.Vector3(bx, by, bz),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
        scale: new THREE.Vector3(s, s * (0.72 + rand() * 0.5), s * (0.82 + rand() * 0.45)),
        phase: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.48,
        isCanyon: true,
      });
    } else {
      const ang = rand() * Math.PI * 2;
      const rad = 12 + rand() * 15;
      const bx = rimCenter.x + Math.cos(ang) * rad;
      const bz = rimCenter.y + Math.sin(ang) * rad;
      const by = 0.9 + rand() * 4.0;
      const s = 0.11 + rand() * 0.22;
      shards.push({
        base: new THREE.Vector3(bx, by, bz),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
        scale: new THREE.Vector3(s, s * (0.72 + rand() * 0.5), s * (0.82 + rand() * 0.45)),
        phase: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.4,
        isCanyon: false,
      });
    }
  }

  const shardMesh = new THREE.InstancedMesh(shardGeo, basaltMat, shardCount);
  shardMesh.frustumCulled = false;
  group.add(shardMesh);

  const tmpPos = new THREE.Vector3();
  const toPtr = new THREE.Vector3();
  let lastRise = -1;
  let lastTall = false;

  return {
    group,
    update(f, canyonVis, basinVis, shardVis) {
      canyonMesh.visible = canyonVis > 0.01;
      if (canyonMesh.visible) {
        canyonMesh.position.y = -(1 - canyonVis) * 10.5;
        // Right-hand canyon headlands stay submerged below the waterline at k=0 so the starry sky
        // breathes cleanly behind Elias's helmet, rising during the in-place turn (k=0.85..1.85)
        // so both walls stand full height before he flies between them.
        const rise = THREE.MathUtils.smoothstep(f.k, 0.85, 1.85);
        const tall = f.camera.aspect < 1;
        if (Math.abs(rise - lastRise) > 0.001 || tall !== lastTall) {
          lastTall = tall;
          lastRise = rise;
          for (let i = 0; i < canyonMasses.length; i++) {
            const m = canyonMasses[i];
            if (!m) continue;
            // Expose only the broken tops on the left until the turn. Move away from the flight path,
            // preserving the corridor and restoring the entire gorge before liftoff.
            const exposed = m.portraitClear ? -1.8 : Math.min(1.46, m.sy * 0.46);
            const yOff = -0.35 - (1 - rise) * (m.sy - exposed);
            const setback = tall && !m.portraitClear ? 2.3 * (1 - rise) : 0;
            dummy.position.set(m.x - setback, yOff, m.z);
            dummy.rotation.set(m.rx, m.ry, m.rz);
            dummy.scale.set(m.sx, m.sy, m.sz);
            dummy.updateMatrix();
            canyonMesh.setMatrixAt(i, dummy.matrix);
          }
          canyonMesh.instanceMatrix.needsUpdate = true;
        }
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
