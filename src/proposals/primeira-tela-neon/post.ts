/**
 * Lean photographic post-processing chain:
 *  - Offscreen HalfFloat scene target
 *  - Quarter-resolution threshold + separable warm bloom / film halation (2 fast blur passes)
 *  - Final ACES Filmic tone map + subtle Fuji-style film grain + soft optical vignette
 *
 * Much lighter per frame than Three's multi-mip MSAA UnrealBloomPass while keeping highlights
 * clean and razor-sharp.
 */
import * as THREE from 'three';

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const THRESHOLD_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
varying vec2 vUv;
void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  col = min(col, vec3(16.0));
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(0.68, 1.35, lum);
  gl_FragColor = vec4(col * soft, 1.0);
}`;

const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  // 9-tap separable Gaussian blur.
  vec3 acc = texture2D(tInput, vUv).rgb * 0.227027;
  acc += texture2D(tInput, vUv + uDir * 1.3846).rgb * 0.316216;
  acc += texture2D(tInput, vUv - uDir * 1.3846).rgb * 0.316216;
  acc += texture2D(tInput, vUv + uDir * 3.2308).rgb * 0.070270;
  acc += texture2D(tInput, vUv - uDir * 3.2308).rgb * 0.070270;
  gl_FragColor = vec4(acc, 1.0);
}`;

const COMPOSITE_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float uExposure;
uniform float uBloom;
uniform float uGrain;
uniform float uTime;
uniform float uAspect;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// ACES Filmic fitted curve (Narkowicz).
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
  float r2 = dot(centered * vec2(uAspect, 1.0), centered * vec2(uAspect, 1.0));

  // Subtle optical edge chromatic dispersion (very restrained).
  vec2 chroma = centered * r2 * 0.0014;
  vec3 sceneCol;
  sceneCol.r = texture2D(tScene, vUv + chroma).r;
  sceneCol.g = texture2D(tScene, vUv).g;
  sceneCol.b = texture2D(tScene, vUv - chroma).b;

  vec3 bloomCol = texture2D(tBloom, vUv).rgb;
  // Subtle warm film halation weighting on the bloom halo.
  vec3 hdr = (sceneCol + bloomCol * uBloom * vec3(1.06, 0.96, 0.92)) * uExposure;
  vec3 col = aces(hdr);

  // Convert linear -> sRGB.
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // Soft natural lens vignette.
  col *= mix(1.0, 0.72, smoothstep(0.24, 1.08, r2 * 1.25));

  // Fine mid-tone photographic grain (zero when reduced motion is active).
  if (uGrain > 0.001) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float g = hash12(vUv * vec2(1741.0, 1087.0) + fract(uTime * 5.7) * 83.0) - 0.5;
    col += g * uGrain * 0.042 * (0.4 + lum * (1.0 - lum) * 2.2);
  }

  gl_FragColor = vec4(col, 1.0);
}`;

export interface NeonPost {
  setSize(w: number, h: number, dpr: number): void;
  render(opts: {
    scene: THREE.Scene;
    camera: THREE.Camera;
    time: number;
    exposure: number;
    bloom: number;
    grain: number;
  }): { calls: number; triangles: number };
  dispose(): void;
}

export function createNeonPost(renderer: THREE.WebGLRenderer, mobile: boolean): NeonPost {
  const supportsHalfFloat =
    renderer.extensions.has('EXT_color_buffer_half_float') ||
    renderer.extensions.has('EXT_color_buffer_float');
  const texType = supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const sceneRT = new THREE.WebGLRenderTarget(2, 2, {
    type: texType,
    samples: mobile ? 2 : 4,
  });
  const bloomA = new THREE.WebGLRenderTarget(2, 2, {
    type: texType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  const bloomB = new THREE.WebGLRenderTarget(2, 2, {
    type: texType,
    depthBuffer: false,
    stencilBuffer: false,
  });

  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const threshUniforms = { tScene: { value: sceneRT.texture } };
  const threshMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: THRESHOLD_FRAGMENT,
    uniforms: threshUniforms,
    depthTest: false,
    depthWrite: false,
  });

  const blurUniforms = {
    tInput: { value: bloomA.texture },
    uDir: { value: new THREE.Vector2(1, 0) },
  };
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    uniforms: blurUniforms,
    depthTest: false,
    depthWrite: false,
  });

  const compUniforms = {
    tScene: { value: sceneRT.texture },
    tBloom: { value: bloomA.texture },
    uExposure: { value: 1.08 },
    uBloom: { value: 0.42 },
    uGrain: { value: 0.28 },
    uTime: { value: 0 },
    uAspect: { value: 1.6 },
  };
  const compMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: COMPOSITE_FRAGMENT,
    uniforms: compUniforms,
    depthTest: false,
    depthWrite: false,
  });

  const passMesh = new THREE.Mesh(quadGeo, threshMat);
  const passScene = new THREE.Scene();
  passScene.add(passMesh);

  let bw = 2;
  let bh = 2;

  return {
    setSize(w, h, dpr) {
      const pw = Math.max(2, Math.floor(w * dpr));
      const ph = Math.max(2, Math.floor(h * dpr));
      sceneRT.setSize(pw, ph);
      bw = Math.max(2, Math.floor(pw * 0.25));
      bh = Math.max(2, Math.floor(ph * 0.25));
      bloomA.setSize(bw, bh);
      bloomB.setSize(bw, bh);
      compUniforms.uAspect.value = w / Math.max(1, h);
    },
    render({ scene, camera, time, exposure, bloom, grain }) {
      // 1. Render main 3D scene to HalfFloat target.
      renderer.setRenderTarget(sceneRT);
      renderer.clear();
      renderer.render(scene, camera);
      const stats = {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };

      // 2. Threshold bright highlights into quarter-res bloomA.
      passMesh.material = threshMat;
      threshUniforms.tScene.value = sceneRT.texture;
      renderer.setRenderTarget(bloomA);
      renderer.render(passScene, ortho);

      // 3. Two-pass separable blur (H -> bloomB, V -> bloomA), repeated once for smooth wide halation.
      passMesh.material = blurMat;
      for (const spread of [1.25, 2.35]) {
        blurUniforms.tInput.value = bloomA.texture;
        blurUniforms.uDir.value.set(spread / bw, 0);
        renderer.setRenderTarget(bloomB);
        renderer.render(passScene, ortho);

        blurUniforms.tInput.value = bloomB.texture;
        blurUniforms.uDir.value.set(0, spread / bh);
        renderer.setRenderTarget(bloomA);
        renderer.render(passScene, ortho);
      }

      // 4. Composite ACES + halation + grain + vignette to screen.
      passMesh.material = compMat;
      compUniforms.tScene.value = sceneRT.texture;
      compUniforms.tBloom.value = bloomA.texture;
      compUniforms.uExposure.value = exposure;
      compUniforms.uBloom.value = bloom;
      compUniforms.uGrain.value = grain;
      compUniforms.uTime.value = time;
      renderer.setRenderTarget(null);
      renderer.render(passScene, ortho);
      return stats;
    },
    dispose() {
      sceneRT.dispose();
      bloomA.dispose();
      bloomB.dispose();
      quadGeo.dispose();
      threshMat.dispose();
      blurMat.dispose();
      compMat.dispose();
    },
  };
}
