/**
 * Rigor: a dead-straight locked corridor for the dental software company's strict code standards,
 * mandatory unit tests and pull request gates. Three mechanical nine-blade iris diaphragms stand
 * closed in lilac ahead of Elias; each gate flashes emerald-green as tests pass and its
 * overlapping blades rotate smoothly open just in time for him to fly through.
 *
 * Blade polar overlap math informed by glsl-studies optics/lib/11_overlapping_blades_of_a_variable_iris.glsl
 * (original GLSL implementation written for Three.js WebGL).
 *
 * Owner: Neon (the locked rail and variable iris gates), Astra (lilac light).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { createParticles } from '../core/particles';
import { KNOTS } from '../flight/route';
import { PALETTE } from '../image/palette';
import { attachInsideOutside } from './inside-outside';

interface IrisGate {
  t: number;
  uniforms: {
    uOpen: { value: number };
    uLight: { value: number };
    uPass: { value: number };
    uTime: { value: number };
  };
}

export const rigor: StageModule = {
  id: 'rigor',
  owner: 'neon',
  create(ctx) {
    const { reduced } = ctx;
    const group = new THREE.Group();

    const flightDust = createParticles(ctx, {
      count: 2400,
      center: new THREE.Vector3(0, 224, -324),
      size: new THREE.Vector3(28, 20, 44),
      colors: [PALETTE.lilac, PALETTE.pink],
      px: 2.8,
      drift: 0.38,
      twinkle: 0.65,
      pointer: 1.0,
      follow: true,
      gain: 1.22,
    });
    group.add(flightDust.points);

    const kOut = knotIndex('rebuildOut');
    const kRigor = knotIndex('rigor');
    const kScale = knotIndex('scale');

    const pOut = new THREE.Vector3(...(KNOTS[kOut]?.at ?? [-3.4, 214, -306]));
    const pScale = new THREE.Vector3(...(KNOTS[kScale]?.at ?? [1.8, 230, -332]));

    // Lock the corridor axis squarely along the Rigor leg (zero lateral slack).
    const axis = pScale.clone().sub(pOut);
    const len = axis.length();
    const dir = axis.clone().normalize();
    const mid = pOut.clone().lerp(pScale, 0.5);

    // 1. Four razor-straight orthogonal guide rails + periodic rectangular ribs framing the
    // locked zero-slack corridor so the strict straight rail reads clearly around the irises.
    const railGroup = new THREE.Group();
    railGroup.position.copy(mid);
    railGroup.lookAt(pScale);

    const railMat = new THREE.MeshStandardMaterial({
      color: '#d8cef6',
      transparent: true,
      depthWrite: false,
      roughness: 0.22,
      metalness: 0.72,
      emissive: '#6e52c8',
      emissiveIntensity: 1.15,
    });
    attachInsideOutside(railMat);

    const railGeo = new THREE.BoxGeometry(0.1, 0.1, len * 0.96);
    const corners: readonly (readonly [number, number])[] = [
      [-3.9, 3.2],
      [3.9, 3.2],
      [-3.9, -3.2],
      [3.9, -3.2],
    ];
    for (const [cx, cy] of corners) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(cx, cy, 0);
      railGroup.add(rail);
    }

    // Orthogonal structural ribs linking the four rails into an unmistakable rigid tunnel.
    const ribMat = new THREE.MeshBasicMaterial({
      color: '#b8a2f8',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const hRibGeo = new THREE.BoxGeometry(7.8, 0.045, 0.045);
    const vRibGeo = new THREE.BoxGeometry(0.045, 6.4, 0.045);
    const ribCount = 7;
    for (let i = 0; i < ribCount; i++) {
      const z = (i / (ribCount - 1) - 0.5) * len * 0.88;
      const top = new THREE.Mesh(hRibGeo, ribMat);
      top.position.set(0, 3.2, z);
      const bot = new THREE.Mesh(hRibGeo, ribMat);
      bot.position.set(0, -3.2, z);
      const left = new THREE.Mesh(vRibGeo, ribMat);
      left.position.set(-3.9, 0, z);
      const right = new THREE.Mesh(vRibGeo, ribMat);
      right.position.set(3.9, 0, z);
      railGroup.add(top, bot, left, right);
    }
    group.add(railGroup);

    // 2. Three nine-blade mechanical variable iris diaphragms along the straight rail.
    const gateFracs = [0.28, 0.52, 0.76];
    const gates: IrisGate[] = [];
    const irisGeo = new THREE.PlaneGeometry(8.8, 8.8);

    for (const frac of gateFracs) {
      const uniforms = {
        uOpen: { value: 0 },
        uLight: { value: 1 },
        uPass: { value: 0 },
        uTime: { value: 0 },
      };

      const iris = new THREE.Mesh(
        irisGeo,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms,
          vertexShader: `
            varying vec2 vP;
            void main() {
              vP = position.xy / 4.4;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            precision highp float;
            uniform float uOpen;
            uniform float uLight;
            uniform float uPass;
            uniform float uTime;
            varying vec2 vP;

            const float TAU = 6.2831853;
            const float BLADES = 9.0;

            // Each projection carries the same concentric gauge and etched ticks.
            float gauge(vec2 p) {
              float radius = length(p);
              float tick = abs(fract(atan(p.y,p.x) * 36. / TAU + .5) - .5);
              float line = abs(radius - .69);
              float aa = max(.003, fwidth(radius));
              return max(1. - smoothstep(.004,.004+aa,line),
                (1.-smoothstep(.035,.09,tick)) * (1.-smoothstep(.035,.045,line)));
            }
            void main() {
              float r = length(vP);
              if (r > 1.0) discard;

              // Inner aperture grows cleanly from tight locked iris (0.09) to wide open (0.80).
              float aperture = mix(0.09, 0.80, uOpen);
              float ang = atan(vP.y, vP.x);

              // Nine overlapping shutter blades pivoting around the outer bezel.
              float sector = TAU / BLADES;
              float twist = mix(0.68, 0.08, uOpen);
              float localA = mod(ang + r * twist + uOpen * 0.45 + TAU, sector);
              float bladeEdge = min(localA, sector - localA) * max(r, 0.15);
              float seam = 1.0 - smoothstep(0.008, 0.022, bladeEdge);

              // Crisp outer bezel + inner aperture ring.
              float bezel = smoothstep(0.86, 0.90, r) * (1.0 - smoothstep(0.97, 1.0, r));
              float innerRim = exp(-pow((r - aperture) / 0.024, 2.0));
              float inBlades = smoothstep(aperture - 0.015, aperture + 0.012, r) * (1.0 - smoothstep(0.96, 1.0, r));

              // The violet and blue gauges register in white before the iris opens.
              vec2 shift = vec2(.095,-.042) * (1. - smoothstep(0.,.75,uPass));
              float a = gauge(vP - shift);
              float b = gauge(vP + shift);
              vec3 marks = vec3(.69,.29,1.) * a + vec3(.23,.62,1.) * b;
              marks = mix(marks, vec3(1.4,1.55,1.7), min(a,b));
              vec3 lockCol = vec3(.56,.29,.94);
              vec3 passCol = vec3(0.24, 0.96, 0.56);
              vec3 signal = mix(lockCol, passCol, uPass);

              vec3 bladeMetal = vec3(0.015, 0.009, 0.046) + vec3(0.065, 0.044, 0.13) * (localA / sector);
              float scan = 0.78 + 0.22 * sin(r * 24.0 - uTime * 3.5);
              vec3 col = bladeMetal * inBlades
                + signal * (innerRim * 1.45 + bezel * 0.85 + seam * 0.55 * inBlades) * scan
                + marks * (1. - .86 * uOpen);

              float alpha = clamp(inBlades * 0.82 + innerRim * 0.95 + bezel * 0.9 + max(a,b) * (1. - .86 * uOpen), 0.0, 0.95);
              if (alpha < 0.01) discard;
              float clearance = smoothstep(1.7, 5.4, 1.0 / gl_FragCoord.w);
              gl_FragColor = vec4(col, alpha * uLight * clearance);
            }
          `,
        }),
      );
      iris.position.copy(pOut).lerp(pScale, frac);
      iris.lookAt(pScale);
      group.add(iris);
      gates.push({ t: frac, uniforms });
    }

    const tmp = new THREE.Vector3();

    return {
      group,
      update(f) {
        group.visible = f.k > kRigor - 1.5 && f.k < kScale + 1.1;
        if (!group.visible) return;

        const dustEnv =
          THREE.MathUtils.smoothstep(f.k, kRigor - 1.35, kRigor - 0.5) *
          (1 - THREE.MathUtils.smoothstep(f.k, kScale + 0.4, kScale + 1.05));
        const speedBoost = 0.58 + 0.42 * Math.min(1, Math.abs(f.speed) * 14);
        flightDust.update(f, dustEnv * speedBoost);

        // Let the projections and rail light die away before the first AI line.
        const light = 1 - THREE.MathUtils.smoothstep(f.k, kRigor + 0.18, kRigor + 0.4);
        railMat.opacity = light;
        ribMat.opacity = 0.26 * light;
        const along = tmp.copy(f.body).sub(pOut).dot(dir) / Math.max(0.01, len);
        const t = reduced ? 1 : f.time;

        for (const g of gates) {
          g.uniforms.uLight.value = light;
          g.uniforms.uTime.value = t;
          // Signal snaps emerald-green first (tests pass), then the 9 blades swing wide open.
          const pass = THREE.MathUtils.smoothstep(along, g.t - 0.26, g.t - 0.16);
          const open = THREE.MathUtils.smoothstep(along, g.t - 0.19, g.t - 0.04);
          g.uniforms.uPass.value = pass;
          g.uniforms.uOpen.value = open;
        }
      },
    };
  },
};
