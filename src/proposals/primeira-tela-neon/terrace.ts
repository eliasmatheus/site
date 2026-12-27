/**
 * High-fidelity organic weathered volcanic basalt coastal outcrop, shoreline boulders/cobbles,
 * and fractured high-density coastal basalt sea-cliffs using real triplanar PBR textures
 * (albedo + tangent normal + packed AO/roughness/height), waterline capillary darkening,
 * micro-puddles on flat stone, and warm architectural portal bounce.
 *
 * Completely eliminates R1's faceted hexagons and smooth low-poly mounds.
 */
import * as THREE from 'three';
import { PORTAL_LIGHT_Y, PORTAL_X, PORTAL_Z, TERRACE_X, TERRACE_Y, TERRACE_Z } from './constants';
import type { PbrSet } from './textures';

function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, y * freq) * amp;
    freq *= 2.07;
    amp *= 0.49;
  }
  return sum;
}

function ridged2(x: number, y: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1;
  let w = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x * freq, y * freq) * 2 - 1);
    n = n * n * w;
    w = Math.min(1, Math.max(0.2, n * 1.8));
    sum += n * amp;
    freq *= 2.13;
    amp *= 0.48;
  }
  return sum;
}

/**
 * World-space triplanar PBR volcanic rock material: samples Albedo + Normal + packed ARM
 * (R=AO, G=Roughness, B=Height) across X/Y/Z axes with zero UV stretching, realistic wet
 * waterline darkening, damp rain puddles on upper faces, and portal light scatter.
 */
function createTriplanarRockMaterial(
  pbr: PbrSet,
  opts: {
    scale: number;
    normalStrength: number;
    wetHeight: number;
    cacheKey: string;
    tint: number;
  },
): {
  material: THREE.MeshStandardMaterial;
  uniforms: { uTime: THREE.IUniform<number>; uPortalGain: THREE.IUniform<number> };
} {
  const uniforms = {
    uTime: { value: 0 },
    uPortalGain: { value: 1 },
  };
  const material = new THREE.MeshStandardMaterial({
    color: opts.tint,
    roughness: 0.85,
    metalness: 0.04,
  });
  material.customProgramCacheKey = () => opts.cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uAlbMap'] = { value: pbr.albedo };
    shader.uniforms['uNrmMap'] = { value: pbr.normal };
    shader.uniforms['uArmMap'] = { value: pbr.arm };
    shader.uniforms['uTime'] = uniforms.uTime;
    shader.uniforms['uPortalGain'] = uniforms.uPortalGain;

    shader.vertexShader =
      'varying vec3 vTriPos;\nvarying vec3 vTriNorm;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wpTri = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpTri = instanceMatrix * wpTri;
        #endif
        vTriPos = (modelMatrix * wpTri).xyz;
        vec3 wnTri = objectNormal;
        #ifdef USE_INSTANCING
          wnTri = mat3(instanceMatrix) * wnTri;
        #endif
        vTriNorm = normalize(mat3(modelMatrix) * wnTri);`,
      );

    shader.fragmentShader =
      `uniform sampler2D uAlbMap;
      uniform sampler2D uNrmMap;
      uniform sampler2D uArmMap;
      uniform float uTime;
      uniform float uPortalGain;
      varying vec3 vTriPos;
      varying vec3 vTriNorm;

      vec3 triSample(sampler2D tex, vec3 p, vec3 w) {
        vec3 cx = texture2D(tex, p.zy).rgb;
        vec3 cy = texture2D(tex, p.xz).rgb;
        vec3 cz = texture2D(tex, p.xy).rgb;
        return cx * w.x + cy * w.y + cz * w.z;
      }

      vec3 triNormalWorld(sampler2D tex, vec3 p, vec3 n, vec3 w, float strength) {
        vec3 tnx = texture2D(tex, p.zy).xyz * 2.0 - 1.0;
        vec3 tny = texture2D(tex, p.xz).xyz * 2.0 - 1.0;
        vec3 tnz = texture2D(tex, p.xy).xyz * 2.0 - 1.0;
        tnx.xy *= strength;
        tny.xy *= strength;
        tnz.xy *= strength;
        vec3 nx = vec3(n.x, tnx.y + n.y, tnx.x + n.z);
        vec3 ny = vec3(tny.x + n.x, n.y, tny.y + n.z);
        vec3 nz = vec3(tnz.x + n.x, tnz.y + n.y, n.z);
        return normalize(nx * w.x + ny * w.y + nz * w.z);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 triW = pow(abs(vTriNorm), vec3(5.0));
          triW /= max(triW.x + triW.y + triW.z, 1e-4);
          vec3 triP = vTriPos * ${opts.scale.toFixed(4)};
          vec3 triAlb = triSample(uAlbMap, triP, triW);
          vec3 triArm = triSample(uArmMap, triP, triW);
          // Macro geological weathering variation so large cliff faces never repeat visibly.
          vec3 macroArm = triSample(uArmMap, triP * 0.23 + vec3(0.37, 0.19, 0.51), triW);
          float rockAo = clamp(triArm.r * (0.72 + 0.36 * macroArm.b), 0.16, 1.0);
          float rockHeight = triArm.b;

          // Physical tidal waterline wetness + rain puddles sitting in low crevices on flat stone.
          float waveLap = 0.015 * sin(uTime * 0.78 + vTriPos.x * 0.85 - vTriPos.z * 0.65);
          float waterDist = vTriPos.y - waveLap - 0.045 * (1.0 - rockHeight);
          float tideWet = 1.0 - smoothstep(0.01, ${opts.wetHeight.toFixed(3)} + 0.12 * macroArm.r, waterDist);
          float flatTop = smoothstep(0.74, 0.94, vTriNorm.y);
          float puddle = flatTop * (1.0 - smoothstep(0.24, 0.48, rockHeight)) * smoothstep(0.38, 0.72, macroArm.b)
            * (1.0 - smoothstep(0.35, 1.1, vTriPos.y));
          float wetness = clamp(max(tideWet, puddle * 0.92), 0.0, 1.0);

          // Linearize sRGB albedo sample & darken wet porous volcanic basalt realistically.
          vec3 linAlb = pow(max(triAlb, vec3(0.0)), vec3(2.2));
          diffuseColor.rgb *= linAlb * rockAo * mix(1.0, 0.36, wetness) * 1.45;
          `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float baseRough = clamp(triArm.g, 0.32, 0.94);
          float distFade = 1.0 - smoothstep(14.0, 62.0, length(cameraPosition - vTriPos));
          roughnessFactor = mix(baseRough, mix(0.36, 0.12, distFade), wetness);
          // Micro-puddles turn almost mirror-smooth on flat stone depressions.
          roughnessFactor = mix(roughnessFactor, 0.06, puddle * 0.85 * distFade);
          `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float nFade = mix(0.45, 1.0, 1.0 - smoothstep(10.0, 48.0, length(cameraPosition - vTriPos)));
          vec3 worldN = triNormalWorld(uNrmMap, triP, normalize(vTriNorm), triW, ${opts.normalStrength.toFixed(2)} * nFade * (1.0 - puddle * 0.75));
          normal = normalize(mat3(viewMatrix) * worldN);
          `,
        )
        .replace(
          '#include <opaque_fragment>',
          `// Warm pale alabaster bounce from the concrete portal light-slit across wet inward rock facets.
          vec3 toPortal = vec3(${PORTAL_X.toFixed(2)}, ${PORTAL_LIGHT_Y.toFixed(2)}, ${PORTAL_Z.toFixed(2)}) - vTriPos;
          float pDist = length(toPortal);
          vec3 pDir = toPortal / max(pDist, 0.01);
          float pFace = max(dot(vTriNorm, pDir), 0.0);
          float pFall = 1.0 / (1.0 + pDist * pDist * 0.0085);
          vec3 pWarm = vec3(1.0, 0.78, 0.56) * uPortalGain;
          outgoingLight += pWarm * pFall * 0.42 * pFace * diffuseColor.rgb;

          // Wet capillary meniscus rim right where shallow water laps the volcanic rock.
          float meniscus = 1.0 - smoothstep(0.0, 0.028 + fwidth(vTriPos.y), abs(vTriPos.y));
          outgoingLight += vec3(0.22, 0.28, 0.34) * meniscus * (0.28 + 0.55 * max(vTriNorm.y, 0.1));
          #include <opaque_fragment>`,
        );
  };
  return { material, uniforms };
}

/**
 * High-resolution organically sculpted coastal volcanic basalt outcrop (96x96 grid, ~18k tris).
 * Features a naturally worn, strictly level central basalt saddle at exact y = TERRACE_Y so
 * Elias's boots plant solidly with zero air gap, surrounded by eroded rock steps, crevices,
 * fissures, and natural jagged volcanic edges descending beneath y = 0.
 */
function createOrganicOutcropGeometry(mobile: boolean): THREE.BufferGeometry {
  const seg = mobile ? 68 : 96;
  const radius = 2.65;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');

  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i);
    const lz = p.getZ(i);

    // Organic irregular volcanic island footprint (warped polar radius, never circular or hexagonal).
    const ang = Math.atan2(lz, lx);
    const radialWarp =
      1.0 +
      0.18 * Math.sin(ang * 2.0 + 0.7) +
      0.13 * Math.cos(ang * 3.0 - 1.1) +
      0.09 * Math.sin(ang * 5.0 + 0.4) +
      (fbm2(lx * 0.85 + 4.1, lz * 0.85 + 7.3, 3) - 0.5) * 0.28;
    const r = Math.hypot(lx * 0.92, lz * 1.08) / radialWarp;

    // Strictly level weathered standing saddle within r < 0.78 m around the boot footprint.
    const saddle = 1.0 - THREE.MathUtils.smoothstep(r, 0.62, 1.05);
    // Natural stepped geological lava-flow terraces & rocky ledges outside the boot saddle.
    const shelfMask = 1.0 - THREE.MathUtils.smoothstep(r, 1.15, 2.25);
    const crag = ridged2(lx * 1.45 + 3.2, lz * 1.45 + 9.7, 5);
    const detail = (fbm2(lx * 3.6 + 11.4, lz * 3.6 + 2.8, 4) - 0.5) * 0.14;
    const strata = Math.floor((crag * 0.7 + shelfMask * 0.8) * 5.5) / 5.5;

    let h =
      TERRACE_Y * saddle +
      (1.0 - saddle) *
        (shelfMask * (0.04 + 0.24 * strata + 0.16 * crag + detail) - (1.0 - shelfMask) * 0.55);

    // Carve subtle fractured rock ledges dipping cleanly below y = 0 at outer shoreline.
    if (r > 2.22) h = -0.58;
    p.setY(i, h);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Weathered jagged volcanic shoreline boulder / cobble (high-subdivision displaced icosahedron).
 */
function createBoulderGeometry(mobile: boolean, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, mobile ? 2 : 3);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const r1 = ridged2(x * 1.45 + seed, z * 1.45 + y * 1.1 + seed * 1.7, 4);
    const f1 = fbm2(x * 2.8 - seed, y * 2.8 + z * 1.9, 4) - 0.5;
    const flatTop = y > 0.32 ? 1 - (y - 0.32) * 0.36 : 1;
    const k = 0.78 + 0.32 * r1 + 0.16 * f1;
    p.setXYZ(i, x * k * 1.18, y * k * 0.64 * flatTop, z * k * 0.96);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-density fractured coastal volcanic sea-cliff massif (108x54 grid per massif):
 * sharp stratified ridges, deep gullies, rocky shelves, and natural coastal headlands
 * flanking the channel (leaving the central sightline through the portal to the church clear).
 */
function createSeaCliffGeometry(mobile: boolean, seed: number): THREE.BufferGeometry {
  const segX = mobile ? 64 : 108;
  const segZ = mobile ? 32 : 54;
  const geo = new THREE.PlaneGeometry(1, 1, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); // -0.5..0.5
    const z = p.getZ(i);
    const nx = x * 2;
    const nz = z * 2;

    const wx = nx + (fbm2(nx * 2.4 + seed, nz * 2.4, 3) - 0.5) * 0.34;
    const wz = nz + (fbm2(nx * 2.4, nz * 2.4 + seed * 1.9, 3) - 0.5) * 0.3;
    const rad = Math.hypot(wx * 0.88, wz * 1.12);
    const mask = Math.pow(Math.max(0, 1 - rad * rad), 1.05);

    // Multi-tier weathered volcanic cliff profile: organic eroded coastal ridges (zero artificial needle spikes).
    const ridgeA = ridged2(nx * 2.2 + seed * 2.1, nz * 1.9 + seed * 1.4, 5);
    const ridgeB = fbm2(nx * 5.2 - seed, nz * 4.8 + seed * 3.1, 4);
    const spine =
      0.64 * Math.exp(-Math.pow((wx + 0.28) / 0.42, 2)) +
      0.52 * Math.exp(-Math.pow((wx - 0.26) / 0.36, 2)) -
      0.22 * Math.exp(-Math.pow((wx - 0.02) / 0.16, 2));

    let h = mask * (0.24 + spine * 0.86) * (0.42 + 0.68 * ridgeA + 0.24 * ridgeB);
    // Natural stepped basalt strata benches.
    h += mask * Math.sin(h * 18.0 + ridgeA * 3.2) * 0.018;
    const y = rad > 0.96 ? -0.55 : h - 0.08;
    p.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface CoastalTerrain {
  group: THREE.Group;
  update(time: number, portalGain: number): void;
  dispose(): void;
}

export function createCoastalTerrain(
  basaltPbr: PbrSet,
  cliffPbr: PbrSet,
  mobile: boolean,
): CoastalTerrain {
  const group = new THREE.Group();
  group.name = 'coastal-terrain';

  const basaltMat = createTriplanarRockMaterial(basaltPbr, {
    scale: 0.62,
    normalStrength: 1.55,
    wetHeight: 0.26,
    cacheKey: 'neon-r2-triplanar-basalt',
    tint: 0xd2d9e2,
  });

  const cliffMat = createTriplanarRockMaterial(cliffPbr, {
    scale: 0.22,
    normalStrength: 1.85,
    wetHeight: 0.42,
    cacheKey: 'neon-r2-triplanar-cliff',
    tint: 0xc2cbd6,
  });

  // 1. Primary weathered volcanic basalt outcrop where Elias stands (flat saddle at exact TERRACE_Y).
  const outcropGeo = createOrganicOutcropGeometry(mobile);
  const outcropMesh = new THREE.Mesh(outcropGeo, basaltMat.material);
  outcropMesh.position.set(TERRACE_X, 0, TERRACE_Z);
  outcropMesh.receiveShadow = true;
  outcropMesh.castShadow = true;
  group.add(outcropMesh);

  // 2. Organic weathered volcanic shoreline boulders & scree rocks hugging the tidal edge.
  const boulderGeoA = createBoulderGeometry(mobile, 2.3);
  const boulderGeoB = createBoulderGeometry(mobile, 7.9);
  const rand = mulberry(20261227);
  const boulders: {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    ry: number;
    rx: number;
    rz: number;
    alt: boolean;
  }[] = [];

  // Cluster natural weathered rocks along the outcrop shoreline (outside the standing saddle!).
  const shoreCount = mobile ? 14 : 22;
  for (let i = 0; i < shoreCount; i++) {
    const ang = (i / shoreCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const rad = 1.48 + rand() * 0.95;
    const bx = TERRACE_X + Math.cos(ang) * rad * 1.05;
    const bz = TERRACE_Z + Math.sin(ang) * rad * 0.92;
    // Keep the foreground-south edge clean so nothing creeps down behind the right copy column.
    if (bz > TERRACE_Z + 1.45) continue;
    const sc = 0.22 + rand() * 0.36;
    boulders.push({
      x: bx,
      y: -0.02 + rand() * 0.14,
      z: bz,
      sx: sc * (0.9 + rand() * 0.5),
      sy: sc * (0.45 + rand() * 0.45),
      sz: sc * (0.85 + rand() * 0.45),
      ry: rand() * Math.PI * 2,
      rx: (rand() - 0.5) * 0.28,
      rz: (rand() - 0.5) * 0.28,
      alt: i % 2 === 0,
    });
  }

  // Low weathered sea-stack reef emerging on the far-left midground (well above the headline!).
  const leftReef: readonly [number, number, number, number, number][] = [
    [-7.6, 0.24, -10.4, 1.35, 0.72],
    [-8.8, 0.12, -9.6, 0.92, 0.48],
    [-6.6, 0.08, -11.3, 0.78, 0.36],
    [-9.4, 0.42, -11.8, 1.65, 0.95],
    [-6.1, 0.04, -9.8, 0.46, 0.24],
  ];
  for (const [x, y, z, s, sy] of leftReef) {
    boulders.push({
      x,
      y,
      z,
      sx: s,
      sy,
      sz: s * 0.84,
      ry: rand() * Math.PI * 2,
      rx: (rand() - 0.5) * 0.16,
      rz: (rand() - 0.5) * 0.16,
      alt: rand() > 0.5,
    });
  }

  const dummy = new THREE.Object3D();
  const groupA = boulders.filter((b) => !b.alt);
  const groupB = boulders.filter((b) => b.alt);
  const meshA = new THREE.InstancedMesh(boulderGeoA, basaltMat.material, groupA.length);
  const meshB = new THREE.InstancedMesh(boulderGeoB, basaltMat.material, groupB.length);
  meshA.castShadow = true;
  meshA.receiveShadow = true;
  meshB.castShadow = true;
  meshB.receiveShadow = true;
  groupA.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(b.rx, b.ry, b.rz);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    meshA.setMatrixAt(i, dummy.matrix);
  });
  groupB.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(b.rx, b.ry, b.rz);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    meshB.setMatrixAt(i, dummy.matrix);
  });
  meshA.instanceMatrix.needsUpdate = true;
  meshB.instanceMatrix.needsUpdate = true;
  group.add(meshA, meshB);

  // 3. High-resolution fractured volcanic coastal cliffs flanking left and right of the tidal channel.
  const cliffGeoA = createSeaCliffGeometry(mobile, 1.9);
  const cliffGeoB = createSeaCliffGeometry(mobile, 7.3);

  const addCliff = (
    geo: THREE.BufferGeometry,
    x: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry: number,
  ) => {
    const m = new THREE.Mesh(geo, cliffMat.material);
    m.position.set(x, -0.06, z);
    m.rotation.y = ry;
    m.scale.set(sx, sy, sz);
    group.add(m);
  };

  // Left dramatic coastal headland cradling the western side of the tidal channel.
  addCliff(cliffGeoA, -18.5, -24.0, 26, 8.6, 17, 0.34);
  addCliff(cliffGeoB, -33.0, -44.0, 42, 12.2, 26, -0.14);
  // Right distant coastal promontory behind Elias, dissolved partially in sea mist.
  addCliff(cliffGeoB, 23.5, -34.0, 32, 7.8, 21, -0.32);
  addCliff(cliffGeoA, 38.0, -56.0, 48, 10.6, 28, 0.18);

  return {
    group,
    update(time, portalGain) {
      basaltMat.uniforms.uTime.value = time;
      basaltMat.uniforms.uPortalGain.value = portalGain;
      cliffMat.uniforms.uTime.value = time;
      cliffMat.uniforms.uPortalGain.value = portalGain;
    },
    dispose() {
      outcropGeo.dispose();
      boulderGeoA.dispose();
      boulderGeoB.dispose();
      cliffGeoA.dispose();
      cliffGeoB.dispose();
      basaltMat.material.dispose();
      cliffMat.material.dispose();
    },
  };
}
