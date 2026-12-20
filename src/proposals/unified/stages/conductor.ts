/**
 * The conductor: dozens of AI agent lights blinking out of time across the dawn sky, pulling
 * smoothly into one shared beat around Elias while each family keeps its own reinvention colour,
 * accompanied by a fine polar Chladni standing-wave ring on his conducting plane.
 *
 * Phase-locking swarm and analytical polar standing waves informed by glsl-studies
 * collective/lib/01_fireflies_finding_a_rhythm.glsl and resonance/lib/03_chladni_plate.glsl
 * (original GLSL implementation written for Three.js WebGL).
 *
 * Owner: Neon (the swarm and conducting field), mounted inside stages/dawn.ts.
 */
import * as THREE from 'three';
import { POINTER_GLSL, pointerUniforms } from '../core/pointer';
import { knotIndex } from '../core/journey';
import { KNOTS } from '../flight/route';

export interface ConductorLayer {
  group: THREE.Group;
  update(params: {
    time: number;
    poise: number;
    sync: number;
    reveal: number;
    body: THREE.Vector3;
  }): void;
}

const FAMILY_HEX = [
  '#ffb347', // apricot (the click / four months)
  '#3892ff', // electric blue (a hundred pages)
  '#45e0b8', // jade (inside and out)
  '#b48dff', // lilac (rigor)
  '#ff6ba8', // rose (AI scale)
  '#ffe29a', // conductor gold
];

export function createConductorLayer(opts: { mobile: boolean; reduced: boolean }): ConductorLayer {
  const group = new THREE.Group();
  const kDawn = knotIndex('dawn');
  const pDawn = new THREE.Vector3(...(KNOTS[kDawn]?.at ?? [0, 246, -372]));

  // 1. Phase-locking AI orchestra swarm (Points = single draw call, 46% fewer particles on mobile).
  const count = opts.mobile ? 140 : 260;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const phase = new Float32Array(count * 3); // x: init phase, y: natural freq, z: size/radius weight

  let seed = 202612;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const tmpCol = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // Sweeping amphitheater arc fanning ahead and around Elias, keeping the planet core clean.
    const t = i / count;
    const arcAng = (t - 0.5) * Math.PI * 1.45 + (rand() - 0.5) * 0.28;
    const ringR = 11 + (i % 7) * 3.8 + rand() * 5.0;
    const x = pDawn.x + Math.sin(arcAng) * ringR - 6.0;
    const y = pDawn.y + Math.cos(arcAng) * ringR * 0.55 + (rand() - 0.5) * 8.0 + 3.0;
    const z = pDawn.z - 10 - rand() * 52;

    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;

    tmpCol.set(FAMILY_HEX[i % FAMILY_HEX.length] ?? '#ffe29a');
    col[i * 3] = tmpCol.r;
    col[i * 3 + 1] = tmpCol.g;
    col[i * 3 + 2] = tmpCol.b;

    phase[i * 3] = rand() * Math.PI * 2;
    phase[i * 3 + 1] = 1.6 + rand() * 3.4;
    phase[i * 3 + 2] = 0.6 + rand() * 0.9;
  }

  const swarmGeo = new THREE.BufferGeometry();
  swarmGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  swarmGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  swarmGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 3));

  const swarmUniforms = {
    uTime: { value: 0 },
    uPoise: { value: 0 },
    uSync: { value: 0 },
    uReveal: { value: 0 },
    uPx: { value: Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.5 : 2) },
    // The pointer field (core/pointer.ts; Opus, R5): the swarm parts around the finger.
    ...pointerUniforms,
  };

  const swarm = new THREE.Points(
    swarmGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: swarmUniforms,
      vertexShader: `
        attribute vec3 aColor;
        attribute vec3 aPhase;
        uniform float uTime, uPoise, uSync, uReveal, uPx;
        varying vec3 vColor;
        varying float vPulse;
        varying float vAlpha;
        ${POINTER_GLSL}

        void main() {
          vec3 p = position;
          // Three conducting phases: free independent drift -> hushed expectant poise waiting for
          // his raised hand -> locked golden downbeat entering together on his cue.
          float hold = uPoise * (1.0 - uSync);
          float drift = aPhase.x + uTime * mix(0.35, 0.22, uSync);
          float amp = mix(1.0, 0.22, hold);
          p.x += cos(drift) * (0.45 + 0.55 * (1.0 - uSync)) * amp;
          p.y += sin(drift * 1.2) * (0.45 + 0.45 * (1.0 - uSync)) * amp;

          // Kuramoto-style phase locking: free blinking hushes into steady waiting glow (poise)
          // before locking into one shared harmonic beat (sync) on the conductor's cue.
          float freePhase = uTime * aPhase.y + aPhase.x;
          float radialLag = length(p.xy - vec2(${pDawn.x.toFixed(1)}, ${pDawn.y.toFixed(1)})) * 0.045;
          float lockedPhase = uTime * 3.1 - radialLag;
          float freeBeat = pow(0.5 + 0.5 * sin(freePhase), 3.0);
          float waitBeat = mix(freeBeat, 0.36 + 0.08 * sin(uTime * 1.4 + aPhase.x), hold);
          float syncBeat = pow(0.5 + 0.5 * sin(lockedPhase), 2.4);
          vPulse = mix(waitBeat, syncBeat, uSync);

          // Each family keeps its hue while gaining a warm golden harmonic core on the beat.
          vColor = mix(aColor, vec3(1.0, 0.91, 0.68), vPulse * 0.45 * uSync);

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(2.0, -mv.z);
          gl_Position = projectionMatrix * mv;
          // Away from the finger, back into orbit once it leaves (the push fades with it).
          gl_Position.xy += pointerScreenPush(gl_Position);
          float sz = (5.4 + aPhase.z * 7.6) * (0.76 + 0.78 * vPulse) * (36.0 / dist) * uPx;
          gl_PointSize = clamp(sz, 3.0, 34.0);
          vAlpha = uReveal * smoothstep(155.0, 18.0, dist) * smoothstep(2.0, 7.0, dist);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vColor;
        varying float vPulse;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float core = exp(-d * d * 5.2);
          float halo = exp(-d * d * 1.8) * 0.35;
          float a = (core + halo) * (0.48 + 0.92 * vPulse) * vAlpha;
          gl_FragColor = vec4(vColor * a * 2.05, clamp(a, 0.0, 1.0));
        }
      `,
    }),
  );
  swarm.frustumCulled = false;
  group.add(swarm);

  // 2. Subtle Chladni polar standing-wave harmonic ring around Elias's conducting plane.
  const chladniUniforms = {
    uTime: { value: 0 },
    uSync: { value: 0 },
    uReveal: { value: 0 },
  };
  const chladniRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 8.4, 96, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: chladniUniforms,
      vertexShader: `
        varying vec2 vP;
        void main() {
          vP = position.xy / 8.4;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime, uSync, uReveal;
        varying vec2 vP;
        void main() {
          float r = length(vP);
          if (r < 0.31 || r > 1.0) discard;
          float ang = atan(vP.y, vP.x);
          // Analytical polar Chladni standing-wave nodal lines (mode m=4 / m=6 blend).
          float k = mix(9.0, 14.0, uSync);
          float w4 = cos(4.0 * ang - uTime * 0.35) * sin(k * r - 1.2);
          float w6 = cos(6.0 * ang + uTime * 0.25) * sin(k * 0.72 * r + 0.5);
          float nodal = 1.0 - smoothstep(0.02, 0.14, abs(mix(w4, w6, 0.45 * uSync)));
          float env = smoothstep(0.31, 0.42, r) * smoothstep(1.0, 0.84, r);
          float beat = 0.65 + 0.35 * sin(uTime * 3.1);
          vec3 col = mix(vec3(0.45, 0.86, 0.92), vec3(1.0, 0.84, 0.48), uSync);
          float a = nodal * env * uSync * uReveal * beat * 0.28;
          gl_FragColor = vec4(col * a * 1.5, a);
        }
      `,
    }),
  );
  chladniRing.position.copy(pDawn).add(new THREE.Vector3(0, 0.4, -1.6));
  chladniRing.rotation.set(0.35, -0.22, 0);
  group.add(chladniRing);

  return {
    group,
    update({ time, poise, sync, reveal, body }) {
      const t = opts.reduced ? 1 : time;
      swarmUniforms.uTime.value = t;
      swarmUniforms.uPoise.value = poise;
      swarmUniforms.uSync.value = sync;
      swarmUniforms.uReveal.value = reveal;

      chladniUniforms.uTime.value = t;
      chladniUniforms.uSync.value = sync;
      chladniUniforms.uReveal.value = reveal;
      chladniRing.position.set(body.x + 0.75, body.y + 0.35, body.z - 1.5);
      if (!opts.reduced) {
        chladniRing.rotation.z = t * 0.08;
      }
    },
  };
}
