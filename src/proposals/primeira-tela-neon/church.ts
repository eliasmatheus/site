/**
 * Threshold of Stop 01 (What stands / structural concrete church): strictly NO bell tower,
 * faithful to Elias's real structural design (src/proposals/unified/stages/church-plan.ts:
 * six gabled reinforced-concrete portal frames, pad footings on dark bearing rock, dash-dot
 * setting-out axes). Hidden in mist on frame 0 and emerging cleanly once the visitor crosses
 * through the luminous architectural ring.
 */
import * as THREE from 'three';
import { CHURCH_X, CHURCH_Z1 } from './constants';

const HALF = 7.0;
const ROCK = 0.2;
const GROUND = 0.9;
const KNEE = GROUND + 10.0;
const PITCH = 0.3;
const RIDGE = KNEE + HALF * PITCH;
const RING_BEAM = GROUND + 5.5;
const FRAMES = [0, -6, -12, -18, -24, -30].map((dz) => CHURCH_Z1 + dz);

const AXIS_VERTEX = /* glsl */ `
attribute float aDist;
varying float vDist;
void main() {
  vDist = aDist;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const AXIS_FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying float vDist;
void main() {
  // Architectural dash-dot setting-out line (2 m period).
  float k = mod(vDist, 2.0);
  float on = step(k, 1.28) + step(1.52, k) * step(k, 1.68);
  if (on < 0.5) discard;
  gl_FragColor = vec4(0.68, 0.88, 1.15, uOpacity * 0.85);
}`;

export interface ChurchThreshold {
  group: THREE.Group;
  update(reveal: number): void;
  dispose(): void;
}

export function createChurchThreshold(): ChurchThreshold {
  const group = new THREE.Group();
  group.name = 'church-threshold';
  group.visible = false;

  // 1. Dark bearing rock plateau just above the calm tidal mirror.
  const plateauGeo = new THREE.BoxGeometry(22, 0.5, 42);
  const plateauMat = new THREE.MeshStandardMaterial({
    color: 0x1a2029,
    roughness: 0.78,
    metalness: 0.05,
    transparent: true,
    opacity: 0,
  });
  const plateau = new THREE.Mesh(plateauGeo, plateauMat);
  plateau.position.set(CHURCH_X, ROCK - 0.25, CHURCH_Z1 - 15);
  group.add(plateau);

  // 2. Six gabled reinforced-concrete portal frames (NO bell tower) as one instanced mesh.
  interface BeamSpec {
    a: readonly [number, number, number];
    b: readonly [number, number, number];
    w: number;
    d: number;
  }
  const beams: BeamSpec[] = [];
  const xL = CHURCH_X - HALF;
  const xR = CHURCH_X + HALF;
  const zFirst = FRAMES[0] ?? CHURCH_Z1;
  const zLast = FRAMES[FRAMES.length - 1] ?? CHURCH_Z1 - 30;

  for (const [idx, z] of FRAMES.entries()) {
    // Left & right portal columns.
    beams.push({ a: [xL, ROCK, z], b: [xL, KNEE + 0.3, z], w: 0.6, d: 0.25 });
    beams.push({ a: [xR, ROCK, z], b: [xR, KNEE + 0.3, z], w: 0.6, d: 0.25 });
    // Gabled rafters meeting cleanly at the central ridge (30% pitch).
    beams.push({ a: [xL, KNEE, z], b: [CHURCH_X, RIDGE, z], w: 0.6, d: 0.25 });
    beams.push({ a: [xR, KNEE, z], b: [CHURCH_X, RIDGE, z], w: 0.6, d: 0.25 });
    // Facade door jamb columns on Axis 1 (wide clear entry doorway).
    if (idx === 0) {
      const doorHalf = 2.4;
      const doorTop = KNEE + (HALF - doorHalf) * PITCH;
      beams.push({
        a: [CHURCH_X - doorHalf, ROCK, z],
        b: [CHURCH_X - doorHalf, doorTop, z],
        w: 0.22,
        d: 0.4,
      });
      beams.push({
        a: [CHURCH_X + doorHalf, ROCK, z],
        b: [CHURCH_X + doorHalf, doorTop, z],
        w: 0.22,
        d: 0.4,
      });
    }
  }
  // Eaves beams, ring beams (+5.50 lintel height), and ridge purlin along the nave.
  beams.push({ a: [xL, KNEE - 0.25, zFirst], b: [xL, KNEE - 0.25, zLast], w: 0.2, d: 0.5 });
  beams.push({ a: [xR, KNEE - 0.25, zFirst], b: [xR, KNEE - 0.25, zLast], w: 0.2, d: 0.5 });
  beams.push({ a: [xL, RING_BEAM - 0.2, zFirst], b: [xL, RING_BEAM - 0.2, zLast], w: 0.2, d: 0.4 });
  beams.push({ a: [xR, RING_BEAM - 0.2, zFirst], b: [xR, RING_BEAM - 0.2, zLast], w: 0.2, d: 0.4 });
  beams.push({ a: [xL, RING_BEAM, zFirst], b: [xR, RING_BEAM, zFirst], w: 0.22, d: 0.5 });
  beams.push({
    a: [CHURCH_X, RIDGE + 0.35, zFirst],
    b: [CHURCH_X, RIDGE + 0.35, zLast],
    w: 0.16,
    d: 0.3,
  });

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x8795a3,
    roughness: 0.82,
    metalness: 0.04,
    transparent: true,
    opacity: 0,
  });
  const frameMesh = new THREE.InstancedMesh(boxGeo, concreteMat, beams.length);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);

  beams.forEach((bm, i) => {
    a.set(...bm.a);
    b.set(...bm.b);
    dir.subVectors(b, a);
    const len = dir.length();
    q.setFromUnitVectors(Y, dir.normalize());
    mid.addVectors(a, b).multiplyScalar(0.5);
    sc.set(bm.w, len, bm.d);
    m.compose(mid, q, sc);
    frameMesh.setMatrixAt(i, m);
  });
  frameMesh.instanceMatrix.needsUpdate = true;
  group.add(frameMesh);

  // 3. Structural wireframe arrises (drawing emerging before solid concrete).
  const edgesPos: number[] = [];
  const baseEdges = new THREE.EdgesGeometry(boxGeo, 20).getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < beams.length; i++) {
    frameMesh.getMatrixAt(i, m);
    for (let j = 0; j < baseEdges.count; j++) {
      v.fromBufferAttribute(baseEdges, j).applyMatrix4(m);
      edgesPos.push(v.x, v.y, v.z);
    }
  }
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgesPos, 3));
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x7cb8e8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wireframe = new THREE.LineSegments(edgeGeo, edgeMat);
  group.add(wireframe);

  // 4. Dash-dot structural setting-out axes on the bearing plateau.
  const axisPos: number[] = [];
  const axisDist: number[] = [];
  const pushAxis = (
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
  ) => {
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    axisPos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
    axisDist.push(0, len);
  };
  const gy = ROCK + 0.04;
  pushAxis([xL, gy, zFirst + 4], [xL, gy, zLast - 3]);
  pushAxis([xR, gy, zFirst + 4], [xR, gy, zLast - 3]);
  pushAxis([CHURCH_X - 2.4, gy, zFirst + 4], [CHURCH_X - 2.4, gy, zLast - 3]);
  pushAxis([CHURCH_X + 2.4, gy, zFirst + 4], [CHURCH_X + 2.4, gy, zLast - 3]);
  for (const z of FRAMES) pushAxis([xL - 3, gy, z], [xR + 3, gy, z]);

  const axisGeo = new THREE.BufferGeometry();
  axisGeo.setAttribute('position', new THREE.Float32BufferAttribute(axisPos, 3));
  axisGeo.setAttribute('aDist', new THREE.Float32BufferAttribute(axisDist, 1));
  const axisUniforms = { uOpacity: { value: 0 } };
  const axisMat = new THREE.ShaderMaterial({
    vertexShader: AXIS_VERTEX,
    fragmentShader: AXIS_FRAGMENT,
    uniforms: axisUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const axes = new THREE.LineSegments(axisGeo, axisMat);
  group.add(axes);

  return {
    group,
    update(reveal) {
      group.visible = reveal > 0.005;
      if (!group.visible) return;
      const linesOn = THREE.MathUtils.smoothstep(reveal, 0.02, 0.42);
      const solidOn = THREE.MathUtils.smoothstep(reveal, 0.25, 0.92);
      axisUniforms.uOpacity.value = linesOn;
      edgeMat.opacity = linesOn * (0.85 - 0.35 * solidOn);
      concreteMat.opacity = solidOn;
      plateauMat.opacity = THREE.MathUtils.smoothstep(reveal, 0.08, 0.65);
    },
    dispose() {
      plateauGeo.dispose();
      plateauMat.dispose();
      boxGeo.dispose();
      concreteMat.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      axisGeo.dispose();
      axisMat.dispose();
    },
  };
}
