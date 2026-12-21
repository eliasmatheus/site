/**
 * The Eclipse Basin opening landscape and In circles: wet volcanic basalt sea-stacks framing the
 * submerged circle at portrait, a basalt canyon with floating parallax shards along the approach
 * and crossing, and four pure-geometry light portals rising from the dark mirror sea around the
 * bay loop (warm-white rectangle, pale ice-blue arch, dimmed ember-orange triangle, cold steel-blue
 * twin vertical bars). Each portal brightens as Elias approaches and dims behind him as his curved
 * trail turns away without entering any of them.
 *
 * Owner: Neon (basalt canyon, parallax stones, portal placement and activation choreography),
 * Astra (pure-light portal shader in image/exits.ts and circle light in image/gate.ts).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { createParticles } from '../core/particles';
import { createExit, setExitLight } from '../image/exits';
import { PALETTE } from '../image/palette';
import { BASALT_POINT, BASALT_POINT_CREST } from '../flight/route';
import { createBasaltLandscape } from './basalt';

interface PortalPlacement {
  index: number;
  /** World XZ base on the waterline along the dark mirror basin perimeter. */
  pos: readonly [number, number];
  /** World XZ point the portal faces (facing inward toward the approaching astronaut). */
  face: readonly [number, number];
  /** Knot position where Elias faces this portal most directly before banking away. */
  kPeakKnot: string;
  kOffset: number;
  scale: number;
}

/** Shifted back (-70 m) so the bay of four portals follows the church, orbiting BASALT_POINT. */
const BASIN_Z_SHIFT = -70;

const PORTALS: readonly PortalPlacement[] = [
  // 0: Warm-white to soft-amber tall rectangle, dead-ahead right-center entering the basin.
  {
    index: 0,
    pos: [14.5, -63.5 + BASIN_Z_SHIFT],
    face: [-2.0, -45.0 + BASIN_Z_SHIFT],
    kPeakKnot: 'bay',
    kOffset: 0.45,
    scale: 1.5,
  },
  // 1: Pale ice-blue arch, glowing cleanly along the far curve ahead-left (clear of portal 0).
  {
    index: 1,
    pos: [4.5, -88.5 + BASIN_Z_SHIFT],
    face: [10.0, -60.0 + BASIN_Z_SHIFT],
    kPeakKnot: 'loop1',
    kOffset: 0.35,
    scale: 1.48,
  },
  // 2: Dimmed molten-orange triangle, waiting on the far western bend.
  {
    index: 2,
    pos: [-14.5, -86.5 + BASIN_Z_SHIFT],
    face: [2.0, -68.0 + BASIN_Z_SHIFT],
    kPeakKnot: 'loop2',
    kOffset: 0.35,
    scale: 1.44,
  },
  // 3: Faint cold steel-blue twin vertical bars, cleanly separated along the outer western rim.
  {
    index: 3,
    pos: [-27.5, -75.0 + BASIN_Z_SHIFT],
    face: [-8.0, -56.0 + BASIN_Z_SHIFT],
    kPeakKnot: 'loop3',
    kOffset: 0.25,
    scale: 1.42,
  },
];

export const circles: StageModule = {
  id: 'circles',
  owner: 'neon',
  create(ctx) {
    const { mobile, reduced } = ctx;
    const group = new THREE.Group();

    // Wet volcanic basalt canyon, portrait sea-stacks, portal-base crags, central basalt point,
    // and parallax pebbles.
    const basalt = createBasaltLandscape({
      mobile,
      reduced,
      portals: PORTALS.map((p) => ({ pos: p.pos, face: p.face })),
      basinCenter: [BASALT_POINT[0], BASALT_POINT[2]],
      basaltPointCrest: BASALT_POINT_CREST,
    });
    group.add(basalt.group);

    // Budgeted flight-stretch loose particles riding with the camera through canyon and basin.
    const flightDust = createParticles(ctx, {
      count: 2600,
      center: new THREE.Vector3(0, 4, -45),
      size: new THREE.Vector3(32, 14, 40),
      colors: [PALETTE.coral, PALETTE.silver],
      px: 2.9,
      drift: 0.5,
      twinkle: 0.62,
      pointer: 1.05,
      follow: true,
      gain: 1.12,
    });
    group.add(flightDust.points);

    // Four pure-geometry light portals standing directly in the dark mirror sea.
    const portals: Array<{
      mesh: THREE.Group;
      kPeak: number;
    }> = [];

    for (const p of PORTALS) {
      const portal = createExit(p.index);
      portal.position.set(p.pos[0], 0, p.pos[1]);
      portal.scale.setScalar(p.scale);
      portal.lookAt(p.face[0], 0, p.face[1]);
      setExitLight(portal, 0.14);
      group.add(portal);
      portals.push({
        mesh: portal,
        kPeak: knotIndex(p.kPeakKnot) + p.kOffset,
      });
    }

    // Subtle broken water-surface ring tracing the loop around the central basalt point.
    const loopCenter = new THREE.Vector3(BASALT_POINT[0], 0.06, BASALT_POINT[2]);
    const arcUniforms = {
      uTime: { value: 0 },
      uBody: { value: new THREE.Vector3() },
      uVis: { value: 0 },
    };
    const waterArc = new THREE.Mesh(
      new THREE.RingGeometry(13.8, 16.4, 96, 1),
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
          uniform float uTime, uVis;
          uniform vec3 uBody;
          varying vec2 vLocal;
          varying vec3 vWorld;
          void main() {
            float r = length(vLocal);
            float ang = atan(vLocal.y, vLocal.x);
            float gap = smoothstep(-0.28, 0.22, abs(ang - 1.57));
            float line = exp(-pow((r - 15.1) / 0.32, 2.0));
            float ripple = 0.65 + 0.35 * sin(ang * 12.0 - uTime * 0.7);
            float nearBody = 1.0 - smoothstep(6.0, 32.0, length(vWorld.xz - uBody.xz));
            float a = line * gap * (0.18 + 0.32 * nearBody) * ripple * uVis;
            gl_FragColor = vec4(vec3(0.55, 0.74, 0.92) * a * 1.45, a);
          }
        `,
      }),
    );
    waterArc.rotation.x = -Math.PI / 2;
    waterArc.position.copy(loopCenter);
    group.add(waterArc);

    const kLift = knotIndex('lift');
    const kApse = knotIndex('apse');
    const kBay = knotIndex('bay');
    const kLoop3 = knotIndex('loop3');
    const kRoof = knotIndex('roof');
    const kCloud = knotIndex('cloud');

    return {
      group,
      update(f) {
        // Cut the entire bay scenario cleanly in the Ad Portal itself, as the day opens there
        // (cloud + 0.38 to + 0.5, core/journey.ts moodAt): through the doorway no bay portal, no
        // orange arc hanging loose in the day (Opus, integration; was cloud + 0.55).
        group.visible = f.k < kCloud + 0.4;
        if (!group.visible) return;

        // Canyon basalt & portrait rocks disappear cleanly right inside the ring's light veil
        // (kLift - 0.02..kLift + 0.08) so once past the ring into the church and bay, zero rocks
        // or canyon remnants remain in view (forward or reverse).
        const canyonIn = f.camera.aspect < 1 ? THREE.MathUtils.smoothstep(f.k, 0.7, 1.7) : 1;
        const canyonVis =
          canyonIn * (1 - THREE.MathUtils.smoothstep(f.k, kLift - 0.02, kLift + 0.08));

        // Keep bay outcrops and loose floating pebbles completely off after the ring crossing.
        const basinVis = 0;

        // The four light portals dim down as Elias approaches the Ad Portal (remaining faintly
        // legible in the dark sea behind/beside him) and vanish completely upon crossing it.
        const approachDim = 1 - 0.72 * THREE.MathUtils.smoothstep(f.k, kLoop3 + 0.5, kRoof + 0.1);
        const portalCut = 1 - THREE.MathUtils.smoothstep(f.k, kCloud + 0.28, kCloud + 0.52);
        const portalVis =
          THREE.MathUtils.smoothstep(f.k, kApse + 0.15, kBay - 0.05) * approachDim * portalCut;

        // Floating parallax pebbles exist only inside the opening canyon before crossing the ring.
        const shardVis = THREE.MathUtils.smoothstep(f.k, 1.15, 2.05) * canyonVis;
        basalt.update(f, canyonVis, basinVis, shardVis);

        const dustEnv =
          THREE.MathUtils.smoothstep(f.k, 0.8, 1.8) *
          (1 - THREE.MathUtils.smoothstep(f.k, kCloud + 0.2, kCloud + 0.5));
        const speedBoost = 0.56 + 0.44 * Math.min(1, Math.abs(f.speed) * 14);
        flightDust.update(f, dustEnv * speedBoost);

        arcUniforms.uTime.value = reduced ? 1 : f.time;
        arcUniforms.uBody.value.copy(f.body);
        arcUniforms.uVis.value =
          portalVis * (1 - THREE.MathUtils.smoothstep(f.k, kLoop3 + 0.4, kRoof));
        waterArc.visible = arcUniforms.uVis.value > 0.01;

        for (const p of portals) {
          // At the ad's place only the far ones stay, small in the dark bay; one close to the
          // camera would cross the frame in front of the portal (Opus, integration).
          const far = THREE.MathUtils.smoothstep(
            p.mesh.position.distanceTo(f.camera.position),
            85,
            125,
          );
          const near = 1 - THREE.MathUtils.smoothstep(f.k, kLoop3 + 0.5, kRoof) * (1 - far);
          p.mesh.visible = portalVis * near > 0.01;
          if (!p.mesh.visible) continue;
          p.mesh.position.y = -(1 - portalVis) * 9.5;
          // Each portal glows quietly in the mist (0.14) and flares smoothly to 1.0 as Elias
          // approaches it, dimming back down once his curved trail turns away.
          const distK = Math.abs(f.k - p.kPeak);
          const active = 0.14 + 0.86 * (1 - THREE.MathUtils.smoothstep(distK, 0.18, 0.95));
          setExitLight(p.mesh, active * portalVis * near);
        }
      },
    };
  },
};
