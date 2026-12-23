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
  float reach = 1.0 - smoothstep(uReach - 0.04, uReach + 0.015, aU);
  vOn = strand * reach;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uStrands, uReach, uTime, uFade, uOn;
varying float vU;
varying float vOn;
void main() {
  if (vOn < 0.01) discard;
  // The head of the weave burns hottest; a pulse runs up the threads from the bridge.
  float head = exp(-max(uReach - vU, 0.0) * 22.0);
  float pulse = 0.75 + 0.25 * sin(vU * 60.0 - uTime * 3.0);
  // Where all the threads still run together (the stem from the crown), they add up to one.
  float stem = mix(1.0 / max(1.0, uStrands), 1.0, smoothstep(0.23, 0.33, vU));
  float a = stem * vOn * uFade * uOn * (0.32 + 0.5 * pulse + 1.6 * head);
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

/** How many threads at full weave, and pieces along each. */
const STRANDS = { desktop: 36, mobile: 24 };
const STEPS = 96;

export const scale: StageModule = {
  id: 'scale',
  owner: 'opus',
  create({ mobile, reduced }) {
    const group = new THREE.Group();
    const n = mobile ? STRANDS.mobile : STRANDS.desktop;

    const kThread = knotIndex('thread');
    const kScale = knotIndex('scale');

    // The four beats (flight/pace.ts BEATS): line, block, file, feature.
    const at = [kThread + 0.2, kScale - 0.25, kScale + 0.15, kScale + 0.55];

    // The weave's way: a stem from the lit node on the crown, doubling back under him, then his
    // own way (a little under him, so the cloth is under his body) to the mouth of the tunnel.
    const crown = (BRIDGE.archNear + BRIDGE.archFar) / 2;
    const node = new THREE.Vector3(archX(crown), (archY(crown) ?? BRIDGE.deckY) + 0.7, crown);
    const pose = newPose();
    const smooth = THREE.MathUtils.smoothstep;
    const k1 = knotIndex('tunnel');
    // The strand doubles back from the crown under the traveller. Keep its
    // turnaround in front of the lens so its origin stays visible under the cloth.
    const lead = 0.375;
    const lift = kScale + 0.15;
    poseAt(lift, pose);
    const start = pose.pos.clone().add(new THREE.Vector3(-0.7, -1.8, -4.5));
    const stem = new THREE.CubicBezierCurve3(
      node,
      node.clone().add(new THREE.Vector3(-13, 10, -9)),
      start.clone().add(new THREE.Vector3(-2, -2, -5)),
      start,
    );
    const pos = new Float32Array(n * STEPS * 2 * 3);
    const aU = new Float32Array(n * STEPS * 2);
    const aStrand = new Float32Array(n * STEPS * 2);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const offset = new THREE.Vector3(-0.7, 0, -4.5);
    const sections = Array.from({ length: STEPS + 1 }, (_, i) => {
      const u = i / STEPS;
      const k = lift + ((u - lead) * (k1 - lift)) / (1 - lead);
      poseAt(k, pose);
      const close = smooth(u, 0.59, 0.79);
      const centre =
        u < lead
          ? stem.getPoint(u / lead)
          : pose.pos
              .clone()
              .addScaledVector(up, -1.8 * (1 - close))
              .addScaledVector(offset, 1 - smooth(u, lead, 0.53));
      const tangent = u < lead ? stem.getTangent(u / lead) : pose.gaze;
      const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
      const down = new THREE.Vector3().crossVectors(tangent, side).normalize();
      return { centre, side, down, close };
    });
    // The two families cross on a shallow sling. Roll its edges up once, then carry
    // the lattice around the tunnel. Keep all strands on the same surface.
    const pointAt = (i: number, u: number, out: THREE.Vector3): THREE.Vector3 => {
      const section = sections[Math.round(u * STEPS)];
      if (!section) return out;
      const { centre, side, down, close } = section;
      const spread = smooth(u, 0.21, 0.51);
      const family = i % 2 === 0 ? 1 : -1;
      // Spread each family's threads across the sling in a shuffled order (7 has to share no
      // factor with n / 2 for this to visit every lane: true for 18 and 12).
      const lane = ((Math.floor(i / 2) * 7) % (n / 2)) / (n / 2) - 0.5;
      const shift =
        family * (0.22 * Math.sin((u - 0.4) * 21) * (1 - close) + close * (u - 0.68) * 5);
      const angle = lane * 2 * THREE.MathUtils.lerp(0.9, Math.PI, close) + shift;
      const radius = spread * (2.5 + 4.5 * close);
      return out
        .copy(centre)
        .addScaledVector(side, Math.sin(angle) * radius)
        .addScaledVector(down, (Math.cos(angle) - 0.65 * (1 - close)) * radius);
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
      uColor: { value: LOAD_CORE.clone().multiplyScalar(0.63) },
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
    const joint = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 8),
      new THREE.MeshBasicMaterial({ color: LOAD_CORE, transparent: true }),
    );
    joint.position.copy(node);
    group.add(weave, joint);

    return {
      group,
      update(f) {
        const k = f.k;
        group.visible = k > kThread - 0.6 && k < k1;
        if (!group.visible) return;
        const [a0 = 0, a1 = 0, a2 = 0, a3 = 0] = at;
        // How far the weave has come along the spine, and how many threads it has, beat by beat:
        // a line (one thread), a block (a beam of eight), a file (the cloth), a feature (the tunnel).
        // The weave runs a little ahead of him, pulling him up; it never gets ahead of the beats.
        const reach =
          0.04 +
          0.34 * smooth(k, kThread - 0.38, a0) +
          0.42 * smooth(k, a0, a2) +
          0.25 * smooth(k, a2, a3);
        const strands =
          1 +
          7 * smooth(k, a1 - 0.14, a1 + 0.04) +
          (n * 0.6 - 8) * smooth(k, a1, a2) +
          n * 0.4 * smooth(k, a2, a3);
        uniforms.uReach.value = reach;
        uniforms.uStrands.value = strands;
        uniforms.uTime.value = reduced ? 0 : f.time;
        // Tied to the bridge as he rises off it, gone as the lamp goes out and the tunnel ends.
        uniforms.uOn.value = smooth(k, kThread - 0.6, kThread - 0.3);
        uniforms.uFade.value = 1 - smooth(k, a3, k1 - 0.06);
        joint.material.opacity = uniforms.uOn.value * (1 - smooth(k, kScale + 0.24, a3));
      },
    };
  },
};
