/**
 * Sculpted columnar volcanic basalt terrace (with a strictly level bearing slab at TERRACE_Y so
 * both boots plant with zero air gap) and angular, fractured volcanic coastal ridges framing the
 * horizon (keeping the central sightline through the ring to the church completely open).
 * Distance-filtered rock micro-grain prevents specular aliasing on both stone and cliffs.
 */
import * as THREE from 'three';
import { RING_X, RING_Y, RING_Z, TERRACE_X, TERRACE_Y, TERRACE_Z } from './constants';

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

/** Ridged multifractal height function for authentic fractured volcanic mountain silhouettes. */
function ridgedFbm(x: number, y: number): number {
  let sum = 0;
  let amp = 0.56;
  let freq = 1.0;
  let weight = 1.0;
  for (let i = 0; i < 4; i++) {
    let n = 1.0 - Math.abs(noise2(x * freq, y * freq) * 2.0 - 1.0);
    n = n * n * weight;
    weight = Math.min(1.0, Math.max(0.25, n * 1.7));
    sum += n * amp;
    freq *= 2.15;
    amp *= 0.48;
  }
  return sum;
}

/** Procedural volcanic basalt material with anti-aliased bump, capillary wetness, and warm ring bounce. */
function createBasaltMaterial(): {
  material: THREE.MeshStandardMaterial;
  uniforms: { uTime: THREE.IUniform<number>; uRingGain: THREE.IUniform<number> };
} {
  const uniforms = {
    uTime: { value: 0 },
    uRingGain: { value: 1 },
  };
  const material = new THREE.MeshStandardMaterial({
    color: 0x1b212a,
    roughness: 0.72,
    metalness: 0.06,
  });
  material.customProgramCacheKey = () => 'neon-columnar-basalt-v2';
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = uniforms.uTime;
    shader.uniforms['uRingGain'] = uniforms.uRingGain;
    shader.vertexShader =
      'varying vec3 vWorldPos;\nvarying vec3 vWorldN;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wpBasalt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpBasalt = instanceMatrix * wpBasalt;
        #endif
        vWorldPos = (modelMatrix * wpBasalt).xyz;
        vec3 wnBasalt = objectNormal;
        #ifdef USE_INSTANCING
          wnBasalt = mat3(instanceMatrix) * wnBasalt;
        #endif
        vWorldN = normalize(mat3(modelMatrix) * wnBasalt);`,
      );
    shader.fragmentShader =
      `varying vec3 vWorldPos;
      varying vec3 vWorldN;
      uniform float uTime;
      uniform float uRingGain;
      float bHash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float bNoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        vec3 u = vec3(1.0, 0.0, 0.0);
        return mix(
          mix(mix(bHash(i), bHash(i + u.xyy), f.x), mix(bHash(i + u.yxy), bHash(i + u.xxy), f.x), f.y),
          mix(mix(bHash(i + u.yyx), bHash(i + u.xyx), f.x), mix(bHash(i + u.yxx), bHash(i + 1.0), f.x), f.y),
          f.z
        );
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float camDist = length(cameraPosition - vWorldPos);
          // Filter high-frequency rock grain cleanly with distance so zero pixel glitter appears.
          float nearDetail = 1.0 - smoothstep(4.0, 22.0, camDist);
          float midDetail = 1.0 - smoothstep(14.0, 56.0, camDist);

          float strata = bNoise(vWorldPos * vec3(1.1, 2.4, 1.1));
          float grain = bNoise(vWorldPos * 5.2 + strata * 1.1) * midDetail;
          float fine = bNoise(vWorldPos * 14.0) * nearDetail;
          float bump = strata * 0.56 + grain * 0.30 + fine * 0.14;

          vec3 dpx = dFdx(-vViewPosition);
          vec3 dpy = dFdy(-vViewPosition);
          vec3 rx = cross(dpy, normal);
          vec3 ry = cross(normal, dpx);
          float det = dot(dpx, rx);
          vec3 grad = rx * dFdx(bump) + ry * dFdy(bump);
          float topMask = smoothstep(0.76, 0.96, vWorldN.y);
          float bumpGain = mix(0.036, 0.014, topMask) * (0.28 + 0.72 * midDetail);
          normal = normalize(max(1e-9, abs(det)) * normal - bumpGain * sign(det) * grad);

          // Capillary wetness rising from y = 0 + subtle dark damp sheen on the flat terrace.
          float tideLap = 0.012 * sin(uTime * 0.8 + vWorldPos.x * 0.9 - vWorldPos.z * 0.7);
          float waterline = vWorldPos.y - tideLap - 0.025 * strata;
          float wetBand = 1.0 - smoothstep(0.02, 0.32 + 0.06 * strata, waterline);
          float dampTop = topMask * smoothstep(0.42, 0.74, strata) * (1.0 - smoothstep(0.28, 0.55, vWorldPos.y));
          float wetness = clamp(max(wetBand, dampTop * 0.75), 0.0, 1.0);

          diffuseColor.rgb *= (0.42 + 0.82 * strata + 0.24 * grain) * (1.0 - 0.52 * wetness);
          // Keep distant ridges matte volcanic rock (roughness >= 0.62) so they never sparkle.
          float dryRough = mix(0.84, clamp(0.76 - 0.18 * grain, 0.52, 0.84), nearDetail);
          roughnessFactor = mix(dryRough, mix(0.46, 0.26, nearDetail), wetness);
          `,
        )
        .replace(
          '#include <opaque_fragment>',
          `// Restrained architectural ring bounce across inward-facing wet basalt ridges.
          vec3 toRing = vec3(${RING_X.toFixed(2)}, ${RING_Y.toFixed(2)}, ${RING_Z.toFixed(2)}) - vWorldPos;
          float rDist = length(toRing);
          vec3 rDir = toRing / max(rDist, 0.01);
          float rFace = max(dot(vWorldN, rDir), 0.0);
          float rFall = 1.0 / (1.0 + rDist * rDist * 0.0095);
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          vec3 halfV = normalize(rDir + vDir);
          float nearSpec = 1.0 - smoothstep(4.5, 22.0, length(cameraPosition - vWorldPos));
          float rSpec = pow(max(dot(vWorldN, halfV), 0.0), 28.0) * nearSpec * 0.18;
          vec3 ringWarm = vec3(1.0, 0.48, 0.22) * uRingGain;
          outgoingLight += ringWarm * rFall * (0.48 * rFace * diffuseColor.rgb + rSpec);

          // Subtle wet rim along y = 0 waterline.
          float meniscus = 1.0 - smoothstep(0.0, 0.032 + fwidth(vWorldPos.y), abs(vWorldPos.y));
          outgoingLight += vec3(0.16, 0.21, 0.27) * meniscus * (0.3 + 0.5 * max(vWorldN.y, 0.15));
          #include <opaque_fragment>`,
        );
  };
  return { material, uniforms };
}

/**
 * Beveled hexagonal volcanic basalt prism with a strictly level top face at y = 0.
 */
function createHexColumnGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a);
    const y = Math.sin(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.0,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const maxY = geo.boundingBox?.max.y ?? 1;
  geo.translate(0, -maxY, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Fractured, asymmetric volcanic coastal cliff massif (inspired by eroded obsidian ridges in
 * reference/art/Pasted image11.png): sharp ridged crestlines, vertical basalt gullies, and
 * stepped shoulders descending organically beneath the waterline.
 */
function createCraggyRidgeGeometry(mobile: boolean, seed: number): THREE.BufferGeometry {
  const segX = mobile ? 34 : 52;
  const segZ = mobile ? 18 : 28;
  const geo = new THREE.PlaneGeometry(1, 1, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); // -0.5..0.5
    const z = p.getZ(i);
    const nx = x * 2;
    const nz = z * 2;

    // Asymmetric rocky ridge envelope (never a smooth symmetrical dome).
    const warpX = nx + (noise2(nx * 2.2 + seed, nz * 2.2) - 0.5) * 0.32;
    const warpZ = nz + (noise2(nx * 2.2, nz * 2.2 + seed * 1.7) - 0.5) * 0.28;
    const radial = Math.hypot(warpX * 0.9, warpZ * 1.12);
    const footMask = Math.pow(Math.max(0, 1 - radial * radial), 1.15);

    // Multi-peak broken ridge silhouette: two offset shoulders + central ravine cleft.
    const spine =
      0.58 * Math.exp(-Math.pow((warpX + 0.24) / 0.42, 2)) +
      0.46 * Math.exp(-Math.pow((warpX - 0.3) / 0.34, 2)) -
      0.22 * Math.exp(-Math.pow((warpX - 0.02) / 0.14, 2));

    const crag = ridgedFbm(nx * 2.8 + seed * 3.1, nz * 2.4 + seed * 1.9);
    const cliffFace = Math.pow(Math.max(0, crag), 1.15);
    let h = footMask * (0.28 + spine * 0.85) * (0.45 + 0.95 * cliffFace);
    // Subtle fractured geological ledges.
    h += footMask * Math.sin(h * 19.0 + crag * 3.0) * 0.018;

    const y = radial > 0.95 ? -0.45 : h - 0.06;
    p.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface BasaltTerrace {
  group: THREE.Group;
  update(time: number, ringGain: number): void;
  dispose(): void;
}

export function createBasaltTerrace(mobile: boolean): BasaltTerrace {
  const group = new THREE.Group();
  group.name = 'basalt-terrace';

  const { material, uniforms } = createBasaltMaterial();
  const hexGeo = createHexColumnGeometry();
  const ridgeGeoA = createCraggyRidgeGeometry(mobile, 1.7);
  const ridgeGeoB = createCraggyRidgeGeometry(mobile, 6.4);
  const rand = mulberry(20261226);

  // 1. Primary bearing slab under the astronaut (strictly flat top at exact TERRACE_Y = 0.24 m),
  // surrounded by clean stepped dark basalt prisms (every emergent step >= 0.05 m; no flat grey
  // polygons skimming y = 0).
  const columns: {
    x: number;
    y: number;
    z: number;
    rx: number;
    rz: number;
    h: number;
    ry: number;
    tiltX: number;
    tiltZ: number;
  }[] = [
    // Level architectural standing monoliths (zero tilt, exact TERRACE_Y).
    {
      x: TERRACE_X,
      y: TERRACE_Y,
      z: TERRACE_Z,
      rx: 1.08,
      rz: 0.98,
      h: 1.1,
      ry: 0.16,
      tiltX: 0,
      tiltZ: 0,
    },
    {
      x: TERRACE_X - 0.64,
      y: TERRACE_Y,
      z: TERRACE_Z - 0.16,
      rx: 0.56,
      rz: 0.54,
      h: 1.0,
      ry: 0.42,
      tiltX: 0,
      tiltZ: 0,
    },
    {
      x: TERRACE_X + 0.68,
      y: TERRACE_Y,
      z: TERRACE_Z + 0.14,
      rx: 0.58,
      rz: 0.54,
      h: 1.0,
      ry: -0.22,
      tiltX: 0,
      tiltZ: 0,
    },
    {
      x: TERRACE_X + 0.08,
      y: TERRACE_Y - 0.002,
      z: TERRACE_Z + 0.56,
      rx: 0.62,
      rz: 0.48,
      h: 0.95,
      ry: 0.52,
      tiltX: 0,
      tiltZ: 0,
    },
  ];

  // Outer stepped columnar basalt skirt cleanly stepping down toward y = 0 (always >= 0.055 m).
  const ringSpecs: readonly [number, number, number, number, number][] = [
    // [count, rMin, rMax, hMin, hMax]
    [10, 1.04, 1.38, 0.11, 0.18],
    [13, 1.36, 1.82, 0.055, 0.11],
  ];
  for (const [count, rMin, rMax, hMin, hMax] of ringSpecs) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const rad = rMin + rand() * (rMax - rMin);
      const sx = 0.28 + rand() * 0.26;
      const sz = sx * (0.82 + rand() * 0.28);
      const topY = hMin + rand() * (hMax - hMin);
      columns.push({
        x: TERRACE_X + Math.cos(ang) * rad,
        y: topY,
        z: TERRACE_Z + Math.sin(ang) * rad * 0.88,
        rx: sx,
        rz: sz,
        h: 0.9,
        ry: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.04,
        tiltZ: (rand() - 0.5) * 0.04,
      });
    }
  }

  // Quiet low basalt reef shelf on the far-left midground (balances the composition subtly).
  const leftStones: readonly [number, number, number, number][] = [
    [-6.1, 0.085, -6.2, 0.46],
    [-6.75, 0.055, -5.7, 0.38],
    [-5.65, 0.05, -6.75, 0.34],
    [-7.05, 0.11, -6.9, 0.54],
    [-7.65, 0.06, -6.4, 0.42],
  ];
  for (const [x, topY, z, r] of leftStones) {
    columns.push({
      x,
      y: topY,
      z,
      rx: r,
      rz: r * 0.86,
      h: 0.8,
      ry: rand() * Math.PI,
      tiltX: (rand() - 0.5) * 0.07,
      tiltZ: (rand() - 0.5) * 0.07,
    });
  }

  const colMesh = new THREE.InstancedMesh(hexGeo, material, columns.length);
  colMesh.receiveShadow = true;
  colMesh.castShadow = true;
  const dummy = new THREE.Object3D();
  columns.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(c.tiltX, c.ry, c.tiltZ);
    dummy.scale.set(c.rx, c.h, c.rz);
    dummy.updateMatrix();
    colMesh.setMatrixAt(i, dummy.matrix);
  });
  colMesh.instanceMatrix.needsUpdate = true;
  group.add(colMesh);

  // 2. Monumental fractured volcanic ridges flanking the left & right horizon (keeping the center
  // sightline through the luminous ring to the church open and unobstructed!).
  const placeRidge = (
    geo: THREE.BufferGeometry,
    x: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry: number,
  ) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, -0.06, z);
    mesh.rotation.y = ry;
    mesh.scale.set(sx, sy, sz);
    group.add(mesh);
  };

  // Left coastal volcanic headland rising organically outside the ring's left pier.
  placeRidge(ridgeGeoA, -18.5, -24.5, 25, 6.2, 16, 0.28);
  placeRidge(ridgeGeoB, -30.5, -42.0, 36, 9.2, 22, -0.18);
  // Right far headland well behind Elias, low and atmospheric.
  placeRidge(ridgeGeoB, 22.5, -32.0, 30, 5.8, 19, -0.34);
  placeRidge(ridgeGeoA, 34.0, -52.0, 42, 7.6, 24, 0.2);

  return {
    group,
    update(time, ringGain) {
      uniforms.uTime.value = time;
      uniforms.uRingGain.value = ringGain;
    },
    dispose() {
      hexGeo.dispose();
      ridgeGeoA.dispose();
      ridgeGeoB.dispose();
      material.dispose();
    },
  };
}
