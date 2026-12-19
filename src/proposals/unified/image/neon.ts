/**
 * Neon: the two parentheses (each a glowing arc, coral with a hot core), and the emulsion, a cloud
 * of light grains on orbits that opens into a fan of colour when the code runs.
 *
 * Owner: Astra (the image). Both are Astra's round-2 shaders, carried over as they were, with the
 * emulsion centred on the origin so a stage can place it.
 */
import * as THREE from 'three';

const luminous = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

/** The pair of parentheses: a group about 21 wide and 19 tall, open at its centre. */
export function parentheses(): {
  group: THREE.Group;
  setGap(gap: number): void;
  setGlow(g: number): void;
} {
  const group = new THREE.Group();
  const arcs: THREE.Mesh[] = [];
  const glow = { value: 1 };
  for (const sign of [-1, 1]) {
    const arc = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 19),
      new THREE.ShaderMaterial({
        ...luminous,
        side: THREE.DoubleSide,
        uniforms: { uGlow: glow },
        vertexShader: /* glsl */ `varying vec2 v;
void main() { v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `varying vec2 v;
uniform float uGlow;
void main() {
  float r = length(v + vec2(8.0, 0.0));
  float d = abs(r - 10.0);
  float y = abs(v.y);
  float edge = 1.0 - smoothstep(6.6, 7.6, y);
  float width = 0.008 + edge * 0.035;
  float hot = exp(-d * 1.25) + 2.0 * exp(-d * 7.0);
  float core = 1.0 - smoothstep(width, width + fwidth(d), d);
  float a = (1.0 - smoothstep(5.65, 7.85, y)) * (1.0 - smoothstep(4.0, 6.0, abs(v.x)));
  gl_FragColor = vec4((vec3(1.0, 0.108, 0.033) * hot * 0.31 + vec3(2.6, 1.32, 0.66) * core * edge) * a * uGlow, 1.0);
}`,
      }),
    );
    arc.scale.x = sign;
    arc.position.set(sign * 4.3, 0, 0);
    arc.frustumCulled = false;
    group.add(arc);
    arcs.push(arc);
  }
  return {
    group,
    setGap(gap) {
      arcs.forEach((a, i) => (a.position.x = (i === 0 ? -1 : 1) * 4.3 * gap));
    },
    setGlow(g) {
      // Reserve the two open glyphs for the cloud beyond the bay.
      glow.value = group.position.z < -90 ? g : 0;
      for (const arc of arcs) arc.visible = glow.value > 0;
    },
  };
}

/**
 * The emulsion: `count` grains on orbits around the origin (about 40 across). `exposure` 0 hides
 * it, 1 opens it fully.
 */
export function emulsion(count: number): {
  points: THREE.Points;
  update(clock: number, exposure: number, pixel: number): void;
} {
  const geometry = new THREE.BufferGeometry();
  const seeds = new Float32Array(count * 3);
  let state = 9;
  for (let i = 0; i < seeds.length; i++) {
    state = (state * 16807) % 2147483647;
    seeds[i] = state / 2147483647;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const uniforms = { clock: { value: 0 }, exposure: { value: 0 }, pixel: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    ...luminous,
    uniforms,
    vertexShader: /* glsl */ `
uniform float clock, exposure, pixel;
varying vec3 tint;
void main() {
  vec3 s = position;
  float t = clock;
  float lane = floor(s.z * 9.0);
  float phase = fract(s.x + t * 0.019 + lane * 0.13);
  float angle = phase * 6.28318;
  float scatter = pow(s.y, 5.0) * 4.0 + 0.036;
  float a = angle + t * 0.18;
  float r = (13.0 + 3.0 * sin(3.0 * a + lane * 0.21 + t * 0.22) + scatter * sin(600.0 * s.z)) * (0.3 + 0.7 * exposure);
  vec3 p = vec3(r * cos(a) * 1.28, r * sin(2.0 * a + lane * 0.09) * 0.43 + scatter * cos(790.0 * s.z), 12.0 * sin(a + lane * 0.16) + lane * 0.9 - 4.0);
  p.y += 4.0 * sin(p.x * 0.136 + t * 0.34 + lane * 0.08);
  tint = mix(vec3(0.02, 0.86, 1.0), vec3(1.0, 0.095, 0.05), smoothstep(-0.45, 0.45, cos(a * 2.0 + lane * 0.22)));
  tint = mix(tint, vec3(1.0, 0.66, 0.13), pow(sin(a * 3.0 + t * 0.1) * 0.5 + 0.5, 4.0));
  tint *= exposure * (0.71 + 1.8 * pow(s.y, 8.0));
  float size = 95.0 + 82.0 * pow(s.y, 5.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(pixel * size / max(0.5, -mv.z), 1.0, 27.0);
  tint *= smoothstep(0.3, 2.0, -mv.z);
}`,
    fragmentShader: /* glsl */ `
varying vec3 tint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(tint * exp(-d * d * 6.0), 1.0);
}`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    update(clock, exposure, pixel) {
      uniforms.clock.value = clock;
      uniforms.exposure.value = exposure;
      uniforms.pixel.value = pixel;
      points.visible = exposure > 0.002;
    },
  };
}
