/**
 * Five years in flight, 2021 to 2026: one product rebuilt in production (Agility Networks to
 * Rainforest). A curving corridor of GPU-instanced plates morphing from legacy chaos to an
 * ordered golden-turquoise lattice as the astronaut passes, four luminous button-system streams
 * merging seamlessly into one while traffic never stops, audited repository metrics on 3D pins,
 * and the real-time Inside / Outside (Guts View) spherical shader wave.
 *
 * Owner: Neon (round 2's instanced field, audited pins and Guts View).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { createParticles } from '../core/particles';
import { KNOTS } from '../flight/route';
import { PALETTE } from '../image/palette';
import {
  attachInsideOutside,
  mountInsideOutsideControl,
  updateInsideOutside,
} from './inside-outside';
import { createJoint } from './structures';

interface MetricPin {
  id: string;
  value: string;
  label: string;
  /** Fraction along rebuildIn..rebuildOut (0..1) and local offset (right, up). */
  frac: number;
  offset: readonly [number, number];
  window: readonly [number, number, number, number];
}

/** Audited August 2026 metrics only (docs/conteudo-e-privacidade.md). */
const METRIC_PINS: readonly MetricPin[] = [
  {
    id: 'bundle',
    value: '1.22 MB -> 81 kB',
    label: 'Initial transfer, 93% smaller',
    frac: 0.28,
    offset: [-10.5, 5.6],
    window: [0.05, 0.18, 0.44, 0.54],
  },
  {
    id: 'tests',
    value: '0 -> 2,960 tests',
    label: '66.4% line coverage, under a minute',
    frac: 0.5,
    offset: [10.5, 6.4],
    window: [0.22, 0.34, 0.72, 0.84],
  },
  {
    id: 'upgrade',
    value: 'v8 -> v22 live',
    label: '4,686 commits, 4 button systems to 1',
    frac: 0.62,
    offset: [-9.8, 1.8],
    window: [0.4, 0.5, 0.86, 0.98],
  },
  {
    id: 'ai-docs',
    value: '26 docs, 12 rules',
    label: 'Maintained alongside AI agents',
    frac: 0.8,
    offset: [9.0, 4.2],
    window: [0.58, 0.7, 0.96, 1.06],
  },
];

function mountPinsDom(): Map<string, HTMLElement> {
  const map = new Map<string, HTMLElement>();
  if (typeof document === 'undefined') return map;

  const existing = document.querySelector<HTMLElement>('[data-neon-pins]');
  if (existing) existing.remove();

  const styleId = 'lx-neon-pins-style';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .lx-pins-layer {
        position: fixed;
        inset: 0;
        z-index: 8;
        pointer-events: none;
      }
      .lx-metric-pin {
        position: absolute;
        top: 0;
        left: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        opacity: 0;
        will-change: transform, opacity;
        transition: opacity 0.22s ease;
      }
      .lx-pin-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: #51e4dc;
        box-shadow: 0 0 12px rgba(81, 228, 220, 0.9);
        flex-shrink: 0;
      }
      .lx-pin-stem {
        width: 20px;
        height: 1px;
        background: linear-gradient(to right, rgba(81, 228, 220, 0.85), rgba(255, 247, 237, 0.22));
        flex-shrink: 0;
      }
      .lx-pin-card {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 7px 12px;
        border-radius: 10px;
        border: 1px solid rgba(81, 228, 220, 0.32);
        background: rgba(7, 19, 32, 0.72);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
      }
      .lx-pin-value {
        font-family: var(--font-mono, ui-monospace, monospace);
        font-size: 12px;
        font-weight: 600;
        color: #fff7ed;
        white-space: nowrap;
      }
      .lx-pin-label {
        font-family: var(--font-sans, system-ui, sans-serif);
        font-size: 11px;
        color: rgba(220, 236, 248, 0.82);
        white-space: nowrap;
      }
      @media (max-width: 767px) {
        .lx-pins-layer {
          top: calc(env(safe-area-inset-top, 0px) + 92px);
          left: 14px;
          right: 14px;
          bottom: auto;
          display: flex;
          flex-direction: column;
          gap: 5px;
          align-items: flex-start;
        }
        .lx-metric-pin {
          position: relative;
          transform: none !important;
        }
        .lx-pin-stem {
          display: none;
        }
        .lx-pin-card {
          padding: 4px 9px;
        }
        .lx-pin-value {
          font-size: 11px;
        }
        .lx-pin-label {
          font-size: 10px;
          white-space: normal;
        }
      }
    `;
    document.head.appendChild(style);
  }

  const host = document.querySelector<HTMLElement>('[data-lx]') ?? document.body;
  const layer = document.createElement('div');
  layer.className = 'lx-pins-layer';
  layer.setAttribute('data-neon-pins', '');
  layer.setAttribute('aria-label', 'Audited engineering metrics');

  for (const pin of METRIC_PINS) {
    const el = document.createElement('div');
    el.className = 'lx-metric-pin';
    el.innerHTML =
      '<span class="lx-pin-dot" aria-hidden="true"></span>' +
      '<span class="lx-pin-stem" aria-hidden="true"></span>' +
      `<div class="lx-pin-card"><strong class="lx-pin-value">${pin.value}</strong><span class="lx-pin-label">${pin.label}</span></div>`;
    layer.appendChild(el);
    map.set(pin.id, el);
  }

  host.appendChild(layer);
  return map;
}

export const rebuild: StageModule = {
  id: 'rebuild',
  owner: 'neon',
  create(ctx) {
    const { mobile, reduced } = ctx;
    const group = new THREE.Group();
    mountInsideOutsideControl();
    const pinEls = mountPinsDom();

    const flightDust = createParticles(ctx, {
      count: 2600,
      center: new THREE.Vector3(0, 192, -274),
      size: new THREE.Vector3(34, 24, 42),
      colors: [PALETTE.jade, PALETTE.silver],
      px: 3,
      drift: 0.5,
      twinkle: 0.6,
      pointer: 1.05,
      follow: true,
      gain: 1.2,
    });
    group.add(flightDust.points);

    const kIn = knotIndex('rebuildIn');
    const kMid = knotIndex('rebuild');
    const kOut = knotIndex('rebuildOut');
    const kDawn = knotIndex('dawn');
    const kPhoto = knotIndex('photograph');

    const pIn = new THREE.Vector3(...(KNOTS[kIn]?.at ?? [-4.6, 173, -244]));
    const pMid = new THREE.Vector3(...(KNOTS[kMid]?.at ?? [3.8, 192, -274]));
    const pOut = new THREE.Vector3(...(KNOTS[kOut]?.at ?? [-3.4, 214, -306]));
    const corridorCurve = new THREE.CatmullRomCurve3([pIn, pMid, pOut], false, 'centripetal');

    // 1b. Hidden church beam-and-column joints inside the rebuilt product: invisible on the
    // outside, emerging in cool structural silver-blue when Inside / Outside (Guts View) opens.
    // The primary joint sits in the exact upper-left church beam-and-column silhouette angle
    // (column descending -Y, tie beam +X, eave beam -Z with haunch, plate, and bolts) right ahead
    // of the `rebuild` stop so it reads unmistakably on both desktop and narrow mobile screens.
    const jointMat = new THREE.MeshStandardMaterial({
      color: '#b8d8ee',
      roughness: 0.48,
      metalness: 0.22,
      emissive: '#4b86b4',
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.001,
      depthWrite: false,
    });
    attachInsideOutside(jointMat);
    const jointsGroup = new THREE.Group();
    const heroJoint = createJoint(jointMat, 4.4);
    heroJoint.position.set(pMid.x - 1.85, pMid.y + 3.1, pMid.z - 5.8);
    heroJoint.rotation.set(0, 0.06, 0);
    jointsGroup.add(heroJoint);
    for (const [frac, xOff, yOff, yaw] of [
      [0.3, -4.4, 2.6, 0.14],
      [0.74, -3.6, 2.4, 0.08],
    ] as const) {
      const joint = createJoint(jointMat, 3.6);
      const pt = corridorCurve.getPointAt(frac);
      joint.position.set(pt.x + xOff, pt.y + yOff, pt.z - 5.5);
      joint.rotation.y = yaw;
      jointsGroup.add(joint);
    }
    group.add(jointsGroup);

    // 1. GPU-instanced architectural plates morphing from legacy chaos to ordered crystal lattice.
    const shardCount = mobile ? 220 : 380;
    const shardGeo = new THREE.BoxGeometry(1.35, 0.16, 2.2);
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#d4e8f6',
      roughness: 0.24,
      metalness: 0.74,
      emissive: '#0c2638',
      emissiveIntensity: 0.45,
    });
    attachInsideOutside(shardMat);
    const shards = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    shards.frustumCulled = false;

    interface ShardSpec {
      frac: number;
      angle: number;
      radius: number;
      chaosOffset: THREE.Vector3;
      chaosRot: THREE.Euler;
      scale: THREE.Vector3;
      accent: number;
    }

    const specs: ShardSpec[] = [];
    let seed = 20212026;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < shardCount; i++) {
      const frac = i / shardCount;
      const ringIdx = Math.floor(i / 12);
      const slot = i % 12;
      const angle = (slot / 12) * Math.PI * 2 + ringIdx * 0.22;
      const radius = 6.8 + (ringIdx % 3) * 2.2;
      specs.push({
        frac,
        angle,
        radius,
        chaosOffset: new THREE.Vector3(
          (rand() - 0.5) * 18,
          (rand() - 0.5) * 14,
          (rand() - 0.5) * 12,
        ),
        chaosRot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
        scale: new THREE.Vector3(0.65 + rand() * 0.85, 0.7 + rand() * 0.8, 0.7 + rand() * 1.0),
        accent: slot % 3 === 0 ? 1 : 0,
      });
    }
    // The colour per shard exists from the start, so the material is compiled with it at the gate
    // and does not compile again in flight when update first sets the colours.
    const startColor = new THREE.Color('#4a4650');
    for (let i = 0; i < shardCount; i++) shards.setColorAt(i, startColor);
    group.add(shards);

    // 2. Four legacy button-system luminous streams converging physically into ONE unified beam
    // while live traffic points never stop flowing along them.
    const streamOffsets: readonly (readonly [number, number])[] = [
      [-6.5, 4.2],
      [-5.2, -3.6],
      [5.2, 4.0],
      [6.4, -3.4],
    ];
    const streamColors = ['#ff633d', '#ffb347', '#accee5', '#51e4dc'];
    const streamUniforms = { uTime: { value: 0 }, uOrder: { value: 0 } };
    const worldUp = new THREE.Vector3(0, 1, 0);
    const tmpP = new THREE.Vector3();
    const tmpT = new THREE.Vector3();
    const tmpR = new THREE.Vector3();
    const tmpU = new THREE.Vector3();

    const streamCurves: THREE.CatmullRomCurve3[] = [];
    for (let sIdx = 0; sIdx < streamOffsets.length; sIdx++) {
      const off = streamOffsets[sIdx];
      if (!off) continue;
      const pts: THREE.Vector3[] = [];
      const steps = 18;
      for (let j = 0; j <= steps; j++) {
        const u = j / steps;
        corridorCurve.getPointAt(u, tmpP);
        corridorCurve.getTangentAt(u, tmpT);
        tmpR.crossVectors(tmpT, worldUp).normalize();
        tmpU.crossVectors(tmpR, tmpT).normalize();
        // Four separate streams converge smoothly into one unified spine right at u = 0.55.
        const spread = 1 - THREE.MathUtils.smoothstep(u, 0.16, 0.62);
        const pt = tmpP
          .clone()
          .addScaledVector(tmpR, off[0] * spread)
          .addScaledVector(tmpU, off[1] * spread - 1.6 * (1 - spread));
        pts.push(pt);
      }
      const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      streamCurves.push(c);
      const col = new THREE.Color(streamColors[sIdx] ?? '#51e4dc');
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(c, 96, 0.055, 6, false),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: col },
            uTime: streamUniforms.uTime,
            uOrder: streamUniforms.uOrder,
          },
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            precision highp float;
            uniform vec3 uColor;
            uniform float uTime, uOrder;
            varying vec2 vUv;
            void main() {
              float merged = smoothstep(0.45, 0.68, vUv.x);
              vec3 unified = vec3(0.32, 0.9, 0.86);
              vec3 col = mix(uColor, unified, merged);
              // Continuous live traffic packets flowing along the ribbon without ever stopping.
              float traffic = pow(0.5 + 0.5 * sin(vUv.x * 48.0 - uTime * 5.2), 5.0);
              float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
              float a = (0.48 + 0.95 * traffic) * ends * (0.65 + 0.35 * uOrder);
              gl_FragColor = vec4(col * a * 1.45, clamp(a, 0.0, 1.0));
            }
          `,
        }),
      );
      tube.frustumCulled = false;
      group.add(tube);
    }

    // Precompute world anchor points for the 4 audited Rainforest metric pins.
    const pinWorlds = METRIC_PINS.map((pin) => {
      corridorCurve.getPointAt(pin.frac, tmpP);
      corridorCurve.getTangentAt(pin.frac, tmpT);
      tmpR.crossVectors(tmpT, worldUp).normalize();
      tmpU.crossVectors(tmpR, tmpT).normalize();
      return tmpP.clone().addScaledVector(tmpR, pin.offset[0]).addScaledVector(tmpU, pin.offset[1]);
    });

    const dummy = new THREE.Object3D();
    const baseColor = new THREE.Color();
    const chaosColor = new THREE.Color('#4a4650');
    const goldColor = new THREE.Color('#ffb85c');
    const tealColor = new THREE.Color('#51e4dc');
    const projVec = new THREE.Vector3();
    let gutsEverUnlocked = false;

    return {
      group,
      update(f) {
        // Inside / Outside unlocks once entering Five years in flight and stays available on the
        // return flight (all the way back to the church and portrait) so visitors can inspect the
        // structures and suit from the inside. Hide only on the final photograph print.
        if (f.k >= kIn - 0.35) gutsEverUnlocked = true;
        const canUnlock = gutsEverUnlocked && f.k < kPhoto - 0.35;
        const guts = updateInsideOutside({
          dt: f.dt,
          time: f.time,
          origin: f.body,
          canUnlock,
          reduced,
        });

        // Reveal the church's beam-and-column structural joints only in Inside / Outside view.
        const jointAlpha = guts;
        jointsGroup.visible = jointAlpha > 0.015;
        jointMat.opacity = Math.min(0.92, jointAlpha * 0.92);
        jointMat.depthWrite = jointAlpha > 0.75;

        // Keep Five years in flight shards hidden until after Opus's Laravel test table clears
        // (test finishes at kTest + 0.95 -> right before rebuildIn), so no rebuild plates ever
        // occlude the test table in flight.
        const visible = f.k > kIn - 0.15 && f.k < kDawn + 0.6;
        group.visible = visible;

        // Progress normalized across rebuildIn..rebuildOut (0..1)
        const progress = THREE.MathUtils.clamp((f.k - kIn) / Math.max(0.01, kOut - kIn), -0.3, 1.3);

        const dustEnv =
          THREE.MathUtils.smoothstep(f.k, kIn - 0.12, kIn + 0.35) *
          (1 - THREE.MathUtils.smoothstep(f.k, kOut + 0.1, kDawn - 0.2));
        const speedBoost = 0.58 + 0.42 * Math.min(1, Math.abs(f.speed) * 14);
        flightDust.update(f, visible ? dustEnv * speedBoost : 0);

        if (visible) {
          const animTime = reduced ? 0 : f.time;
          streamUniforms.uTime.value = animTime;
          streamUniforms.uOrder.value = THREE.MathUtils.smoothstep(f.k, kIn - 0.5, kMid);

          for (let i = 0; i < shardCount; i++) {
            const spec = specs[i];
            if (!spec) continue;
            corridorCurve.getPointAt(spec.frac, tmpP);
            corridorCurve.getTangentAt(spec.frac, tmpT);
            tmpR.crossVectors(tmpT, worldUp).normalize();
            tmpU.crossVectors(tmpR, tmpT).normalize();

            // Each ring settles cleanly from legacy chaos into a calm, stationary architectural
            // lattice before the `rebuild` stop; when Inside / Outside opens (`guts`), the outer
            // lattice parts gently outward so the church beam-and-column joint stands unmistakably.
            const order = THREE.MathUtils.smoothstep(progress, spec.frac - 0.42, spec.frac - 0.1);
            const calmSpin = 1 - order * 0.92;
            const orbitAngle = spec.angle + animTime * 0.08 * calmSpin * (spec.accent ? 1 : -0.6);
            const r = spec.radius + (1 - order) * 4.0 + guts * 3.4;

            dummy.position
              .copy(tmpP)
              .addScaledVector(tmpR, Math.cos(orbitAngle) * r)
              .addScaledVector(tmpU, Math.sin(orbitAngle) * r)
              .addScaledVector(spec.chaosOffset, 1 - order);

            dummy.rotation.set(
              THREE.MathUtils.lerp(spec.chaosRot.x + animTime * 0.16 * calmSpin, 0, order),
              THREE.MathUtils.lerp(spec.chaosRot.y + animTime * 0.14 * calmSpin, orbitAngle, order),
              THREE.MathUtils.lerp(spec.chaosRot.z, orbitAngle + Math.PI / 2, order),
            );
            dummy.scale.copy(spec.scale).multiplyScalar((0.75 + order * 0.32) * (1 - guts * 0.25));
            dummy.updateMatrix();
            shards.setMatrixAt(i, dummy.matrix);

            baseColor.copy(chaosColor).lerp(spec.accent ? goldColor : tealColor, order * 0.92);
            shards.setColorAt(i, baseColor);
          }
          shards.instanceMatrix.needsUpdate = true;
          if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
        }

        // Synchronize audited metric pins (projected on desktop with guaranteed anti-overlap
        // separation, and safe non-overlapping stack on mobile).
        const w = window.innerWidth;
        const h = window.innerHeight;
        const narrow = w < 768;
        const live = document.querySelector<HTMLElement>('[data-lx]')?.dataset['state'] === 'live';
        const desktopPlaced: Array<{ el: HTMLElement; sx: number; sy: number; idx: number }> = [];

        for (let i = 0; i < METRIC_PINS.length; i++) {
          const pin = METRIC_PINS[i];
          const el = pin ? pinEls.get(pin.id) : undefined;
          const anchor = pinWorlds[i];
          if (!pin || !el || !anchor) continue;
          const [a, b, c, d] = pin.window;
          const vis =
            live && visible
              ? THREE.MathUtils.smoothstep(progress, a, b) *
                (1 - THREE.MathUtils.smoothstep(progress, c, d))
              : 0;
          if (vis < 0.02) {
            el.style.opacity = '0';
            continue;
          }
          el.style.opacity = vis.toFixed(3);
          if (narrow) {
            el.style.transform = '';
          } else {
            projVec.copy(anchor).project(f.camera);
            if (projVec.z > 1) {
              el.style.opacity = '0';
              continue;
            }
            // Clamp strictly inside the central-upper safe canvas zone so pins never collide with
            // the bottom-left story text, right-side chapters list, or the astronaut's silhouette.
            const sx = Math.max(250, Math.min(w - 390, (projVec.x * 0.5 + 0.5) * w));
            const sy = Math.max(126, Math.min(h - 400, (-projVec.y * 0.5 + 0.5) * h));
            desktopPlaced.push({ el, sx, sy, idx: i });
          }
        }

        if (!narrow && desktopPlaced.length > 1) {
          desktopPlaced.sort((a, b) => a.sy - b.sy || a.idx - b.idx);
          const minXGap = 310;
          const minYGap = 78;
          const maxY = Math.max(220, h - 380);
          for (let i = 0; i < desktopPlaced.length; i++) {
            const cur = desktopPlaced[i];
            if (!cur) continue;
            for (let j = 0; j < i; j++) {
              const prev = desktopPlaced[j];
              if (!prev) continue;
              if (Math.abs(cur.sx - prev.sx) < minXGap && Math.abs(cur.sy - prev.sy) < minYGap) {
                cur.sy = Math.min(maxY, prev.sy + minYGap);
              }
            }
          }
        }

        for (const placed of desktopPlaced) {
          placed.el.style.transform = `translate3d(${placed.sx.toFixed(1)}px, ${placed.sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      },
    };
  },
};
