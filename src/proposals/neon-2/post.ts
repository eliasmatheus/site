/**
 * Filmic post-processing pipeline: selective bloom tuned to the emotional light curve,
 * dynamic velocity-driven chromatic aberration, ACES tone curve, subtle analog Fuji-like
 * film grain, and optical vignette.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export interface PostPipeline {
  render(params: {
    time: number;
    bloomStrength: number;
    bloomThreshold: number;
    aberration: number;
    exposure: number;
    guts: number;
  }): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

const CINEMA_FINISH_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uAberration: { value: 0.0008 },
    uExposure: { value: 1.05 },
    uGuts: { value: 0 },
    uGrain: { value: 0.024 },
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
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAberration;
    uniform float uExposure;
    uniform float uGuts;
    uniform float uGrain;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    vec3 aces(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = centered * dist;

      // Velocity-scaled optical chromatic dispersion towards frame edges.
      vec2 shift = dir * uAberration;
      float r = texture2D(tDiffuse, clamp(vUv + shift, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - shift, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      // Exposure + ACES filmic roll-off.
      col *= uExposure;
      col = aces(col);

      // Subtle cool/teal optical grading when Inside / Outside (Guts View) is active.
      if (uGuts > 0.001) {
        float scanline = 0.96 + 0.04 * sin(gl_FragCoord.y * 1.4 + uTime * 3.0);
        col = mix(col, col * vec3(0.92, 1.04, 1.08) * scanline, uGuts * 0.55);
      }

      // Soft photographic vignette.
      float vig = smoothstep(0.95, 0.28, dist * 1.15);
      col *= mix(0.66, 1.0, vig);

      // Fine organic film grain.
      float grain = (hash(gl_FragCoord.xy + fract(uTime * 11.37) * 100.0) - 0.5) * uGrain;
      col = clamp(col + grain, 0.0, 1.0);

      // Linear to sRGB encoding.
      col = pow(col, vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  mobile: boolean,
): PostPipeline {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomRes = new THREE.Vector2(
    Math.max(1, Math.floor(window.innerWidth * (mobile ? 0.5 : 0.75))),
    Math.max(1, Math.floor(window.innerHeight * (mobile ? 0.5 : 0.75))),
  );
  const bloomPass = new UnrealBloomPass(bloomRes, 0.55, 0.55, 0.65);
  composer.addPass(bloomPass);

  const finishPass = new ShaderPass(CINEMA_FINISH_SHADER);
  composer.addPass(finishPass);

  return {
    render({ time, bloomStrength, bloomThreshold, aberration, exposure, guts }) {
      bloomPass.strength = bloomStrength;
      bloomPass.threshold = bloomThreshold;
      const u = finishPass.uniforms;
      if (u['uTime']) u['uTime'].value = time;
      if (u['uAberration']) u['uAberration'].value = aberration;
      if (u['uExposure']) u['uExposure'].value = exposure;
      if (u['uGuts']) u['uGuts'].value = guts;
      composer.render();
    },
    setSize(width: number, height: number, pixelRatio: number) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(width * (mobile ? 0.5 : 0.75))),
        Math.max(1, Math.floor(height * (mobile ? 0.5 : 0.75))),
      );
    },
    dispose() {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}
