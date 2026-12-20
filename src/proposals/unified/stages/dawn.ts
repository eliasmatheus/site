/**
 * Dawn, today: AI engineer. The ringed planet at (-170, 330, -860) with radius 120, aligned with
 * Astra's sunrise sun (-260, 409, -860) on its upper-left limb: custom GLSL atmospheric crescent,
 * multi-band backlit planetary rings with real planetary shadow across the back arc, and ten
 * luminous companion agent trails fanning out ahead of the astronaut.
 *
 * Owner: Neon (planet/ring geometry, backlit ring shader, multi-agent trails); Astra owns sky sun.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { REJOIN_K } from '../core/bands';
import { knotIndex } from '../core/journey';
import { createParticles } from '../core/particles';
import { KNOTS } from '../flight/route';
import { PALETTE } from '../image/palette';
import { createConductorLayer } from './conductor';
import { getInsideOutsideUniforms } from './inside-outside';

/** Shared planet geometry constants aligned with image/sky.ts uSun (-260, 409, -860). */
const PLANET_CENTER = new THREE.Vector3(-170, 330, -860);
const PLANET_RADIUS = 120;
const RING_INNER = 156;
const RING_OUTER = 318;
const SUN_POS = new THREE.Vector3(-260, 409, -860);

export const dawn: StageModule = {
  id: 'dawn',
  owner: 'neon',
  create(ctx) {
    const { mobile, reduced } = ctx;
    const group = new THREE.Group();
    const guts = getInsideOutsideUniforms();
    const conductor = createConductorLayer({ mobile, reduced });
    group.add(conductor.group);

    const flightDust = createParticles(ctx, {
      count: 2800,
      center: new THREE.Vector3(0, 244, -365),
      size: new THREE.Vector3(38, 24, 48),
      colors: [PALETTE.gold, PALETTE.pink, PALETTE.violet],
      px: 3.1,
      drift: 0.55,
      twinkle: 0.7,
      pointer: 1.1,
      follow: true,
      gain: 1.28,
    });
    group.add(flightDust.points);

    // 1. Planet & backlit multi-band rings positioned at (-170, 330, -860).
    const planetGroup = new THREE.Group();
    planetGroup.position.copy(PLANET_CENTER);

    const sunDir = SUN_POS.clone()
      .sub(PLANET_CENTER)
      .add(new THREE.Vector3(0, 0, -45))
      .normalize();

    const planetUniforms = {
      uSunDir: { value: sunDir },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uGuts: guts.uGuts,
    };

    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_RADIUS, 72, 48),
      new THREE.ShaderMaterial({
        transparent: true,
        fog: false,
        uniforms: planetUniforms,
        vertexShader: `
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = normalize(position);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform vec3 uSunDir;
          uniform float uTime, uReveal, uGuts;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          void main() {
            vec3 n = normalize(vWorldNormal);
            vec3 v = normalize(cameraPosition - vWorldPos);
            float ndl = max(dot(n, uSunDir), 0.0);
            float viewEdge = 1.0 - max(dot(n, v), 0.0);
            float fresnel = pow(viewEdge, 3.4);
            float sunSide = smoothstep(-0.35, 0.85, dot(n, uSunDir));

            // Subtle atmospheric latitude bands on the gas-giant disc.
            float lat = vLocalPos.y;
            float bands = 0.5 + 0.28 * sin(lat * 26.0) + 0.14 * sin(lat * 64.0 + 1.4);
            vec3 shadowCol = vec3(0.015, 0.036, 0.072) * (0.82 + 0.3 * bands);
            vec3 litCol = vec3(0.16, 0.34, 0.5) * (0.85 + 0.25 * bands);
            vec3 body = mix(shadowCol, litCol, pow(ndl, 1.25));

            // Radiant turquoise-to-amber-gold atmospheric limb strongest towards Astra's upper-left sun.
            vec3 coolRim = vec3(0.32, 0.86, 0.94);
            vec3 sunRim = vec3(1.0, 0.72, 0.38);
            vec3 limb = mix(coolRim, sunRim, sunSide);
            vec3 col = body + limb * fresnel * (0.65 + 1.85 * sunSide);

            // Optional Inside / Outside orbital latitude/longitude blueprint grid.
            if (uGuts > 0.005) {
              float lon = atan(vLocalPos.z, vLocalPos.x);
              float gLat = smoothstep(0.95, 1.0, abs(sin(lat * 18.0)));
              float gLon = smoothstep(0.96, 1.0, abs(sin(lon * 12.0)));
              col += vec3(0.32, 0.9, 0.86) * max(gLat, gLon) * uGuts * 0.55;
            }

            gl_FragColor = vec4(col, uReveal);
            #include <colorspace_fragment>
          }
        `,
      }),
    );

    const ringUniforms = {
      uSunDir: { value: sunDir },
      uPlanetCenter: { value: PLANET_CENTER },
      uPlanetRadius: { value: PLANET_RADIUS },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uGuts: guts.uGuts,
    };

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(RING_INNER, RING_OUTER, 160, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        blending: THREE.NormalBlending,
        uniforms: ringUniforms,
        vertexShader: `
          varying vec2 vRingLocal;
          varying vec3 vWorldPos;
          void main() {
            vRingLocal = position.xy;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform vec3 uSunDir, uPlanetCenter;
          uniform float uPlanetRadius, uTime, uReveal, uGuts;
          varying vec2 vRingLocal;
          varying vec3 vWorldPos;

          void main() {
            float r = length(vRingLocal);
            float u = clamp((r - ${RING_INNER.toFixed(1)}) / ${(RING_OUTER - RING_INNER).toFixed(1)}, 0.0, 1.0);
            float ang = atan(vRingLocal.y, vRingLocal.x);

            // Multi-frequency planetary ring bands + Cassini/Encke divisions + shepherd-moon
            // helical density wakes grazing the gap edges (informed by astronomy/03).
            float wake = 0.012 * sin(ang * 8.0 - uTime * 0.55) * exp(-pow((u - 0.58) / 0.08, 2.0));
            float uw = clamp(u + wake, 0.0, 1.0);
            float bands = 0.52
              + 0.24 * sin(uw * 54.0)
              + 0.14 * sin(uw * 136.0 + 0.9)
              + 0.08 * cos(uw * 290.0 - 0.5);
            float cassini = 1.0 - 0.86 * exp(-pow((uw - 0.58) / 0.032, 2.0));
            float encke = 1.0 - 0.55 * exp(-pow((uw - 0.84) / 0.012, 2.0));
            float envelope = smoothstep(0.0, 0.1, u) * smoothstep(1.0, 0.86, u);
            float sparkle = 0.9 + 0.1 * sin(ang * 22.0 - uTime * 0.45 + u * 34.0);

            // Real planet shadow cast onto the far arc away from Astra's sun.
            vec3 rel = vWorldPos - uPlanetCenter;
            float alongSun = dot(rel, uSunDir);
            float perp = length(rel - uSunDir * alongSun);
            float inShadow = alongSun < 0.0
              ? 1.0 - smoothstep(uPlanetRadius * 0.96, uPlanetRadius * 1.04, perp)
              : 0.0;

            // Backlit forward-scattering strongest toward the upper-left sun limb.
            vec3 dirFromCenter = normalize(rel);
            float sunArc = 0.5 + 0.5 * dot(dirFromCenter, uSunDir);
            vec3 coolDust = vec3(0.42, 0.78, 0.9);
            vec3 warmDust = vec3(1.0, 0.78, 0.48);
            vec3 col = mix(coolDust, warmDust, smoothstep(0.18, 0.88, sunArc * 0.7 + u * 0.35));
            col *= (0.65 + 1.05 * pow(sunArc, 1.6)) * (1.0 - 0.82 * inShadow);

            if (uGuts > 0.005) {
              float radialTick = smoothstep(0.96, 1.0, abs(sin(ang * 18.0)));
              float ringTick = smoothstep(0.95, 1.0, abs(sin(u * 30.0)));
              col = mix(col, vec3(0.32, 0.94, 0.9), max(radialTick, ringTick) * uGuts * 0.85);
            }

            float alpha = clamp(bands * cassini * encke * envelope * sparkle * (0.48 + 0.44 * sunArc), 0.0, 0.94) * uReveal;
            gl_FragColor = vec4(col, alpha);
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    // Dramatic diagonal tilt sweeping behind the astronaut toward the upper-left sun.
    ring.rotation.set(-Math.PI * 0.5 + 0.36, 0.16, -0.24);

    planetGroup.add(planet, ring);
    // The ringed planet is out: Elias chose the black hole (stages/blackhole.ts, 20/12). Its code
    // stays for now, not drawn.

    // 2. Multi-agent radiant trails: 10 companion trajectories fanning out ahead of Elias as he
    // embraces AI engineering and leads multiple agents into the dawn.
    const kIn = knotIndex('dawnIn');
    const kDawn = knotIndex('dawn');
    const kPhoto = knotIndex('photograph');
    const pDawn = new THREE.Vector3(...(KNOTS[kDawn]?.at ?? [0, 246, -372]));
    const agentUniforms = { uProgress: { value: 0 }, uTime: { value: 0 } };
    const agentPalette = ['#ffb347', '#ff633d', '#51e4dc', '#fff7ed'];

    const agentCount = 10;
    for (let i = 0; i < agentCount; i++) {
      // Launch companion agent trails directly from Elias's conducting right arm/shoulder into the
      // open dark foreground and sweep them outward around the sunlit ringed planet so the cue
      // unmistakably emanates from his hand.
      const side = i % 2 === 0 ? 1 : -1;
      const tier = Math.floor(i / 2);
      const launchOff = new THREE.Vector3(
        0.75 + side * (0.25 + tier * 0.22),
        0.25 + (tier - 2) * 0.28,
        -0.7 - tier * 0.55,
      );
      const fanX = side > 0 ? -16 - tier * 9 : 14 + tier * 8;
      const fanY = side > 0 ? 10 + tier * 5.0 : -8 - tier * 4.2;
      const pts = [
        pDawn.clone().add(launchOff),
        pDawn.clone().add(new THREE.Vector3(fanX * 0.22, fanY * 0.24, -18 - tier * 2.5)),
        pDawn.clone().add(new THREE.Vector3(fanX * 0.68, fanY * 0.66, -54 - tier * 4.5)),
        pDawn.clone().add(new THREE.Vector3(fanX * 1.35, fanY * 1.18, -110 - tier * 7.0)),
      ];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const col = new THREE.Color(agentPalette[i % agentPalette.length] ?? '#51e4dc');
      const trail = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 64, 0.032, 5, false),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
          uniforms: {
            uColor: { value: col },
            uProgress: agentUniforms.uProgress,
            uTime: agentUniforms.uTime,
            uPhase: { value: i * 0.73 },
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
            uniform float uProgress, uTime, uPhase;
            varying vec2 vUv;
            void main() {
              float head = clamp(uProgress * 1.18 - 0.08, 0.0, 1.0);
              if (vUv.x > head) discard;
              float tip = exp(-max(0.0, head - vUv.x) * 14.0);
              float fadeIn = smoothstep(0.0, 0.14, vUv.x);
              float shimmer = 0.75 + 0.25 * sin(vUv.x * 28.0 - uTime * 3.4 + uPhase);
              vec3 col = mix(uColor, vec3(1.0, 0.97, 0.92), tip * 0.72);
              float a = fadeIn * shimmer * (0.45 + 1.2 * tip) * smoothstep(0.0, 0.2, uProgress);
              gl_FragColor = vec4(col * a * 1.35, clamp(a, 0.0, 1.0));
            }
          `,
        }),
      );
      trail.frustumCulled = false;
      group.add(trail);
    }

    const kScale = knotIndex('scale');

    return {
      group,
      update(f) {
        // Keep the planet completely hidden through Rigor's iris corridor; reveal it only after
        // exiting the last diaphragm into the AI scale, full brilliance at The conductor, and fade
        // out cleanly before the distant Photograph.
        const appear = THREE.MathUtils.smoothstep(f.k, kScale - 0.12, kIn + 0.45);
        const photoFade = 1 - THREE.MathUtils.smoothstep(f.k, kDawn + 0.45, kPhoto - 0.12);
        const reveal = appear * photoFade;

        group.visible = reveal > 0.005;
        if (!group.visible) return;

        const speedBoost = 0.58 + 0.42 * Math.min(1, Math.abs(f.speed) * 14);
        flightDust.update(f, reveal * speedBoost);

        const t = reduced ? 1 : f.time;
        planetUniforms.uTime.value = t;
        planetUniforms.uReveal.value = reveal;
        ringUniforms.uTime.value = t;
        ringUniforms.uReveal.value = reveal;

        // Wait for Elias to catch his light (REJOIN_K) and raise his hand before the orchestra
        // enters: poise gathers in a hush (REJOIN_K -> kDawn - 0.14), then sync and the sweeping
        // agent trails lock in on his downbeat at kDawn - 0.05 (aligned with sound.entry()).
        const poise = THREE.MathUtils.smoothstep(f.k, REJOIN_K - 0.06, kDawn - 0.14);
        const sync = THREE.MathUtils.smoothstep(f.k, kDawn - 0.14, kDawn - 0.02);
        const agentProg = THREE.MathUtils.smoothstep(f.k, kDawn - 0.12, kDawn + 0.2) * photoFade;
        agentUniforms.uProgress.value = agentProg;
        agentUniforms.uTime.value = t;

        conductor.update({ time: f.time, poise, sync, reveal: reveal * photoFade, body: f.body });
      },
    };
  },
};
