/**
 * The picture after the render: bloom for the light, then tone mapping, then the "film": its
 * colour (black and white before the click, rich after), grain, vignette, a touch of lens fringe
 * at the edges, and the flash when the light breaks out.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uSat: { value: 0.3 },
    uGrain: { value: 0.5 },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uAspect: { value: 1 },
    uFringe: { value: 1 },
    uFade: { value: 0 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uSat, uGrain, uTime, uFlash, uAspect, uFringe, uFade;
varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c * vec2(uAspect, 1.0), c * vec2(uAspect, 1.0));
  // Lens fringe: the channels part a little towards the corners.
  vec2 off = c * r2 * 0.012 * uFringe;
  vec3 col;
  col.r = texture2D(tDiffuse, vUv + off).r;
  col.g = texture2D(tDiffuse, vUv).g;
  col.b = texture2D(tDiffuse, vUv - off).b;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  // Black and white the way a film does it: a touch of contrast, a cold shadow.
  vec3 mono = vec3(l) * vec3(0.98, 1.0, 1.04);
  mono = mix(mono, smoothstep(0.0, 1.0, mono), 0.25);
  col = mix(mono, mix(vec3(l), col, uSat), smoothstep(0.0, 0.25, uSat));
  // Vignette.
  col *= mix(1.0, 0.55, smoothstep(0.15, 0.85, r2 * 1.6));
  // Grain, strongest in the mid tones, as film has it.
  float g = h(vUv * vec2(1931.0, 1187.0) + fract(uTime * 7.3) * 91.0) - 0.5;
  col += g * uGrain * 0.11 * (0.35 + l * (1.0 - l) * 2.4);
  col += uFlash;
  col = mix(col, vec3(0.0), uFade);
  gl_FragColor = vec4(col, 1.0);
}`,
};

export interface Post {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  setSize(w: number, h: number, dpr: number): void;
  update(o: {
    sat: number;
    grain: number;
    time: number;
    flash: number;
    bloom: number;
    fade: number;
  }): void;
  render(): void;
}

export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  mobile: boolean,
): Post {
  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    samples: mobile ? 2 : 4,
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.9, 0.42, 0.85);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE);
  composer.addPass(grade);
  const u = grade.uniforms as typeof GRADE.uniforms;
  return {
    composer,
    bloom,
    setSize(w, h, dpr) {
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      // Bloom at half the resolution is just as soft, and cheaper.
      bloom.resolution.set(w * dpr * 0.5, h * dpr * 0.5);
      u.uAspect.value = w / h;
      u.uFringe.value = mobile ? 0.5 : 1;
    },
    update(o) {
      u.uSat.value = o.sat;
      u.uGrain.value = o.grain;
      u.uTime.value = o.time;
      u.uFlash.value = o.flash;
      u.uFade.value = o.fade;
      bloom.strength = o.bloom;
    },
    render() {
      composer.render();
    },
  };
}
