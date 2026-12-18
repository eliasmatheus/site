/**
 * Rigor: a dead-straight locked corridor for the dental software company's strict code standards,
 * mandatory unit tests and pull request gates. Three mechanical nine-blade iris diaphragms stand
 * closed in crimson-amber ahead of Elias; each gate flashes emerald-green as tests pass and its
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
import { KNOTS } from '../flight/route';
import { attachInsideOutside } from './inside-outside';

interface IrisGate {
  t: number;
  uniforms: {
    uOpen: { value: number };
    uPass: { value: number };
    uTime: { value: number };
  };
}

export const rigor: StageModule = {
  id: 'rigor',
  owner: 'neon',
  create({ reduced }) {
    const group = new THREE.Group();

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
            uniform float uPass;
            uniform float uTime;
            varying vec2 vP;

            const float TAU = 6.2831853;
            const float BLADES = 9.0;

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

              // Two slightly displaced registration crosshairs converging to cold white as tests pass.
              float shift = (1.0 - uPass) * 0.06;
              float crossA = (1.0 - smoothstep(0.004, 0.012, abs(vP.x - shift))) + (1.0 - smoothstep(0.004, 0.012, abs(vP.y + shift)));
              float crossB = (1.0 - smoothstep(0.004, 0.012, abs(vP.x + shift))) + (1.0 - smoothstep(0.004, 0.012, abs(vP.y - shift)));
              float reticle = clamp(max(crossA, crossB), 0.0, 1.0) * smoothstep(0.55, 0.12, r) * (1.0 - uOpen * 0.85);

              // Palette: dark lilac-slate blade metal; crimson-amber when locked, emerald-green on pass.
              vec3 lockCol = vec3(1.0, 0.34, 0.28);
              vec3 passCol = vec3(0.24, 0.96, 0.56);
              vec3 signal = mix(lockCol, passCol, uPass);

              vec3 bladeMetal = vec3(0.08, 0.07, 0.14) + vec3(0.04, 0.03, 0.08) * (localA / sector);
              float scan = 0.78 + 0.22 * sin(r * 24.0 - uTime * 3.5);
              vec3 col = bladeMetal * inBlades
                + signal * (innerRim * 1.45 + bezel * 0.85 + seam * 0.55 * inBlades) * scan
                + mix(vec3(0.75, 0.68, 1.0), vec3(0.96, 0.99, 1.0), uPass) * reticle * 0.65;

              float alpha = clamp(inBlades * 0.82 + innerRim * 0.95 + bezel * 0.9 + reticle * 0.45, 0.0, 0.95);
              if (alpha < 0.01) discard;
              gl_FragColor = vec4(col, alpha);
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

        const along = tmp.copy(f.body).sub(pOut).dot(dir) / Math.max(0.01, len);
        const t = reduced ? 1 : f.time;

        for (const g of gates) {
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
