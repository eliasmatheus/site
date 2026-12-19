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
  step: string;
  title: string;
  colorHex: string;
  radius: number;
}

const GATES: readonly GateSpec[] = [
  {
    knot: 'gate1',
    step: '2020 / 01',
    title: 'Four months of nights',
    colorHex: '#ffb347',
    radius: 4.8,
  },
  {
    knot: 'liftoff',
    step: '2020 / 02',
    title: 'The second mile',
    colorHex: '#ff633d',
    radius: 5.4,
  },
  {
    knot: 'gate3',
    step: '2020 / 03',
    title: 'The offer arrived',
    colorHex: '#51e4dc',
    radius: 5.8,
  },
];

function createLabelPlate(step: string, title: string, accent: string): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(7, 19, 32, 0.62)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(10, 14, canvas.width - 20, canvas.height - 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.font = '500 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = accent;
    ctx.fillText(step, 36, 60);

    ctx.font = '500 34px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fff7ed';
    ctx.fillText(title, 36, 108);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(3.85, 1.08), mat);
}

export const liftoff: StageModule = {
  id: 'liftoff',
  owner: 'neon',
  create(ctx) {
    const { mobile, reduced } = ctx;
    const group = new THREE.Group();

    const flightDust = createParticles(ctx, {
      count: 3000,
      center: new THREE.Vector3(0, 125, -188),
      size: new THREE.Vector3(36, 26, 44),
      colors: [PALETTE.apricot, PALETTE.amber, PALETTE.coral],
      px: 3.3,
      drift: 0.65,
      twinkle: 0.68,
      pointer: 1.1,
      follow: true,
      gain: 1.3,
    });
    group.add(flightDust.points);
    const gateUniforms: Array<{ uTime: { value: number }; uPulse: { value: number } }> = [];
    const gateGroups: Array<{
      knot: number;
      root: THREE.Group;
      outer: THREE.Mesh;
      ghostA: THREE.Mesh;
      ghostB: THREE.Mesh;
      ghostMat: THREE.MeshBasicMaterial;
      label: THREE.Mesh;
    }> = [];

    // 1. Three sculpted luminous gateways along the curved 2020 climb.
    for (let i = 0; i < GATES.length; i++) {
      const spec = GATES[i];
      if (!spec) continue;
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

      const color = new THREE.Color(spec.colorHex);
      const u = { uTime: { value: 0 }, uPulse: { value: 0 } };
      gateUniforms.push(u);

      // Primary glowing optical ring with traveling arc pulse.
      const coreRing = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius, 0.065, 10, 120),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: color },
            uTime: u.uTime,
            uPulse: u.uPulse,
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
            uniform float uTime, uPulse;
            varying vec2 vUv;
            void main() {
              float arc = 0.62 + 0.38 * sin(vUv.x * 12.566 - uTime * 2.6);
              float hot = pow(0.5 + 0.5 * sin(vUv.x * 6.283 + uTime * 1.4), 6.0);
              vec3 col = mix(uColor, vec3(1.0, 0.96, 0.88), hot * 0.65);
              float gain = (1.35 + uPulse * 1.25) * arc;
              gl_FragColor = vec4(col * gain, 0.92);
            }
          `,
        }),
      );

      // Soft outer optical halo & segmented precision telemetry arc.
      const outerHalo = new THREE.Mesh(
        new THREE.RingGeometry(spec.radius * 0.94, spec.radius * 1.32, 96, 1),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: color },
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
              float ring = exp(-pow((r - ${(spec.radius * 1.04).toFixed(2)}) / 0.52, 2.0));
              float ticks = smoothstep(0.65, 0.95, sin(ang * 24.0 + uTime * 0.5));
              float a = ring * (0.28 + 0.22 * ticks) * (0.75 + uPulse * 0.7);
              gl_FragColor = vec4(uColor * a * 1.6, a);
            }
          `,
        }),
      );

      // Double offset registration contours that converge into sharp coincidence as he passes
      // (refining every design until it snaps right).
      const ghostMat = new THREE.MeshBasicMaterial({
        color: color.clone().lerp(new THREE.Color('#fff4df'), 0.45),
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ghostGeo = new THREE.TorusGeometry(spec.radius * 1.01, 0.032, 8, 96);
      const ghostA = new THREE.Mesh(ghostGeo, ghostMat);
      const ghostB = new THREE.Mesh(ghostGeo, ghostMat);

      // Floating holographic milestone label tucked inside the upper-left rim (local +X is
      // screen-left along the climb) so it stays 100% framed on desktop and narrow mobile screens.
      const label = createLabelPlate(spec.step, spec.title, spec.colorHex);
      label.position.set(spec.radius * 0.46, spec.radius * 0.52, 0.5);

      gateRoot.add(coreRing, outerHalo, ghostA, ghostB, label);
      group.add(gateRoot);
      gateGroups.push({
        knot: k,
        root: gateRoot,
        outer: outerHalo,
        ghostA,
        ghostB,
        ghostMat,
        label,
      });
    }

    // 2. Ascending velocity light-drop streaks streaming upward along the 2020 climb.
    const dropCount = mobile ? 340 : 680;
    const dropPos = new Float32Array(dropCount * 3);
    const dropSeed = new Float32Array(dropCount * 3);
    const kStart = knotIndex('above');
    const kEnd = knotIndex('rebuildIn');
    const pA = new THREE.Vector3(...(KNOTS[kStart]?.at ?? [0, 89, -142]));
    const pB = new THREE.Vector3(...(KNOTS[kEnd]?.at ?? [-4.6, 173, -244]));

    let seed = 2020;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < dropCount; i++) {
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

    const from = knotIndex('above');
    const to = knotIndex('pages');

    return {
      group,
      update(f) {
        group.visible = f.k > from - 1.2 && f.k < to + 0.25;
        if (!group.visible) return;
        const dustEnv =
          THREE.MathUtils.smoothstep(f.k, from - 1.15, from - 0.3) *
          (1 - THREE.MathUtils.smoothstep(f.k, to - 0.45, to + 0.2));
        const speedBoost = 0.58 + 0.42 * Math.min(1, Math.abs(f.speed) * 14);
        flightDust.update(f, dustEnv * speedBoost);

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
          if (!reduced) {
            g.outer.rotation.z = t * (i % 2 === 0 ? 0.16 : -0.14);
          }
          // Double contours pull together from +/-0.95 m into exact coincidence as Elias arrives.
          const align = THREE.MathUtils.smoothstep(f.k, g.knot - 1.25, g.knot - 0.06);
          const sep = (1 - align) * 0.95;
          g.ghostA.position.set(sep, sep * 0.45, sep * 0.6);
          g.ghostB.position.set(-sep, -sep * 0.45, -sep * 0.6);
          const lockFlash = Math.exp(-Math.pow((align - 0.96) / 0.12, 2));
          g.ghostMat.opacity = 0.28 + 0.48 * (1 - align) + 0.35 * lockFlash;
          // Keep milestone labels readable from the camera approach without occluding the center.
          g.label.lookAt(f.camera.position);
          const labelVis =
            THREE.MathUtils.smoothstep(f.k, g.knot - 1.5, g.knot - 0.4) *
            (1 - THREE.MathUtils.smoothstep(f.k, g.knot + 0.35, g.knot + 1.1));
          (g.label.material as THREE.MeshBasicMaterial).opacity = labelVis * 0.92;
          g.label.visible = labelVis > 0.02;
        }
      },
    };
  },
};
