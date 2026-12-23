/**
 * The AI scale, and the second take-off: from the node lit on the bridge's crown (the end of the
 * load's way, stages/bridge-load.ts) a thread rises. Scrolling on weaves it a size up at each of
 * the four beats of the caption (lines, blocks, files, whole features): one thread, then a beam
 * of them, then a cloth under him, then a tunnel around him that carries him up to In time.
 * Scrolling back undoes the weave down to the one thread tied to the bridge. The first take-off
 * was a jump; this one is held up by what he built.
 *
 * At the last beat his lamp goes out and the light runs on ahead (core/bands.ts): the weave fades
 * with it while the second caption, about fear and thrill, is read.
 *
 * Owner: Opus (terço do meio, código).
 */
import * as THREE from 'three';
import { newPose, poseAt } from '../core/flight';
import { knotIndex } from '../core/journey';
import type { StageModule } from '../core/stage';
import { archY, BRIDGE } from '../flight/route';
import { archX } from './bridge';
import { LOAD_CORE } from './church-load';

const VERTEX = /* glsl */ `
attribute float aU;
attribute float aStrand;
uniform float uReach, uStrands;
varying float vU;
varying float vOn;
void main() {
  vU = aU;
  // A strand shows once the weave has reached its count, and only as far as the weave has come.
  float strand = clamp(uStrands - aStrand, 0.0, 1.0);
  float reach = smoothstep(uReach + 0.015, uReach - 0.04, aU);
  vOn = strand * reach;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uReach, uTime, uFade, uOn;
varying float vU;
varying float vOn;
void main() {
  if (vOn < 0.01) discard;
  // The head of the weave burns hottest; a pulse runs up the threads from the bridge.
  float head = exp(-max(uReach - vU, 0.0) * 22.0);
  float pulse = 0.75 + 0.25 * sin(vU * 60.0 - uTime * 3.0);
  float a = vOn * uFade * uOn * (0.32 + 0.5 * pulse + 1.6 * head);
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

/** How many threads at full weave, and pieces along each. */
const STRANDS = { desktop: 96, mobile: 52 };
const STEPS = 96;

export const scale: StageModule = {
  id: 'scale',
  owner: 'opus',
  create({ mobile, reduced }) {
    const group = new THREE.Group();
    const n = mobile ? STRANDS.mobile : STRANDS.desktop;

    const kThread = knotIndex('thread');
    const kScale = knotIndex('scale');
    const kDawnIn = knotIndex('dawnIn');
    // The four beats (flight/pace.ts BEATS): line, block, file, feature.
    const at = [kThread + 0.2, kScale - 0.25, kScale + 0.15, kScale + 0.55];

    // The spine: from the lit node on the crown, up his way (a little under him, so the cloth is
    // under his body) to the mouth of the tunnel just short of In time.
    const crown = (BRIDGE.archNear + BRIDGE.archFar) / 2;
    const node = new THREE.Vector3(archX(crown), (archY(crown) ?? BRIDGE.deckY) + 0.7, crown);
    const pose = newPose();
    const spinePts: THREE.Vector3[] = [node.clone()];
    const k0 = kThread - 0.15;
    // The mouth of the tunnel: past it there is only In time.
    const k1 = kScale + 0.62;
    for (let i = 1; i <= 24; i++) {
      const k = k0 + ((k1 - k0) * i) / 24;
      poseAt(k, pose);
      // Under him at first (the cloth), then centred on him (the tunnel).
      const under = 1.6 * (1 - THREE.MathUtils.smoothstep(i / 24, 0.7, 0.9));
      spinePts.push(pose.pos.clone().add(new THREE.Vector3(0, -under, 0)));
    }
    const spine = new THREE.CatmullRomCurve3(spinePts, false, 'centripetal');
    // Where he is along the spine (its points are his poses, one every 1/24 of k0..k1).
    const uAt = (k: number): number =>
      THREE.MathUtils.clamp((1 + (24 * (k - k0)) / (k1 - k0)) / 25, 0, 1);
    const frames = spine.computeFrenetFrames(STEPS, false);

    // Each thread: an angle around the spine and a twist, half one way, half the other, so they
    // cross as a weave. The radius and the arc they span grow with the four shapes.
    const pos = new Float32Array(n * STEPS * 2 * 3);
    const aU = new Float32Array(n * STEPS * 2);
    const aStrand = new Float32Array(n * STEPS * 2);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const smooth = THREE.MathUtils.smoothstep;
    // Where he is at each beat, along the spine: the shapes change there.
    const [, b1 = 0, b2 = 0, b3 = 0] = at.map(uAt);
    // A thread, a beam, a cloth, a tunnel.
    const radiusAt = (u: number): number =>
      0.02 +
      0.8 * smooth(u, b1 - 0.08, b1) +
      2.2 * smooth(u, b2 - 0.08, b2) +
      2.8 * smooth(u, b3 - 0.1, b3);
    // The beam is a bundle, the cloth a half turn under him, the tunnel all the way round.
    const arcAt = (u: number): number =>
      0.5 + 0.5 * smooth(u, b2 - 0.08, b2) + smooth(u, b3 - 0.1, b3);
    const pointAt = (i: number, u: number, out: THREE.Vector3): THREE.Vector3 => {
      const j = Math.min(STEPS, Math.round(u * STEPS));
      spine.getPoint(u, out);
      const N = frames.normals[j] ?? new THREE.Vector3(1, 0, 0);
      const B = frames.binormals[j] ?? new THREE.Vector3(0, 0, 1);
      const side = i % 2 === 0 ? 1 : -1;
      const base = ((i / n) * 2 - 1) * Math.PI * arcAt(u);
      const twist = side * u * Math.PI * 14;
      const a = base * 0.5 + twist * (0.25 + 0.75 * smooth(u, 0.3, 0.6));
      const r = radiusAt(u) * (0.85 + 0.15 * Math.sin(i * 1.7));
      return out.addScaledVector(N, -Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r);
    };
    let v = 0;
    for (let i = 0; i < n; i++) {
      for (let s = 0; s < STEPS; s++) {
        const u0 = s / STEPS;
        const u1 = (s + 1) / STEPS;
        pointAt(i, u0, p);
        pointAt(i, u1, q);
        pos.set([p.x, p.y, p.z, q.x, q.y, q.z], v * 3);
        aU[v] = u0;
        aU[v + 1] = u1;
        // The first thread is the line; the others join it in the order of the beats.
        aStrand[v] = i;
        aStrand[v + 1] = i;
        v += 2;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
    geo.setAttribute('aStrand', new THREE.BufferAttribute(aStrand, 1));
    const uniforms = {
      uReach: { value: 0 },
      uStrands: { value: 0 },
      uTime: { value: 0 },
      uFade: { value: 1 },
      uOn: { value: 0 },
      uColor: { value: LOAD_CORE.clone().multiplyScalar(0.42) },
    };
    const weave = new THREE.LineSegments(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    weave.frustumCulled = false;
    weave.renderOrder = 6;
    group.add(weave);

    return {
      group,
      update(f) {
        const k = f.k;
        group.visible = k > kThread - 0.6 && k < kDawnIn + 0.3;
        if (!group.visible) return;
        const [a0 = 0, a1 = 0, a2 = 0, a3 = 0] = at;
        // How far the weave has come along the spine, and how many threads it has, beat by beat:
        // a line (one thread), a block (a beam of eight), a file (the cloth), a feature (the tunnel).
        // The weave runs a little ahead of him, pulling him up; it never gets ahead of the beats.
        const reach = Math.min(1, uAt(k) + 0.05 + 0.1 * smooth(k, a0 - 0.2, a0 + 0.05));
        const strands =
          1 +
          7 * smooth(k, a1 - 0.14, a1 + 0.04) +
          (n * 0.6 - 8) * smooth(k, a2 - 0.1, a2 + 0.03) +
          n * 0.4 * smooth(k, a3 - 0.08, a3 + 0.02);
        uniforms.uReach.value = reach;
        uniforms.uStrands.value = strands;
        uniforms.uTime.value = reduced ? 0 : f.time;
        // Tied to the bridge as he rises off it, gone as the lamp goes out and the tunnel ends.
        uniforms.uOn.value = smooth(k, kThread - 0.6, kThread - 0.3);
        uniforms.uFade.value = 1 - smooth(k, a3 + 0.15, kDawnIn);
      },
    };
  },
};
