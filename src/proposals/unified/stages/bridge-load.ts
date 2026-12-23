/**
 * The load's way on the bridge: from where a person stands on the deck to the rock, in the same
 * light as the church's (stages/church-load.ts, createLoadLine: the same orange core and the same
 * pulse, a little narrower on screen for the thinner steel), with a brief glow at each joint it passes. Inside the arch's
 * span it runs across the deck (or along the cross beam under the glass, in Inside / Outside) to
 * the east edge, along it to the nearest hanger, up the copper, along the arch to its nearer foot
 * and down the pier. On the approaches it goes along the edge to the nearest pier and down.
 *
 * Owner: Opus (terço do meio, código). The line is the church's (createLoadLine); only the path
 * is new.
 */
import * as THREE from 'three';
import { archY, BRIDGE } from '../flight/route';
import { createLoadLine, type LoadSegment } from './church-load';
import { archX, BEAMS, deckPoint, HANGERS, PIERS } from './bridge';

/** The longest piece of line; longer members are cut so the light runs at one speed. */
const PIECE = 3.6;
const MAX = 96;
const MAX_JOINTS = 12;

export interface BridgeLoad {
  object: THREE.Group;
  /** Lights the way from deck point (z, r). `inside`: through the cross beam under the glass. */
  show(z: number, r: number, inside: boolean): void;
  /** Each frame: how lit (0 to 1); returns true the frame the light reaches the rock. */
  update(dt: number, time: number, on: number, reduced: boolean): boolean;
  /** How far along the way the light is (0 to 1). */
  readonly progress: number;
}

function nearest(list: readonly number[], z: number): number {
  let best = list[0] ?? z;
  for (const v of list) if (Math.abs(v - z) < Math.abs(best - z)) best = v;
  return best;
}

export function createBridgeLoad(): BridgeLoad {
  const object = new THREE.Group();
  const uniforms = { uLoadOn: { value: 0 }, uLoadFill: { value: 0 }, uTime: { value: 0 } };
  // Thinner pieces than the church's concrete: the line rides on the faces of the steel, so it
  // needs less cover to show through.
  const line = createLoadLine(MAX, uniforms, { cover: 0.3, width: 0.013 });
  object.add(line.mesh);
  const segments: LoadSegment[] = [];
  const loads = new Float32Array(MAX);

  // The joints: a brief flare as the light passes, then a small steady point.
  const jointPos = new Float32Array(MAX_JOINTS * 3);
  const jointStep = new Float32Array(MAX_JOINTS);
  const jg = new THREE.BufferGeometry();
  jg.setAttribute('position', new THREE.BufferAttribute(jointPos, 3));
  jg.setAttribute('aStep', new THREE.BufferAttribute(jointStep, 1));
  const ju = { uFill: uniforms.uLoadFill, uOn: uniforms.uLoadOn, uPx: { value: 1 } };
  const joints = new THREE.Points(
    jg,
    new THREE.ShaderMaterial({
      uniforms: ju,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aStep;
        uniform float uFill, uPx;
        varying float vGlow;
        void main() {
          float since = uFill - aStep;
          vGlow = aStep < 0.5 || since < 0.0 ? 0.0 : 0.35 + 1.6 * exp(-since * 1.4);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (10.0 + 26.0 * exp(-max(since, 0.0) * 1.4));
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOn;
        varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-d * d * 5.0) * vGlow * uOn;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vec3(4.0, 0.68, 0.022) * a, 1.0);
        }`,
    }),
  );
  joints.frustumCulled = false;
  joints.renderOrder = 6;
  object.add(joints);

  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let count = 0;
  let joint = 0;
  let total = 1;
  let fill = 0;
  let reached = false;

  const piece = (a: THREE.Vector3, b: THREE.Vector3): void => {
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.ceil(len / PIECE));
    for (let i = 0; i < n && count < MAX; i++) {
      segments.push({ from: a.clone().lerp(b, i / n), to: a.clone().lerp(b, (i + 1) / n) });
      count++;
      loads[count - 1] = count;
    }
  };
  const mark = (p: THREE.Vector3): void => {
    if (joint >= MAX_JOINTS) return;
    jointPos[joint * 3] = p.x;
    jointPos[joint * 3 + 1] = p.y;
    jointPos[joint * 3 + 2] = p.z;
    jointStep[joint] = count;
    joint++;
  };

  const half = BRIDGE.width / 2;
  const edge = half - 0.12;

  return {
    object,
    get progress() {
      return Math.min(1, fill / total);
    },
    show(z, r, inside) {
      count = 0;
      joint = 0;
      segments.length = 0;
      loads.fill(0);
      const pts: THREE.Vector3[] = [];
      const at = (rr: number, y: number, zz: number): THREE.Vector3 => deckPoint(rr, y, zz);
      const start = at(r, BRIDGE.deckY + 0.04, z);
      pts.push(start);
      const beamZ = nearest(BEAMS, z);
      const kerb = BRIDGE.deckY + 0.18;
      if (inside) {
        // Down through the glass into the cross beam, along it to the east edge girder.
        pts.push(at(r, BRIDGE.deckY - 0.42, beamZ), at(edge, BRIDGE.deckY - 0.42, beamZ));
        pts.push(at(edge, kerb, beamZ));
      } else {
        pts.push(at(edge, kerb, z));
      }
      const inSpan = z < BRIDGE.archNear - 1 && z > BRIDGE.archFar + 1;
      const from = pts[pts.length - 1]?.z ?? z;
      if (inSpan) {
        const hz = nearest(HANGERS, from);
        pts.push(at(edge, kerb, hz));
        // Up the hanger to the arch.
        pts.push(new THREE.Vector3(archX(hz) - 0.75, (archY(hz) ?? BRIDGE.deckY) - 0.2, hz));
        // Along the arch's near face to its nearer foot.
        const mid = (BRIDGE.archNear + BRIDGE.archFar) / 2;
        const foot = hz > mid ? BRIDGE.archNear : BRIDGE.archFar;
        const dz = foot > hz ? 2 : -2;
        for (let zz = hz + dz; dz > 0 ? zz < foot : zz > foot; zz += dz)
          pts.push(new THREE.Vector3(archX(zz) - 0.75, (archY(zz) ?? BRIDGE.deckY) + 0.1, zz));
        pts.push(new THREE.Vector3(archX(foot) - 1.3, BRIDGE.deckY + 1.2, foot));
        // Down the springing block and its pier, to the rock under the water.
        pts.push(new THREE.Vector3(archX(foot) - 2.2, -3, foot));
      } else {
        const pz = nearest(PIERS, from);
        pts.push(at(edge, kerb, pz));
        pts.push(at(edge - 0.2, BRIDGE.deckY - 1.2, pz), at(edge - 1.8, -3, pz));
      }
      // Joints where the way changes member: the walker, the edge, the hanger's two ends, the foot.
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (!a || !b) continue;
        const prev = pts[i - 1];
        const turn = prev
          ? dir.subVectors(a, prev).normalize().dot(mid.subVectors(b, a).normalize()) < 0.96
          : true;
        if (turn) mark(a);
        piece(a, b);
      }
      const last = pts[pts.length - 1];
      if (last) mark(last);
      for (let i = joint; i < MAX_JOINTS; i++) jointStep[i] = 0;
      line.setSegments(segments);
      line.setLoads(loads);
      (jg.attributes['position'] as THREE.BufferAttribute).needsUpdate = true;
      (jg.attributes['aStep'] as THREE.BufferAttribute).needsUpdate = true;
      total = count;
      fill = 0;
      reached = false;
    },
    update(dt, time, on, reduced) {
      uniforms.uLoadOn.value = on;
      uniforms.uTime.value = time;
      ju.uPx.value = Math.min(2, window.devicePixelRatio || 1);
      object.visible = on > 0.01 && count > 0;
      // About ten pieces a second (36 m/s): the way from a walker to the rock in three seconds.
      fill = reduced ? total + 1 : Math.min(total + 1, fill + dt * 10);
      uniforms.uLoadFill.value = fill;
      if (!reached && fill >= total) {
        reached = true;
        return on > 0.5;
      }
      return false;
    },
  };
}
