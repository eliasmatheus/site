/**
 * The grade, after tone mapping: saturation (the colour turns at the click), a film's black and
 * white below it, vignette, grain in the mid tones, a touch of lens fringe, the flash, a fade.
 *
 * Owner: Astra (the image). First version by Opus (round 2).
 */
import { lensGLSL, optics } from './lens';
export const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uSat: { value: 0.3 },
    uGrain: { value: 0.5 },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uAspect: { value: 1 },
    uFringe: { value: 1 },
    uFade: { value: 0 },
    uOptics: { value: optics },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec3 uOptics;
${lensGLSL}
uniform float uSat, uGrain, uTime, uFlash, uAspect, uFringe, uFade;
varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c * vec2(uAspect, 1.0), c * vec2(uAspect, 1.0));
  // Lens fringe: the channels part a little towards the corners.
  vec2 off = c * r2 * 0.003 * uFringe;
  vec2 uv = bend(vUv,uOptics,uAspect,off);
  vec3 col;
  col.r = texture2D(tDiffuse, uv + off).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - off).b;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  // Black and white the way a film does it: a touch of contrast, a cold shadow.
  vec3 mono = vec3(l) * vec3(0.953, 1.0, 1.061);
  mono = mix(mono, smoothstep(0.0, 1.0, mono), 0.25);
  col = mix(mono, mix(vec3(l), col, uSat), smoothstep(0.0, 0.25, uSat));
  // Vignette.
  col *= mix(1.0, 0.61, smoothstep(0.12, 0.85, r2 * 1.35));
  // Grain, strongest in the mid tones, as film has it.
  float g = h(vUv * vec2(1931.0, 1187.0) + fract(uTime * 7.3) * 91.0) - 0.5;
  col += g * uGrain * 0.11 * (0.35 + l * (1.0 - l) * 2.4);
  col += uFlash;
  col = mix(col, vec3(0.0), uFade);
  gl_FragColor = vec4(col, 1.0);
}`,
};
