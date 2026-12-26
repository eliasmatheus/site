/**
 * The take-off, still 2020: punching out above the cloud sea through three luminous gateways,
 * one for each leap of that year (intro to computing, frontend bootcamp, first job in tech),
 * surrounded by ascending speed-streaks and the first architectural plates crossing the lens.
 *
 * Owner: Neon (the flight and what is met along the way).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { createParticles } from '../core/particles';
import { KNOTS } from '../flight/route';
import { PALETTE } from '../image/palette';
import { attachInsideOutside } from './inside-outside';

interface GateSpec {
  knot: string;
  colorHex: string;
  radius: number;
}

const GATES: readonly GateSpec[] = [
  {
    knot: 'gate1',
    colorHex: '#ffb347',
    radius: 4.8,
  },
  {
    knot: 'liftoff',
    colorHex: '#ff633d',
    radius: 5.4,
  },
  {
    knot: 'gate3',
    colorHex: '#51e4dc',
    radius: 5.8,
  },
];

export const liftoff: StageModule = {
  id: 'liftoff',
  owner: 'neon',
  create(ctx) {
    const { mobile, reduced } = ctx;
    const group = new THREE.Group();

    // A few sparks of light, not a snowstorm over the clouds (Opus, integration).
    const flightDust = createParticles(ctx, {
      count: 700,
      center: new THREE.Vector3(0, 125, -188),
      size: new THREE.Vector3(36, 26, 44),
      colors: [PALETTE.apricot, PALETTE.amber, PALETTE.coral],
      px: 2.4,
      drift: 0.65,
      twinkle: 0.68,
      pointer: 1.1,
      follow: true,
      gain: 0.7,
    });
    group.add(flightDust.points);
    const gateUniforms: Array<{ uTime: { value: number }; uPulse: { value: number } }> = [];
    const gateGroups: Array<{
      knot: number;
      root: THREE.Group;
      outer: THREE.Mesh;
      ghostA: THREE.Mesh;
      ghostB: THREE.Mesh;
      ghostOpacity: { value: number };
    }> = [];

    // 1. Three sculpted luminous gateways along the curved 2020 climb. Mobile uses tighter radii
    // (0.58x) so every double-contour arch stays cleanly inside the 390x844 frame.
    const rScale = mobile ? 0.58 : 1;
    for (let i = 0; i < GATES.length; i++) {
      const spec = GATES[i];
      if (!spec) continue;
      const radius = spec.radius * rScale;
      const k = knotIndex(spec.knot);
      const here = new THREE.Vector3(...(KNOTS[k]?.at ?? [0, 120, -180]));
      const prev = new THREE.Vector3(...(KNOTS[Math.max(0, k - 1)]?.at ?? [0, 100, -160]));
      const next = new THREE.Vector3(
        ...(KNOTS[Math.min(KNOTS.length - 1, k + 1)]?.at ?? [0, 140, -200]),
      );
      const tangent = next.clone().sub(prev).normalize();

      const gateRoot = new THREE.Group();
      gateRoot.position.copy(here);
      gateRoot.lookAt(here.clone().add(tangent));

      const u = { uTime: { value: 0 }, uPulse: { value: 0 } };
      gateUniforms.push(u);

      // Primary sweeping open luminous arcs (neon/04-decolagem-anel-de-diamante.png): warm golden
      // diamond-ring outer arc tapering cleanly near the top/bottom poles so left and right crescents
      // frame Elias above the clouds rather than forming closed bullseye circles.
      const coreRing = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.068, 10, 128),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: new THREE.Color('#ffd992') },
            uTime: u.uTime,
            uPulse: u.uPulse,
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vLocal;
            void main() {
              vUv = uv;
              vLocal = position;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            precision highp float;
            uniform vec3 uColor;
            uniform float uTime, uPulse;
            varying vec2 vUv;
            varying vec3 vLocal;
            void main() {
              float ang = atan(vLocal.y, vLocal.x);
              // Open crescent arcs: bright along left and right limbs, fading gracefully to 0 at poles.
              float sideArc = smoothstep(0.18, 0.52, abs(cos(ang)));
              float shimmer = 0.72 + 0.28 * sin(ang * 4.0 - uTime * 1.8);
              float hot = pow(max(0.0, cos(ang - 0.55)), 6.0) + pow(max(0.0, cos(ang + 2.55)), 6.0);
              vec3 col = mix(uColor, vec3(1.0, 0.98, 0.93), clamp(hot * 0.75, 0.0, 1.0));
              float gain = (1.35 + uPulse * 1.15) * shimmer * sideArc;
              gl_FragColor = vec4(col * gain, 0.94 * sideArc);
            }
          `,
        }),
      );

      // Soft outer optical halo & delicate sparkling crescent glow matching the open limbs.
      const outerHalo = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.92, radius * 1.28, 96, 1),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: new THREE.Color('#ffba66') },
            uTime: u.uTime,
            uPulse: u.uPulse,
          },
          vertexShader: `
            varying vec2 vPos;
            void main() {
              vPos = position.xy;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            precision highp float;
            uniform vec3 uColor;
            uniform float uTime, uPulse;
            varying vec2 vPos;
            void main() {
              float r = length(vPos);
              float ang = atan(vPos.y, vPos.x);
              float sideArc = smoothstep(0.16, 0.52, abs(cos(ang)));
              float ring = exp(-pow((r - ${(radius * 1.02).toFixed(2)}) / 0.48, 2.0));
              float dust = 0.72 + 0.28 * sin(ang * 28.0 + uTime * 0.6);
              float a = ring * sideArc * dust * (0.34 + uPulse * 0.36);
              gl_FragColor = vec4(uColor * a * 1.65, a);
            }
          `,
        }),
      );

      // Paired inner cool cyan-ice open crescent arc (the second arc of the diamond-ring climb)
      // pulling closer to the warm golden outer arc as Elias ascends past each gate.
      const ghostMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uOpacity: { value: 0.85 },
          uTime: u.uTime,
        },
        vertexShader: `
          varying vec3 vLocal;
          void main() {
            vLocal = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform float uOpacity, uTime;
          varying vec3 vLocal;
          void main() {
            float ang = atan(vLocal.y, vLocal.x);
            float sideArc = smoothstep(0.22, 0.58, abs(cos(ang)));
            float pulse = 0.82 + 0.18 * sin(ang * 3.0 + uTime * 1.5);
            vec3 col = mix(vec3(0.36, 0.88, 1.0), vec3(0.9, 0.98, 1.0), 0.38);
            float a = sideArc * pulse * uOpacity;
            gl_FragColor = vec4(col * a * 1.75, a);
          }
        `,
      });
      const ghostGeo = new THREE.TorusGeometry(radius * 0.9, 0.048, 8, 96);
      const ghostA = new THREE.Mesh(ghostGeo, ghostMat);
      const ghostB = new THREE.Mesh(ghostGeo, ghostMat);

      // No text plates (final script): the rings and the double contours carry the climb.
      // Thin arcs that frame him, no wide milky halo (Opus, integration).
      outerHalo.visible = false;
      gateRoot.add(coreRing, outerHalo, ghostA, ghostB);
      group.add(gateRoot);
      gateGroups.push({
        knot: k,
        root: gateRoot,
        outer: outerHalo,
        ghostA,
        ghostB,
        ghostOpacity: ghostMat.uniforms['uOpacity'] as { value: number },
      });
    }

    // 2. Ascending velocity light-drop streaks + vertical golden star-spark column along the
    // Moment 1 sunlit climb (runs -> burst -> above, astra/03-it-ran-depois.png).
    const dropCount = mobile ? 110 : 220;
    const dropPos = new Float32Array(dropCount * 3);
    const dropSeed = new Float32Array(dropCount * 3);
    const kRuns = knotIndex('runs');
    const kStart = knotIndex('above');
    const kEnd = knotIndex('rebuildIn');
    const pRuns = new THREE.Vector3(...(KNOTS[kRuns]?.at ?? [0.7, 25, -158]));
    const pA = new THREE.Vector3(...(KNOTS[kStart]?.at ?? [0.6, 94, -152]));
    const pB = new THREE.Vector3(...(KNOTS[kEnd]?.at ?? [-4.6, 173, -244]));

    let seed = 2020;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const columnCount = Math.floor(dropCount * 0.16);
    for (let i = 0; i < dropCount; i++) {
      if (i < columnCount) {
        // Rising vertical column of warm golden stars leading upward through the Moment 1 clouds.
        const f = i / Math.max(1, columnCount - 1);
        dropPos[i * 3] = THREE.MathUtils.lerp(pRuns.x + 2.8, pA.x + 1.4, f) + (rand() - 0.5) * 0.35;
        dropPos[i * 3 + 1] = THREE.MathUtils.lerp(pRuns.y - 16, pA.y + 8, f);
        dropPos[i * 3 + 2] = THREE.MathUtils.lerp(pRuns.z - 6, pA.z - 8, f) + (rand() - 0.5) * 0.35;
        dropSeed[i * 3] = rand();
        dropSeed[i * 3 + 1] = 0.85 + rand() * 0.35;
        dropSeed[i * 3 + 2] = 0.08;
      } else {
        const f = rand();
        const px = THREE.MathUtils.lerp(pA.x, pB.x, f) + (rand() - 0.5) * 44;
        const py = THREE.MathUtils.lerp(pA.y, pB.y, f) + (rand() - 0.5) * 18;
        const pz = THREE.MathUtils.lerp(pA.z, pB.z, f) + (rand() - 0.5) * 26;
        dropPos[i * 3] = px;
        dropPos[i * 3 + 1] = py;
        dropPos[i * 3 + 2] = pz;
        dropSeed[i * 3] = rand();
        dropSeed[i * 3 + 1] = rand();
        dropSeed[i * 3 + 2] = f;
      }
    }

    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
    dropGeo.setAttribute('aSeed', new THREE.BufferAttribute(dropSeed, 3));
    const dropUniforms = {
      uTime: { value: 0 },
      uSpeed: { value: 0 },
      uPx: { value: Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2) },
    };
    const drops = new THREE.Points(
      dropGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: dropUniforms,
        vertexShader: `
          attribute vec3 aSeed;
          uniform float uTime, uSpeed, uPx;
          varying float vStage;
          varying float vAlpha;
          void main() {
            vStage = aSeed.z;
            vec3 pos = position;
            float rise = fract(aSeed.x + uTime * (0.04 + aSeed.y * 0.05) * (1.0 + uSpeed * 1.4));
            pos.y += (rise - 0.5) * 18.0;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float dist = max(1.0, -mv.z);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((2.4 + aSeed.y * 5.2) * (1.0 + uSpeed * 0.7) * (28.0 / dist) * uPx, 1.5, 22.0);
            vAlpha = smoothstep(95.0, 18.0, dist) * smoothstep(1.5, 5.0, dist);
          }
        `,
        fragmentShader: `
          precision highp float;
          varying float vStage;
          varying float vAlpha;
          void main() {
            vec2 c = gl_PointCoord - 0.5;
            // Elongate gently vertically to read as rising drops of light.
            float d = length(vec2(c.x * 1.55, c.y * 0.85)) * 2.0;
            if (d > 1.0) discard;
            float core = exp(-d * d * 4.5);
            vec3 c1 = vec3(1.0, 0.72, 0.3);
            vec3 c2 = vec3(1.0, 0.39, 0.24);
            vec3 c3 = vec3(0.32, 0.9, 0.86);
            vec3 col = vStage < 0.5
              ? mix(c1, c2, vStage * 2.0)
              : mix(c2, c3, (vStage - 0.5) * 2.0);
            gl_FragColor = vec4(col * core * vAlpha * 1.35, core * vAlpha);
          }
        `,
      }),
    );
    drops.frustumCulled = false;
    group.add(drops);

    // 3. First floating plates near gate3 foreshadowing Five years in flight (zero empty space).
    const heraldCount = mobile ? 20 : 36;
    const heraldMat = new THREE.MeshStandardMaterial({
      color: '#5ca9c8',
      roughness: 0.28,
      metalness: 0.72,
      emissive: '#0c2638',
      emissiveIntensity: 0.45,
    });
    attachInsideOutside(heraldMat);
    const heralds = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.1, 0.14, 1.7),
      heraldMat,
      heraldCount,
    );
    const k3 = knotIndex('gate3');
    const g3Pos = new THREE.Vector3(...(KNOTS[k3]?.at ?? [5, 149, -214]));
    const dummy = new THREE.Object3D();
    for (let i = 0; i < heraldCount; i++) {
      const ang = (i / heraldCount) * Math.PI * 2 * 2;
      const rad = 8.5 + (i % 4) * 3.1;
      dummy.position.set(
        g3Pos.x + Math.cos(ang) * rad,
        g3Pos.y + 4 + (rand() - 0.5) * 18,
        g3Pos.z - 6 - rand() * 20,
      );
      dummy.rotation.set(rand() * 1.5, ang, rand() * 1.5);
      dummy.scale.set(0.7 + rand() * 0.8, 0.8, 0.7 + rand() * 1.1);
      dummy.updateMatrix();
      heralds.setMatrixAt(i, dummy.matrix);
    }
    heralds.instanceMatrix.needsUpdate = true;
    heralds.frustumCulled = false;
    group.add(heralds);

    const from = knotIndex('runs');
    const to = knotIndex('pages');

    return {
      group,
      update(f) {
        group.visible = f.k > from - 0.4 && f.k < to + 0.25;
        if (!group.visible) return;
        const dustEnv =
          THREE.MathUtils.smoothstep(f.k, from - 0.2, from + 0.8) *
          (1 - THREE.MathUtils.smoothstep(f.k, to - 0.45, to + 0.2));
        const speedBoost = 0.58 + 0.42 * Math.min(1, Math.abs(f.speed) * 14);
        flightDust.update(f, dustEnv * speedBoost);
        // Keep herald plates hidden until passing the upper diamond-ring arcs so Moment 2 sky stays pure.
        heralds.visible = f.k > k3 - 0.15;

        const t = reduced ? 1 : f.time;
        const speedMag = Math.min(1.4, Math.abs(f.speed) * 14);
        dropUniforms.uTime.value = t;
        dropUniforms.uSpeed.value = reduced ? 0 : speedMag;

        for (let i = 0; i < gateGroups.length; i++) {
          const g = gateGroups[i];
          const u = gateUniforms[i];
          if (!g || !u) continue;
          const prox = Math.exp(-Math.pow((f.k - g.knot) / 0.85, 2));
          u.uTime.value = t;
          u.uPulse.value = prox;
          // Paired warm-gold & cool-cyan open arcs pull closer into clean concentric alignment as
          // Elias climbs above the clouds through each gate (zero text plates).
          const align = THREE.MathUtils.smoothstep(f.k, g.knot - 1.25, g.knot - 0.04);
          const startSep = [1.15, 0.78, 0.48][i] ?? 0.78;
          const endSep = [0.22, 0.08, 0][i] ?? 0;
          const sep = THREE.MathUtils.lerp(startSep, endSep, align) * rScale;
          g.ghostA.position.set(sep * 0.65, sep * 0.18, sep * 0.45);
          g.ghostB.position.set(-sep * 0.65, -sep * 0.18, -sep * 0.45);
          const lockFlash = i === 2 ? Math.exp(-Math.pow((align - 0.96) / 0.12, 2)) : 0;
          g.ghostOpacity.value = 0.48 + 0.36 * (1 - align) + 0.32 * lockFlash;
        }
      },
    };
  },
};
