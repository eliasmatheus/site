/**
 * In circles: a nearly closed loop over the dark mirror bay past four unfinished 3D causeways
 * (another engineering, medicine, public exam, banking), each branching tangentially outward from
 * the circle so the astronaut sees every road ahead and banks away without taking any of them,
 * plus a faint broken water-surface ring tracing the loop until it opens toward the church island.
 *
 * Owner: Neon (loop geometry, causeway placement and reveal timing), Astra (3D causeways in
 * image/exits.ts).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { createParticles } from '../core/particles';
import { createExit } from '../image/exits';
import { PALETTE } from '../image/palette';

interface BranchExit {
  index: number;
  /** World XZ base on the water along the outer rim of the bay loop. */
  origin: readonly [number, number];
  /** Outward tangent direction in XZ along which the unfinished causeway rises. */
  dir: readonly [number, number];
  /** Knot position where the camera frames this unchosen road ahead of the turn. */
  kCenterKnot: string;
  kOffset: number;
}

const EXITS: readonly BranchExit[] = [
  // 0: Another engineering (pitched steel truss frames), branching right-ahead out of bay -> loop1.
  { index: 0, origin: [9.2, -58.5], dir: [0.76, -0.65], kCenterKnot: 'bay', kOffset: 0.55 },
  // 1: Medicine (surgical circular arch + cross), branching outward out of loop1 -> loop2.
  { index: 1, origin: [10.8, -72.0], dir: [0.16, -0.99], kCenterKnot: 'loop1', kOffset: 0.35 },
  // 2: Public exam (classical four-column pediment), branching outward out of loop2 -> loop3.
  { index: 2, origin: [-10.0, -77.5], dir: [-0.88, -0.47], kCenterKnot: 'loop2', kOffset: 0.35 },
  // 3: Banking (monumental vault wheel frame), branching left-ahead out of loop3 -> shore.
  { index: 3, origin: [-16.0, -72.0], dir: [-0.72, -0.69], kCenterKnot: 'loop3', kOffset: 0.25 },
];

export const circles: StageModule = {
  id: 'circles',
  owner: 'neon',
  create(ctx) {
    const { reduced } = ctx;
    const group = new THREE.Group();

    const flightDust = createParticles(ctx, {
      count: 2600,
      center: new THREE.Vector3(0, 5, -55),
      size: new THREE.Vector3(34, 16, 42),
      colors: [PALETTE.silver, PALETTE.coral],
      px: 3,
      drift: 0.55,
      twinkle: 0.6,
      pointer: 1.05,
      follow: true,
      gain: 1.15,
    });
    group.add(flightDust.points);

    const branches: Array<{
      mesh: THREE.Group;
      kCenter: number;
      baseY: number;
    }> = [];

    for (const ex of EXITS) {
      const branch = createExit(ex.index);
      branch.position.set(ex.origin[0], 0, ex.origin[1]);
      // createExit grows along local +Z from the water; aim it tangentially away from the loop.
      branch.lookAt(ex.origin[0] + ex.dir[0] * 14, 0, ex.origin[1] + ex.dir[1] * 14);
      group.add(branch);
      branches.push({
        mesh: branch,
        kCenter: knotIndex(ex.kCenterKnot) + ex.kOffset,
        baseY: 0,
      });
    }

    // Faint broken water-surface ring tracing the loop over the bay, opening toward the church.
    const loopCenter = new THREE.Vector3(0.5, 0.08, -60);
    const arcUniforms = {
      uTime: { value: 0 },
      uBody: { value: new THREE.Vector3() },
    };
    const waterArc = new THREE.Mesh(
      new THREE.RingGeometry(13.5, 16.5, 96, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: arcUniforms,
        vertexShader: `
          varying vec2 vLocal;
          varying vec3 vWorld;
          void main() {
            vLocal = position.xy;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform float uTime;
          uniform vec3 uBody;
          varying vec2 vLocal;
          varying vec3 vWorld;
          void main() {
            float r = length(vLocal);
            float ang = atan(vLocal.y, vLocal.x);
            // Break the ring open on the far -Z edge pointing toward the church island.
            float gap = smoothstep(-0.28, 0.22, abs(ang - 1.57));
            float line = exp(-pow((r - 15.0) / 0.34, 2.0));
            float ripple = 0.65 + 0.35 * sin(ang * 12.0 - uTime * 0.7);
            float nearBody = 1.0 - smoothstep(6.0, 32.0, length(vWorld.xz - uBody.xz));
            float a = line * gap * (0.24 + 0.36 * nearBody) * ripple;
            gl_FragColor = vec4(vec3(0.46, 0.68, 0.86) * a * 1.75, a);
          }
        `,
      }),
    );
    waterArc.rotation.x = -Math.PI / 2;
    waterArc.position.copy(loopCenter);
    group.add(waterArc);

    const kBay = knotIndex('bay');
    const kDoor = knotIndex('door');

    return {
      group,
      update(f) {
        group.visible = f.k > kBay - 1.1 && f.k < kDoor + 0.8;
        if (!group.visible) return;

        const dustEnv =
          THREE.MathUtils.smoothstep(f.k, kBay - 1.1, kBay - 0.35) *
          (1 - THREE.MathUtils.smoothstep(f.k, kDoor - 0.25, kDoor + 0.65));
        const speedBoost = 0.58 + 0.42 * Math.min(1, Math.abs(f.speed) * 14);
        flightDust.update(f, dustEnv * speedBoost);

        arcUniforms.uTime.value = reduced ? 1 : f.time;
        arcUniforms.uBody.value.copy(f.body);

        for (const b of branches) {
          // Rise cleanly out of the water as Elias approaches and sink back into the bay once he
          // banks away, keeping all four unchosen roads legible without cluttering the church.
          const emerge =
            THREE.MathUtils.smoothstep(f.k, b.kCenter - 1.05, b.kCenter - 0.35) *
            (1 - THREE.MathUtils.smoothstep(f.k, b.kCenter + 0.45, b.kCenter + 1.15));
          b.mesh.visible = emerge > 0.01;
          if (!b.mesh.visible) continue;
          const s = 0.92 + 0.08 * emerge;
          b.mesh.scale.set(s, Math.max(0.02, emerge), s);
          b.mesh.position.y = b.baseY - (1 - emerge) * 1.2;
        }
      },
    };
  },
};
